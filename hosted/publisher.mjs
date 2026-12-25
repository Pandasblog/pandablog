// Operator-side snapshot publication. Never upload private sources or a D1 dump.
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {renderBlog,sharedFiles,platformPage,origin,slug,esc} from '../src/render.mjs';
export function staticSnapshot(blogs,posts,base,studio){
 origin(base);origin(studio);if(base===studio)throw Error('Reader and writer must be separate origins');
 if(blogs.length>20||posts.length>500)throw Error('Pilot snapshot capacity exceeded');
 const files=sharedFiles();
 const link='<p><a href="'+esc(studio)+'/">Open Panda Studio</a> · Invite-only hosted pilot.</p>';
 files.set('index.html',platformPage().replace('</main>',link+'</main>'));files.set('about/index.html',platformPage(true));
 for(const blog of blogs){
  slug(blog.slug);if(blog.branding!==1)throw Error('Hosted branding required');
  const list=posts.filter(p=>p.blog===blog.slug);if(list.length>25||list.some(p=>p.state!=='published'||!p.published_at||Buffer.byteLength(p.body)>32768))throw Error('Invalid public-only snapshot');
  for(const [file,body] of renderBlog(blog,list,base,base)){
   if(!file.startsWith('blog/'+blog.slug+'/')||file.includes('..')||files.has(file)||Buffer.byteLength(body)>4*1024*1024)throw Error('Invalid generated asset');files.set(file,body);
  }
 }
 if(posts.some(p=>!blogs.some(b=>b.slug===p.blog)))throw Error('Unknown public blog');
 if(files.size>5000)throw Error('Asset budget exceeded');
 const manifest=Array.from(files).sort(([a],[b])=>a.localeCompare(b)).map(([path,value])=>[path,createHash('sha256').update(value).digest('hex')]);
 const release=createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
 files.set('release.json',JSON.stringify({release}));return {files,release};
}
async function request(studio,key,path,data){
 const response=await fetch(studio+path,{method:data===undefined?'GET':'POST',headers:{Authorization:'Bearer '+key,...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Publisher API error '+response.status);
 return response.json();
}
export async function publishHosted(env=process.env){
 const studio=origin(env.PANDA_STUDIO_ORIGIN),base=origin(env.PANDA_PUBLIC_ORIGIN),key=env.PANDA_PUBLISH_KEY,project=env.PANDA_PAGES_PROJECT;
 if(studio===base||!/^[0-9a-f]{64}$/.test(key??'')||project!=='pandablog'||!env.CLOUDFLARE_ACCOUNT_ID||!env.CLOUDFLARE_API_TOKEN)throw Error('Dedicated publisher configuration required');
 const manifest=await request(studio,key,'/internal/manifest');
 if(!manifest.blogs.length||manifest.blogs.every(b=>b.generation===b.deployed_generation)){console.log('No queued snapshot.');return false;}
 const blogs=[],posts=[];
 for(const m of manifest.blogs){
  const r=await request(studio,key,'/internal/blog/'+slug(m.slug));
  if(r.blog.generation!==m.generation)throw Error('Publication changed during collection; retry next run');
  blogs.push(r.blog);posts.push(...r.posts);
 }
 const snapshot=staticSnapshot(blogs,posts,base,studio),dir=await mkdtemp(join(tmpdir(),'panda-public-'));
 try{
  for(const [file,content] of snapshot.files){const target=join(dir,file);await mkdir(dirname(target),{recursive:true});await writeFile(target,content);}
  // No project creation, no functions directory, and a fixed existing project.
  const upload=spawnSync('wrangler',['pages','deploy',dir,'--project-name',project,'--branch','main','--commit-dirty=false'],{cwd:dir,stdio:'inherit',env,timeout:180000});
  if(upload.status!==0)throw Error('Pages deployment did not confirm success');
  let verified=false;for(let i=0;i<12;i++){const r=await fetch(base+'/release.json?verify='+snapshot.release,{cache:'no-store',signal:AbortSignal.timeout(10000)}).catch(()=>null);if(r?.ok&&(await r.json().catch(()=>null))?.release===snapshot.release){verified=true;break;}await new Promise(r=>setTimeout(r,5000));}
  if(!verified)throw Error('Published release not verified on production origin; queue retained');
  await request(studio,key,'/internal/ack',{blogs:blogs.map(b=>({slug:b.slug,generation:b.generation}))});
  console.log('Verified public release '+snapshot.release+'; '+snapshot.files.size+' static files.');return true;
 }finally{await rm(dir,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await publishHosted();
