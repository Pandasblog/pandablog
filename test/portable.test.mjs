import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {runInNewContext} from 'node:vm';
import {openStore,createBlog,savePost,publication,importDrafts,schema} from '../src/store.mjs';
import {snapshot,publish,exportSource} from '../src/publish.mjs';
import {importMarkdownFolder,restoreDrafts} from '../src/portable.mjs';
import {parseMarkdown,markdownFile} from '../studio/portable.mjs';
const base='https://example.org';
function setup(t){const dir=mkdtempSync(join(tmpdir(),'panda-portable-')),db=openStore(join(dir,'private','db.sqlite'));t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});createBlog(db,{slug:'one',title:'One',lang:'ur'});return {db,dir};}
const post=(slug,extra={})=>({slug,title:slug,body:'Visible words',state:'published',expectedRevision:0,...extra});
test('metadata migration preserves old revisions and defaults',t=>{
 const dir=mkdtempSync(join(tmpdir(),'panda-migrate-')),file=join(dir,'db.sqlite');t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const old=new DatabaseSync(file);old.exec(schema);old.prepare('INSERT INTO blogs VALUES(?,?,?,?,?,?,?)').run('one','One','','en',0,0,'2026-01-01T00:00:00.000Z');old.prepare('INSERT INTO posts VALUES(?,?,?,?,?,?,?)').run('one','hello',1,'Hello','Legacy','published','2026-01-01T00:00:00.000Z');old.prepare('INSERT INTO revisions VALUES(?,?,?,?,?,?,?)').run('one','hello',1,'Hello','Legacy','published','2026-01-01T00:00:00.000Z');old.prepare('INSERT INTO outbox(blog,slug,revision) VALUES(?,?,?)').run('one','hello',1);old.close();
 const db=openStore(file);try{assert.equal(publication(db,'one')[0].tags,'[]');assert.equal(publication(db,'one')[0].kind,'post');assert.equal(publication(db,'one')[0].body,'Legacy');}finally{db.close();}
});
test('tags, pages, pinned items, RTL, and search stay bound to published revisions',t=>{
 const {db,dir}=setup(t);savePost(db,'one',post('hello',{tags:['India','भारत'],pinned:true,body:'Visible phrase [link](https://example.org/secret-link)'}));savePost(db,'one',post('about',{kind:'page',body:'About us'}));savePost(db,'one',post('hidden',{state:'draft',tags:['secret'],body:'NOT PUBLIC'}));savePost(db,'one',post('hello',{state:'draft',expectedRevision:1,tags:['private'],body:'PRIVATE REVISION'}));
 const files=snapshot(db,base,base),home=files.get('blog/one/index.html'),tags=files.get('blog/one/tags/index.html'),search=files.get('blog/one/tags/search/index.html');
 assert.match(home,/dir="rtl"/);assert.match(home,/Featured/);assert.match(tags,/भारत/);assert.match(tags,/india/);assert.match(search,/Visible phrase/);assert.match(search,/About us/);assert.doesNotMatch(search,/secret-link|PRIVATE REVISION|NOT PUBLIC/);assert.doesNotMatch(tags,/private|secret/);
 assert.doesNotMatch(files.get('blog/one/feed.xml'),/About us/);assert.doesNotMatch(files.get('blog/one/about/index.html'),/min read|post-neighbours|<script/);
 const elements=[{dataset:{search:'Visible phrase भारत'}},{dataset:{search:'About us'}}],input={value:'',addEventListener(_,fn){this.change=fn;}},count={};
 runInNewContext(files.get('assets/search.js'),{document:{getElementById:id=>({'search-query':input,'search-results':{children:elements},'search-count':count})[id]}});
 input.value='भारत phrase';input.change();assert.equal(elements[0].hidden,false);assert.equal(elements[1].hidden,true);assert.equal(count.textContent,'1 result');
 const first=publish(db,join(dir,'public'),base,base);assert.equal(first.renderedBlogs,1);
 savePost(db,'one',post('hello',{expectedRevision:2,state:'withdrawn'}));const next=publish(db,join(dir,'public'),base,base);
 assert.ok(next.removedFiles>=2);assert.equal(snapshot(db,base,base).has('blog/one/tags/search/index.html'),false);
 assert.throws(()=>savePost(db,'one',post('bad',{tags:['<script>']})),/Invalid tag/);
});
test('portable Markdown round trip and atomic imports never auto-publish',t=>{
 const {db,dir}=setup(t);const p=post('hello',{tags:['writing'],kind:'page',pinned:true,body:'## Heading\n\nText'});const text=markdownFile(p),parsed=parseMarkdown(text,'hello.md');
 assert.deepEqual(parsed,{...p,state:'draft'});assert.throws(()=>parseMarkdown('---\ntitle: X\nunknown: y\n---\nA','x.md'),/Unsupported/);
 const folder=join(dir,'imports');mkdirSync(folder);writeFileSync(join(folder,'hello.md'),text);writeFileSync(join(folder,'other.md'),'# Other\n\nBody');
 const result=importMarkdownFolder(db,'one',folder);assert.equal(result.length,2);assert.equal(publication(db,'one').length,0);assert.equal(db.prepare('SELECT kind FROM posts WHERE slug=?').get('hello').kind,'page');
 assert.throws(()=>importDrafts(db,'one',[post('new'),p]),/conflict/);assert.equal(db.prepare('SELECT count(*) n FROM posts WHERE slug=?').get('new').n,0);
});
test('backup restoration is private, transactional and never overwrites an existing post',t=>{
 const {db,dir}=setup(t);savePost(db,'one',post('hello',{pinned:true,tags:['notes']}));savePost(db,'one',post('hidden',{state:'draft',body:'Private note'}));const backup=join(dir,'backup');exportSource(db,'one',backup);
 assert.match(readFileSync(join(backup,'hello.md'),'utf8'),/tags: \["notes"\]/);
 createBlog(db,{slug:'two',title:'Two'});assert.equal(restoreDrafts(db,'two',join(backup,'backup.json')).length,2);assert.equal(publication(db,'two').length,0);assert.equal(db.prepare('SELECT body FROM posts WHERE blog=? AND slug=?').get('two','hidden').body,'Private note');assert.throws(()=>restoreDrafts(db,'two',join(backup,'backup.json')),/conflict/);
});
test('safe subset supports multiline tags, quoted text, non-ASCII file names',()=>{
 const result=parseMarkdown("---\ntitle: 'Panda''s blog'\ntags:\n  - alpha\n  - 'two words'\n---\n\nHello", '日本語.md');
 assert.equal(result.title,"Panda's blog");assert.deepEqual(result.tags,['alpha','two words']);assert.match(result.slug,/^post-[a-z0-9]+$/);
});
