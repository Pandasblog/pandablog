import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {parseMarkdown} from '../studio/portable.mjs';
import {importDrafts} from './store.mjs';
function readBounded(path,max){
  const stat=lstatSync(path);
  if(!stat.isFile()||stat.size>max)throw Error('Invalid or oversized import file');
  return readFileSync(path,'utf8');
}
export function importMarkdownFolder(db,blog,folder){
  const files=readdirSync(folder,{withFileTypes:true}).filter(e=>/\.(md|markdown)$/i.test(e.name));
  if(!files.length||files.length>50||files.some(e=>!e.isFile()))throw Error('Import requires 1 to 50 regular Markdown files');
  return importDrafts(db,blog,files.sort((a,b)=>a.name.localeCompare(b.name)).map(e=>parseMarkdown(readBounded(join(folder,e.name),104*1024),e.name)));
}
// Recovery is intentionally draft-only, not a replay of historical publication events.
export function restoreDrafts(db,blog,file){
  const backup=JSON.parse(readBounded(file,32*1024*1024));
  if(backup?.format!==1||!Array.isArray(backup.posts)||!backup.blog||backup.posts.length>50)throw Error('Invalid Panda backup');
  if(backup.posts.some(p=>!p||p.blog!==backup.blog.slug))throw Error('Invalid backup tenant');
  return importDrafts(db,blog,backup.posts.map(p=>({slug:p.slug,title:p.title,body:p.body,tags:JSON.parse(p.tags??'[]'),kind:p.kind??'post',pinned:!!p.pinned})));
}
