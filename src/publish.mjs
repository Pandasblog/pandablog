import {mkdirSync,writeFileSync,renameSync,symlinkSync,rmSync,readdirSync,readlinkSync,realpathSync,lstatSync,chmodSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {renderBlog,sharedFiles,origin,slug,platformPage} from './render.mjs';
import {publication,transact} from './store.mjs';
export function snapshot(db,base,brand,onlyBlog=null){
  origin(base);origin(brand);
  const files=sharedFiles();
  if(!onlyBlog){files.set("index.html",platformPage());files.set("about/index.html",platformPage(true));}
  const blogs=onlyBlog?db.prepare('SELECT * FROM blogs WHERE slug=?').all(slug(onlyBlog)):db.prepare('SELECT * FROM blogs ORDER BY slug').all();
  if(onlyBlog&&!blogs.length)throw Error('Blog does not exist');
  for(const b of blogs)for(const [path,body] of renderBlog(b,publication(db,b.slug),base,brand))files.set(path,body);
  if(files.size>14000)throw Error('Static capacity reserve reached');
  for(const [path,body] of files){if(!/^[a-z0-9_./-]+$/.test(path)||path.split('/').some(x=>x==='..'||x==='.'))throw Error('Unsafe artifact path');if(Buffer.byteLength(body)>25*1024*1024)throw Error('Asset exceeds limit');}
  return files;
}
export function manifest(files){return [...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,body])=>({path,bytes:Buffer.byteLength(body),sha256:createHash('sha256').update(body).digest('hex')}));}
function materialize(files,folder){
  mkdirSync(folder,{recursive:false,mode:0o755});chmodSync(folder,0o755);
  for(const [path,body] of files){const target=join(folder,path);mkdirSync(dirname(target),{recursive:true,mode:0o755});for(let dir=dirname(target);dir!==folder;dir=dirname(dir))chmodSync(dir,0o755);writeFileSync(target,body,{flag:'wx',mode:0o644});chmodSync(target,0o644);}
}
export function publish(db,root,base,brand){
  root=resolve(root);mkdirSync(root,{recursive:true});root=realpathSync(root);chmodSync(root,0o755);
  const current=join(root,'current'),release='release-'+randomUUID(),temp=join(root,release),next=join(root,'.next-'+randomUUID());
  let activated=false;
  try{
    return transact(db,()=>{
      try{if(!lstatSync(current).isSymbolicLink()||!/^release-[0-9a-f-]{36}$/.test(readlinkSync(current)))throw Error('Unmanaged public root');}catch(e){if(e.code!=='ENOENT')throw e;}
      const files=snapshot(db,base,brand),entries=manifest(files);
      materialize(files,temp);
      symlinkSync(release,next,'dir');renameSync(next,current);activated=true;
      db.prepare("UPDATE outbox SET status='published' WHERE status='queued'").run();
      // Never expose old releases through the configured document root.
      for(const name of readdirSync(root))if(/^release-[0-9a-f-]{36}$/.test(name)&&name!==release)rmSync(join(root,name),{recursive:true,force:true});
      return {release,files:entries.length,bytes:entries.reduce((n,x)=>n+x.bytes,0),manifest:entries};
    });
  }finally{rmSync(next,{force:true});if(!activated)rmSync(temp,{recursive:true,force:true});}
}
export function exportStatic(db,folder,blog,base,brand){
  const files=snapshot(db,base,brand,blog);materialize(files,resolve(folder));return manifest(files);
}
export function exportSource(db,blog,folder){
  slug(blog);const meta=db.prepare('SELECT * FROM blogs WHERE slug=?').get(blog);if(!meta)throw Error('Blog does not exist');
  const posts=db.prepare('SELECT * FROM posts WHERE blog=? ORDER BY slug').all(blog);
  const revisions=db.prepare('SELECT * FROM revisions WHERE blog=? ORDER BY slug,revision').all(blog);
  const events=db.prepare('SELECT * FROM outbox WHERE blog=? ORDER BY id').all(blog);
  mkdirSync(folder,{mode:0o700});writeFileSync(join(folder,'backup.json'),JSON.stringify({format:1,blog:meta,posts,revisions,events},null,2),{mode:0o600,flag:'wx'});
  for(const p of posts)writeFileSync(join(folder,slug(p.slug)+'.md'),p.body,{mode:0o600,flag:'wx'});
}
