import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {slug,phrases,mascots,tagList} from './render.mjs';
export const schema=`
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS blogs(slug TEXT PRIMARY KEY,title TEXT NOT NULL,description TEXT NOT NULL,lang TEXT NOT NULL,footer INTEGER NOT NULL,mascot INTEGER NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS posts(blog TEXT NOT NULL REFERENCES blogs(slug),slug TEXT NOT NULL,revision INTEGER NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('draft','published','withdrawn')),published_at TEXT, PRIMARY KEY(blog,slug));
CREATE TABLE IF NOT EXISTS revisions(blog TEXT NOT NULL,slug TEXT NOT NULL,revision INTEGER NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,state TEXT NOT NULL,published_at TEXT,PRIMARY KEY(blog,slug,revision),FOREIGN KEY(blog,slug) REFERENCES posts(blog,slug));
CREATE TABLE IF NOT EXISTS publication_cache(root TEXT PRIMARY KEY,release TEXT NOT NULL,render_key TEXT NOT NULL,metadata TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT,blog TEXT NOT NULL,slug TEXT NOT NULL,revision INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','published')),UNIQUE(blog,slug,revision));
`;
const bounded=(v,n)=>{if(typeof v!=='string'||Buffer.byteLength(v)>n||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v))throw Error('Invalid text or text limit exceeded');return v;};
export function openStore(path){mkdirSync(dirname(path),{recursive:true,mode:0o700});const db=new DatabaseSync(path);db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;'+schema);
  // Add metadata to existing databases without rewriting revision history.
  transact(db,()=>{for(const table of ['posts','revisions']){
    const columns=db.prepare('PRAGMA table_info('+table+')').all().map(x=>x.name);
    if(!columns.includes('tags'))db.exec("ALTER TABLE "+table+" ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'");
    if(!columns.includes('kind'))db.exec("ALTER TABLE "+table+" ADD COLUMN kind TEXT NOT NULL DEFAULT 'post'");
    if(!columns.includes('pinned'))db.exec("ALTER TABLE "+table+" ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0");
  } const cols=db.prepare('PRAGMA table_info(blogs)').all().map(x=>x.name);for(const [name,definition] of [['layout',"TEXT NOT NULL DEFAULT 'auto'"],['design',"TEXT NOT NULL DEFAULT 'classic'"],['custom_css',"TEXT NOT NULL DEFAULT ''"],['branding','INTEGER NOT NULL DEFAULT 1']])if(!cols.includes(name))db.exec('ALTER TABLE blogs ADD COLUMN '+name+' '+definition);});return db;}
