import {mkdirSync,writeFileSync,renameSync,symlinkSync,rmSync,readdirSync,readlinkSync,realpathSync,lstatSync,chmodSync,readFileSync,linkSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {technicalVersion} from './technical.mjs';
import {renderBlog,sharedFiles,origin,slug,platformPage} from './render.mjs';
import {markdownFile} from '../studio/portable.mjs';
import {publicationBatch,publicationIdentities,transact} from './store.mjs';
export const limits=Object.freeze({files:14000,assetBytes:25*1024*1024,totalBytes:256*1024*1024});
const hash=value=>createHash('sha256').update(value).digest('hex');
// Invalidate all cached renderings after a renderer or dependency change.
const rendererVersion=hash(Buffer.concat([readFileSync(new URL('./render.mjs',import.meta.url)),readFileSync(new URL('./technical.mjs',import.meta.url)),Buffer.from(technicalVersion),readFileSync(new URL('../package-lock.json',import.meta.url)),readFileSync(new URL('./store.mjs',import.meta.url)),readFileSync(new URL('./publish.mjs',import.meta.url))]));
const renderKey=(base,brand)=>hash(JSON.stringify([1,rendererVersion,origin(base),origin(brand)]));
function safePath(path){
  if(!/^[a-z0-9_./-]+$/.test(path)||path.split('/').some(x=>!x||x==='..'||x==='.'))throw Error('Unsafe artifact path');
}
function entry(path,body){
  safePath(path);const bytes=Buffer.byteLength(body);
  if(bytes>limits.assetBytes)throw Error('Asset exceeds limit');
  return {path,bytes,sha256:hash(body)};
}
export function capacity(entries){
  let bytes=0;for(const e of entries){
    if(!Number.isSafeInteger(e.bytes)||e.bytes<0||e.bytes>limits.assetBytes)throw Error('Asset exceeds limit');
    bytes+=e.bytes;
  }
  if(entries.length>limits.files||bytes>limits.totalBytes)throw Error('Static capacity reserve reached');
  const utilization=Math.max(entries.length/limits.files,bytes/limits.totalBytes);
  return {files:entries.length,bytes,utilization,level:utilization>=.85?'critical':utilization>=.75?'conserve':utilization>=.60?'watch':'normal'};
}
function* blogBatches(blogs){for(let i=0;i<blogs.length;i+=10)yield blogs.slice(i,i+10);}
function platformFiles(onlyBlog){
  const files=sharedFiles();
  if(!onlyBlog){files.set('index.html',platformPage());files.set('about/index.html',platformPage(true));}
  return files;
}
export function snapshot(db,base,brand,onlyBlog=null){
  origin(base);origin(brand);
  const files=platformFiles(onlyBlog);
  const blogs=onlyBlog?db.prepare('SELECT * FROM blogs WHERE slug=?').all(slug(onlyBlog)):db.prepare('SELECT * FROM blogs ORDER BY slug').all();
  if(onlyBlog&&!blogs.length)throw Error('Blog does not exist');
  let byteCount=[...files.values()].reduce((n,body)=>n+Buffer.byteLength(body),0);
  for(const batch of blogBatches(blogs)){
    const posts=publicationBatch(db,batch.map(b=>b.slug));
    for(const b of batch)for(const [path,body] of renderBlog(b,posts.get(b.slug),base,brand)){
      byteCount+=Buffer.byteLength(body);
      if(byteCount>limits.totalBytes||files.size>=limits.files)throw Error('Static capacity reserve reached');
      files.set(path,body);
    }
  }
  capacity(manifest(files));return files;
}
export function manifest(files){return [...files].map(([path,body])=>entry(path,body)).sort((a,b)=>a.path.localeCompare(b.path));}
function targetParent(folder,path){
  safePath(path);const target=join(folder,path);mkdirSync(dirname(target),{recursive:true,mode:0o755});
  for(let dir=dirname(target);dir!==folder;dir=dirname(dir))chmodSync(dir,0o755);
  return target;
}
function materialize(files,folder){
  mkdirSync(folder,{recursive:false,mode:0o755});chmodSync(folder,0o755);
  for(const [path,body] of files){const target=targetParent(folder,path);writeFileSync(target,body,{flag:'wx',mode:0o644});chmodSync(target,0o644);}
}
function readActive(current){
  try{
    const st=lstatSync(current);if(!st.isSymbolicLink())throw Error('Unmanaged public root');
    const name=readlinkSync(current);if(!/^release-[0-9a-f-]{36}$/.test(name))throw Error('Unmanaged public root');
    return name;
  }catch(e){if(e.code==='ENOENT')return null;throw e;}
}
// Only trust a cache tied to the currently activated release. Verify file content
// before reusing it; corruption, missing files or interrupted commits force a rebuild.
function previousCache(db,root,active,key){
  if(!active)return null;
  const row=db.prepare('SELECT * FROM publication_cache WHERE root=?').get(root);
  if(!row||row.release!==active||row.render_key!==key)return null;
  try{
    const metadata=JSON.parse(row.metadata),dir=join(root,active);
    if(!lstatSync(dir).isDirectory())return null;
    const map=new Map();
    for(const e of metadata.entries){
      safePath(e.path);const path=join(dir,e.path);
      const st=lstatSync(path);
      if(!st.isFile()||st.size!==e.bytes||realpathSync(path)!==path||hash(readFileSync(path))!==e.sha256||map.has(e.path))return null;
      map.set(e.path,e);
    }
    // Unexpected files or symlinks must not survive a no-op publication.
    function walk(folder,prefix=''){
      for(const item of readdirSync(folder,{withFileTypes:true})){
        const path=prefix+item.name;
        if(item.isDirectory())walk(join(folder,item.name),path+'/');
        else if(!item.isFile()||!map.has(path))throw Error('Unexpected release artifact');
      }
    }
    walk(dir);capacity([...map.values()]);
    return {...metadata,map};
  }catch{return null;}
}
export function publish(db,root,base,brand){
  const key=renderKey(base,brand);root=resolve(root);mkdirSync(root,{recursive:true});root=realpathSync(root);chmodSync(root,0o755);
  const current=join(root,'current'),release='release-'+randomUUID(),temp=join(root,release),next=join(root,'.next-'+randomUUID());
  let activated=false, committed=false, previous=null;
  try{
    const result=transact(db,()=>{
      const active=readActive(current),prior=previousCache(db,root,active,key);
      previous=active;
      const blogs=db.prepare('SELECT * FROM blogs ORDER BY slug').all();
      const ids=new Map(blogs.map(b=>[b.slug,[]]));
      for(const id of publicationIdentities(db))ids.get(id.blog)?.push(id);
      const fingerprints=Object.fromEntries(blogs.map(b=>[b.slug,hash(JSON.stringify([b,ids.get(b.slug)]))]));
      const dirty=blogs.filter(b=>prior?.fingerprints[b.slug]!==fingerprints[b.slug]);
      const bodies=platformFiles(false),planned=new Map(manifest(bodies).map(e=>[e.path,e]));
      const dirtySlugs=new Set(dirty.map(b=>b.slug));
      // Reuse unaffected blog manifests without reading their source bodies.
      if(prior)for(const e of prior.entries){
        const [,name]=e.path.split('/');
        if(e.path.startsWith('blog/')&&ids.has(name)&&!dirtySlugs.has(name))planned.set(e.path,e);
      }
      let plannedBytes=[...planned.values()].reduce((n,e)=>n+e.bytes,0);
      let renderedPosts=0;
      for(const batch of blogBatches(dirty)){
        const changedPosts=publicationBatch(db,batch.map(b=>b.slug));
        for(const b of batch){
          const posts=changedPosts.get(b.slug);renderedPosts+=posts.length;
          for(const [path,body] of renderBlog(b,posts,base,brand)){
            const e=entry(path,body);plannedBytes+=e.bytes;
            if(plannedBytes>limits.totalBytes||planned.size>=limits.files)throw Error('Static capacity reserve reached');
            bodies.set(path,body);planned.set(path,e);
          }
        }
      }
      const entries=[...planned.values()].sort((a,b)=>a.path.localeCompare(b.path));
      const usage=capacity(entries);
      const changed=entries.filter(e=>prior?.map.get(e.path)?.sha256!==e.sha256);
      const removed=prior?prior.entries.filter(e=>!planned.has(e.path)).length:0;
      const summary={...usage,renderedBlogs:dirty.length,totalBlogs:blogs.length,renderedPosts,writtenFiles:changed.length,reusedFiles:entries.length-changed.length,removedFiles:removed};
      if(prior&&!changed.length&&!removed){
        if(JSON.stringify(prior.fingerprints)!==JSON.stringify(fingerprints))db.prepare('UPDATE publication_cache SET metadata=? WHERE root=?').run(JSON.stringify({fingerprints,entries}),root);
        db.prepare("UPDATE outbox SET status='published' WHERE status='queued'").run();
        return {release:active,...summary,noOp:true,manifest:entries};
      }
      mkdirSync(temp,{mode:0o755});chmodSync(temp,0o755);
      for(const e of entries){
        const target=targetParent(temp,e.path);
        if(prior?.map.get(e.path)?.sha256===e.sha256)linkSync(join(root,active,e.path),target);
        else{const body=bodies.get(e.path);if(body===undefined)throw Error('Missing rendered artifact');writeFileSync(target,body,{flag:'wx',mode:0o644});chmodSync(target,0o644);}
      }
      symlinkSync(release,next,'dir');renameSync(next,current);activated=true;
      db.prepare('INSERT INTO publication_cache VALUES(?,?,?,?) ON CONFLICT(root) DO UPDATE SET release=excluded.release,render_key=excluded.render_key,metadata=excluded.metadata').run(root,release,key,JSON.stringify({fingerprints,entries}));
      db.prepare("UPDATE outbox SET status='published' WHERE status='queued'").run();
      return {release,...summary,noOp:false,manifest:entries};
    });
    committed=true;
    // Garbage collection is best effort and must never roll back publication.
    if(activated){
      try{for(const name of readdirSync(root))if(/^release-[0-9a-f-]{36}$/.test(name)&&name!==release)rmSync(join(root,name),{recursive:true,force:true});}catch{/* Retain old releases for later cleanup. */}
    }
    return result;
  }finally{
    if(activated&&!committed){
      // SQLite rolled back: restore the former public pointer before deleting the candidate.
      if(previous){const rollback=join(root,'.rollback-'+randomUUID());symlinkSync(previous,rollback,'dir');try{renameSync(rollback,current);}finally{rmSync(rollback,{force:true});}}
      else rmSync(current,{force:true});
    }
    rmSync(next,{force:true});
    if(!committed)rmSync(temp,{recursive:true,force:true});
  }
}
export function publicationStatus(db,root){
  const active=readActive(join(root,'current'));
  const row=db.prepare('SELECT release,metadata FROM publication_cache WHERE root=?').get(root);
  const usage=row&&row.release===active?capacity(JSON.parse(row.metadata).entries):null;
  const pageSize=db.prepare('PRAGMA page_size').get().page_size;
  const pages=db.prepare('PRAGMA page_count').get().page_count;
  return {activeRelease:active,usage,estimatedDatabaseBytes:pageSize*pages,queue:db.prepare('SELECT status,count(*) AS count FROM outbox GROUP BY status').all(),limits};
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
  for(const p of posts)writeFileSync(join(folder,slug(p.slug)+'.md'),markdownFile({...p,tags:JSON.parse(p.tags??'[]'),pinned:!!p.pinned}),{mode:0o600,flag:'wx'});
}
