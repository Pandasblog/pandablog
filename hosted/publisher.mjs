// Operator-side snapshot publication. Never upload private sources or a D1 dump.
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {renderBlog,sharedFiles,platformPage,origin,slug,esc} from '../src/render.mjs';
import {hostedMarkdownBudget} from '../src/content-policy.mjs';
export function staticSnapshot(blogs,posts,base,studio){
 origin(base);origin(studio);if(base===studio)throw Error('Reader and writer must be separate origins');
 if(blogs.length>20||posts.length>500)throw Error('Pilot snapshot capacity exceeded');
 const files=sharedFiles(),accepted=[],quarantined=[];
 const link='<p><a href="'+esc(studio)+'/">Open Panda Studio</a> · Invite-only hosted pilot.</p>';
 files.set('index.html',platformPage().replace('</main>',link+'</main>'));files.set('about/index.html',platformPage(true));
 for(const blog of blogs){
  slug(blog.slug);const prefix='blog/'+blog.slug+'/';
  try{
   if(blog.branding!==1)throw Error('Hosted branding required');
   const list=posts.filter(p=>p.blog===blog.slug);if(list.length>25||list.some(p=>p.state!=='published'||!p.published_at))throw Error('Invalid public-only snapshot');
   for(const post of list)hostedMarkdownBudget(post.body);
   const candidate=renderBlog(blog,list,base,base);
   for(const [file,body] of candidate){
    if(!file.startsWith(prefix)||file.includes('..')||files.has(file)||Buffer.byteLength(body)>(file.endsWith('.html')?512*1024:4*1024*1024))throw Error('Invalid generated asset');
   }
   for(const [file,body] of candidate)files.set(file,body);
   accepted.push({slug:blog.slug,generation:blog.generation});
  }catch{
   // Fail closed for only this blog. Never carry forward stale public HTML
   // that could restore withdrawn content. The generation remains pending.
   quarantined.push({slug:blog.slug,generation:blog.generation});
   files.set(prefix+'index.html','<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Blog temporarily unavailable</title><link rel="stylesheet" href="/assets/panda.css"><main><h1>Blog temporarily unavailable</h1><p>The next publication requires review.</p><a href="/">Panda Blog</a></main></html>');
  }
 }
 if(posts.some(p=>!blogs.some(b=>b.slug===p.blog)))throw Error('Unknown public blog');
 if(files.size>5000)throw Error('Asset budget exceeded');
 const manifest=Array.from(files).sort(([a],[b])=>a.localeCompare(b)).map(([path,value])=>[path,createHash('sha256').update(value).digest('hex')]);
 const release=createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
 files.set('release.json',JSON.stringify({release}));return {files,release,accepted,quarantined};
}
async function request(studio,key,path,data){
 const response=await fetch(studio+path,{method:data===undefined?'GET':'POST',headers:{Authorization:'Bearer '+key,...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Publisher API error '+response.status);
 return response.json();
}
export async function collectPublication(manifest,fetchBlog){
 const blogs=[],posts=[];
 for(const m of manifest.blogs){
  const r=await fetchBlog(slug(m.slug));
  if(r.blog.slug!==m.slug||!Number.isSafeInteger(r.blog.generation)||r.blog.generation<m.generation)throw Error('Invalid or stale publisher generation');
  // A transactionally consistent newer generation is safe to publish;
  // acknowledge only the generation we actually fetched.
  blogs.push(r.blog);posts.push(...r.posts);
 }
 return {blogs,posts};
}
export function readerDeploymentConfig(directory){
 return {name:'panda-reader',compatibility_date:'2026-12-19',workers_dev:true,preview_urls:false,assets:{directory,html_handling:'force-trailing-slash',not_found_handling:'404-page'}};
}
export async function publishHosted(env=process.env){
 const studio=origin(env.PANDA_STUDIO_ORIGIN),base=origin(env.PANDA_PUBLIC_ORIGIN),key=env.PANDA_PUBLISH_KEY;
 if(studio===base||!/^[0-9a-f]{64}$/.test(key??'')||env.PANDA_READER_WORKER!=='panda-reader'||!/^https:\/\/panda-reader\.[a-z0-9-]+\.workers\.dev$/.test(base)||!env.CLOUDFLARE_ACCOUNT_ID||!env.CLOUDFLARE_API_TOKEN)throw Error('Dedicated reader publisher configuration required');
 const manifest=await request(studio,key,'/internal/manifest');
 if(!manifest.blogs.length||manifest.blogs.every(b=>b.generation===b.deployed_generation||b.generation===b.blocked_generation)&&env.PANDA_FORCE_PUBLISH!=='true'){console.log('No queued snapshot.');return false;}
 const {blogs,posts}=await collectPublication(manifest,id=>request(studio,key,'/internal/blog/'+id));
 const snapshot=staticSnapshot(blogs,posts,base,studio),dir=await mkdtemp(join(tmpdir(),'panda-public-'));
 try{
  const assets=join(dir,'public'),config=join(dir,'wrangler.jsonc');
  for(const [file,content] of snapshot.files){const target=join(assets,file);await mkdir(dirname(target),{recursive:true});await writeFile(target,content);}
  // The reader has no executable Worker and no version URLs. Do not connect
  // it to automatic Git previews or create branch deployments.
  await writeFile(config,JSON.stringify(readerDeploymentConfig('./public')));
  const upload=spawnSync('wrangler',['deploy','--config',config],{cwd:dir,stdio:'inherit',env,timeout:180000});
  if(upload.status!==0)throw Error('Reader deployment did not confirm success');
  let verified=false;for(let i=0;i<12;i++){const r=await fetch(base+'/release.json?verify='+snapshot.release,{cache:'no-store',signal:AbortSignal.timeout(10000)}).catch(()=>null);if(r?.ok&&(await r.json().catch(()=>null))?.release===snapshot.release){verified=true;break;}await new Promise(r=>setTimeout(r,5000));}
  if(!verified)throw Error('Published release not verified on production origin; queue retained');
  await request(studio,key,'/internal/ack',{blogs:snapshot.accepted,quarantined:snapshot.quarantined});
  console.log('Verified public release '+snapshot.release+'; '+snapshot.files.size+' static files.');if(snapshot.quarantined.length){console.error('Publication blocked for '+snapshot.quarantined.length+' blog(s). Repair their queued revisions; other blogs were published.');return {quarantined:snapshot.quarantined.length}}return true;
 }finally{await rm(dir,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const result=await publishHosted();if(result?.quarantined)process.exitCode=2}