export function transact(db,fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}
export function createBlog(db,input){
  const id=slug(input.slug), title=bounded(input.title,200),description=bounded(input.description??'',1000),lang=input.lang??'en',footer=input.footer??0,mascot=input.mascot??0;
  if(!title.trim()||!/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(lang)||!Number.isInteger(footer)||!phrases[footer]||!Number.isInteger(mascot)||!mascots[mascot])throw Error('Invalid blog metadata');
  return transact(db,()=>{if(db.prepare('SELECT count(*) AS n FROM blogs').get().n>=200)throw Error('Pilot blog quota reached');db.prepare('INSERT INTO blogs(slug,title,description,lang,footer,mascot,created_at) VALUES(?,?,?,?,?,?,?)').run(id,title,description,lang,footer,mascot,new Date().toISOString());return id;});
}
export function savePost(db,blog,input){return transact(db,()=>savePostInTransaction(db,blog,input));}
function savePostInTransaction(db,blog,input){
  slug(blog);const id=slug(input.slug),title=bounded(input.title,200),body=bounded(input.body,100*1024),state=input.state??'draft';
  if(!title.trim()||!['draft','published','withdrawn'].includes(state)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)throw Error('Invalid post metadata');
  {
    const old=db.prepare('SELECT * FROM posts WHERE blog=? AND slug=?').get(blog,id);
    if((old?.revision??0)!==input.expectedRevision)throw Error('Revision conflict');
    if(!old&&db.prepare('SELECT count(*) AS n FROM posts WHERE blog=?').get(blog).n>=50)throw Error('Pilot post quota reached');
    const tags=JSON.stringify(tagList(input.tags??JSON.parse(old?.tags??'[]'))),kind=input.kind??old?.kind??'post',pinned=input.pinned??!!old?.pinned;
    if(!['post','page'].includes(kind)||typeof pinned!=='boolean')throw Error('Invalid post type or pinned flag');
    const revision=input.expectedRevision+1,published=state==='published'?(old?.published_at??new Date().toISOString()):null;
    db.prepare('INSERT INTO posts(blog,slug,revision,title,body,state,published_at,tags,kind,pinned) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(blog,slug) DO UPDATE SET revision=excluded.revision,title=excluded.title,body=excluded.body,state=excluded.state,published_at=excluded.published_at,tags=excluded.tags,kind=excluded.kind,pinned=excluded.pinned').run(blog,id,revision,title,body,state,published,tags,kind,+pinned);
    db.prepare('INSERT INTO revisions(blog,slug,revision,title,body,state,published_at,tags,kind,pinned) VALUES(?,?,?,?,?,?,?,?,?,?)').run(blog,id,revision,title,body,state,published,tags,kind,+pinned);
    // Keep the currently deployed revision visible when saving a private draft.
    if(state!=='draft')db.prepare('INSERT INTO outbox(blog,slug,revision) VALUES(?,?,?)').run(blog,id,revision);
    return revision;
  }
}
export function importDrafts(db,blog,items){
  if(!Array.isArray(items)||!items.length||items.length>50)throw Error('Invalid import count');
  return transact(db,()=>items.map(item=>({slug:item.slug,revision:savePostInTransaction(db,blog,{...item,state:'draft',expectedRevision:0})})));
}
export function publication(db,blog){
  return db.prepare(`SELECT r.* FROM revisions r JOIN (SELECT slug,max(revision) AS revision FROM outbox WHERE blog=? GROUP BY slug) o ON r.slug=o.slug AND r.revision=o.revision WHERE r.blog=? AND r.state='published'`).all(blog,blog);
}

// Read only immutable publication identifiers for unchanged blogs; no Markdown bodies.
export function publicationIdentities(db){
  return db.prepare(`SELECT r.blog,r.slug,r.revision,r.published_at FROM revisions r
    JOIN (SELECT blog,slug,max(revision) AS revision FROM outbox GROUP BY blog,slug) o
    ON r.blog=o.blog AND r.slug=o.slug AND r.revision=o.revision
    WHERE r.state='published' ORDER BY r.blog,r.slug`).all();
}
// One bounded query for the changed set, not one query per blog.
export function publicationBatch(db,blogs){
  if(!blogs.length)return new Map();
  const markers=blogs.map(()=>'?').join(',');
  const rows=db.prepare(`SELECT r.* FROM revisions r JOIN
    (SELECT blog,slug,max(revision) AS revision FROM outbox WHERE blog IN (${markers}) GROUP BY blog,slug) o
    ON r.blog=o.blog AND r.slug=o.slug AND r.revision=o.revision
    WHERE r.state='published' ORDER BY r.blog,r.slug`).all(...blogs);
  const result=new Map(blogs.map(b=>[b,[]]));
  for(const row of rows)result.get(row.blog).push(row);
  return result;
}

export function updateAppearance(db,input){
 const id=slug(input.blog),layout=input.layout,design=input.design,css=bounded(input.custom_css??'',16384),branding=input.branding;
 if(!['auto','blog','personal','developer'].includes(layout)||!['classic','paper','minimal','terminal','editorial'].includes(design)||typeof branding!=='boolean')throw Error('Invalid appearance');
 // Hosted resource loading is also restricted by the static CSP.
 if(/@import|url\s*\(|\\/i.test(css))throw Error('Custom CSS cannot load external resources or use CSS escapes');
 const result=db.prepare('UPDATE blogs SET layout=?,design=?,custom_css=?,branding=? WHERE slug=?').run(layout,design,css,+branding,id);if(!result.changes)throw Error('Unknown blog');return {slug:id};
}
