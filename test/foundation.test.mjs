import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,existsSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore,createBlog,savePost,publication} from '../src/store.mjs';
import {publish,snapshot,manifest,exportStatic,exportSource} from '../src/publish.mjs';
import {markdown,slug,origin} from '../src/render.mjs';
const base='https://read.example.org',brand='https://panda.example.org';
function setup(t){const dir=mkdtempSync(join(tmpdir(),'panda-'));const db=openStore(join(dir,'private','db.sqlite'));t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});createBlog(db,{slug:'one',title:'First & blog'});return {db,dir,root:join(dir,'public')};}
const post=(expectedRevision,state,body='Hello **Panda**')=>({slug:'hello',title:'Hello <Panda>',body,state,expectedRevision});
test('static publication: drafts never leak, no JavaScript, feeds, deterministic snapshot, withdrawal',t=>{
 const {db,root}=setup(t);savePost(db,'one',post(0,'draft','SECRET'));
 assert.equal(snapshot(db,base,brand).has('blog/one/hello/index.html'),false);
 savePost(db,'one',post(1,'published'));let result=publish(db,root,base,brand);
 const html=readFileSync(join(root,'current/blog/one/hello/index.html'),'utf8');
 assert.match(html,/<strong>Panda<\/strong>/);assert.doesNotMatch(html,/<script|SECRET|<Panda>/);assert.match(html,/A little Panda Blog/);
 assert.match(readFileSync(join(root,'current/blog/one/feed.xml'),'utf8'),/Hello/);
 assert.equal(result.files,8);assert.deepEqual(manifest(snapshot(db,base,brand)),result.manifest);
 savePost(db,'one',post(2,'draft','NEW SECRET'));publish(db,root,base,brand);
 assert.equal(readFileSync(join(root,'current/blog/one/hello/index.html'),'utf8'),html);
 savePost(db,'one',post(3,'withdrawn'));publish(db,root,base,brand);
 assert.equal(existsSync(join(root,'current/blog/one/hello/index.html')),false);
 assert.equal(readdirSync(root).filter(x=>x.startsWith('release-')).length,1);
 assert.doesNotMatch(readFileSync(join(root,'current/blog/one/feed.xml'),'utf8'),/Hello/);
});
test('optimistic revision, tenant scoping, missing blog',t=>{
 const {db}=setup(t);createBlog(db,{slug:'two',title:'Second'});
 savePost(db,'one',post(0,'published'));assert.throws(()=>savePost(db,'one',post(0,'published')),/conflict/);
 savePost(db,'two',post(0,'draft','PRIVATE TWO'));assert.equal(publication(db,'two').length,0);
 assert.equal(publication(db,'one').length,1);assert.throws(()=>savePost(db,'missing',post(0,'published')));
});
test('safe Markdown and paths',()=>{
 const value=markdown('<script>alert(1)</script> [bad](javascript:alert(1)) [a](data:text/html,a) ![image](https://external.example/x)');
 assert.doesNotMatch(value,/<script|href="javascript:|href="data:|<img/);
 for(const s of ['../x','%2f','admin','a/b','X','a\\b'])assert.throws(()=>slug(s));
 assert.throws(()=>origin('https://example.org/path'));assert.throws(()=>origin('http://example.org'));
});
test('private backup separate from public static export',t=>{
 const {db,dir}=setup(t);savePost(db,'one',post(0,'draft','PRIVATE'));createBlog(db,{slug:'two',title:'Other'});
 exportSource(db,'one',join(dir,'backup'));exportStatic(db,join(dir,'static'),'one',base,brand);
 assert.match(readFileSync(join(dir,'backup/hello.md'),'utf8'),/PRIVATE/);
 assert.equal(existsSync(join(dir,'static/blog/one/hello/index.html')),false);
 assert.equal(existsSync(join(dir,'static/blog/two/index.html')),false);
});
test('failed publish preserves previous active release and pending intent',t=>{
 const {db,root}=setup(t);savePost(db,'one',post(0,'published'));publish(db,root,base,brand);
 savePost(db,'one',post(1,'withdrawn'));assert.throws(()=>publish(db,root,'http://bad.example',brand));
 assert.ok(existsSync(join(root,'current/blog/one/hello/index.html')));
 assert.equal(db.prepare("SELECT count(*) n FROM outbox WHERE status='queued'").get().n,1);
 publish(db,root,base,brand);assert.equal(existsSync(join(root,'current/blog/one/hello/index.html')),false);
});
test('all eight footer options, non-ASCII article and bounds',t=>{
 const {db}=setup(t);
 for(let f=0;f<4;f++)for(let m=0;m<2;m++)createBlog(db,{slug:'b'+f+m,title:'日本語',lang:'ja',footer:f,mascot:m});
 const files=snapshot(db,base,brand);assert.equal([...files.keys()].filter(x=>x.endsWith('index.html')).length,9);
 assert.throws(()=>savePost(db,'one',post(0,'draft','x'.repeat(102401))),/limit/);
});
test('HTTP reader uses static files and rejects non-public files',async t=>{
 const {db,root}=setup(t);savePost(db,'one',post(0,'published'));publish(db,root,base,brand);
 const {preview}=await import('../src/serve.mjs');const server=preview(root);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const url='http://127.0.0.1:'+server.address().port;
 const res=await fetch(url+'/blog/one/hello/');assert.equal(res.status,200);assert.match(await res.text(),/Hello/);
 assert.match(res.headers.get('content-security-policy'),/default-src 'none'/);
 assert.equal((await fetch(url+'/blog/one/hello',{redirect:'manual'})).status,308);
 for(const path of ['/private/db.sqlite','/_headers','/%2e%2e%2fprivate/db.sqlite','/blog/unknown/'])assert.equal((await fetch(url+path)).status,404);
 assert.equal((await fetch(url+'/blog/one/hello/',{method:'POST'})).status,405);
});
