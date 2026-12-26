import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import worker,{digest,equalSecret} from '../hosted/worker.mjs';
import {staticSnapshot,collectPublication,readerDeploymentConfig} from '../hosted/publisher.mjs';
const studio='https://studio.example.test',publicOrigin='https://public.example.test',publishKey='f'.repeat(64);
const schema=(await readFile(new URL('../hosted/migrations/0001_pilot.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../hosted/migrations/0002_delete_post.sql',import.meta.url),'utf8'));
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON;'+schema);
 function statement(q,args=[]){return {bind:(...a)=>statement(q,a),async first(){return sql.prepare(q).get(...args)??null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){const r=sql.prepare(q).run(...args);return {meta:{changes:Number(r.changes)}}},q,args}}
 const db={prepare:q=>statement(q),async batch(stmts){sql.exec('BEGIN');try{const a=stmts.map(s=>{const st=sql.prepare(s.q);if(/^SELECT/i.test(s.q))return {results:st.all(...s.args)};return {meta:st.run(...s.args)}});sql.exec('COMMIT');return a}catch(e){sql.exec('ROLLBACK');throw e}}};
 const env={DB:db,STUDIO_ORIGIN:studio,PUBLIC_ORIGIN:publicOrigin,PUBLISH_KEY:publishKey,LOGIN_LIMIT:{limit:async()=>({success:true})},STUDIO_LIMIT:{limit:async()=>({success:true})},ASSETS:{fetch:async()=>new Response('asset')}};
 const req=(path,{method='GET',cookie,csrf,body,origin=studio,key}={})=>worker.fetch(new Request(studio+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(csrf?{'x-panda-token':csrf}:{}),...(key?{Authorization:'Bearer '+key}:{}),...(body===undefined?{}:{'Content-Type':typeof body==='string'?'application/x-www-form-urlencoded':'application/json'})},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})}),env);
 async function owner(id,key){sql.prepare('INSERT INTO accounts(id,credential_hash,created_at) VALUES(?,?,?)').run(id,await digest(key),0);const login=await req('/auth/login',{method:'POST',body:'key='+key});assert.equal(login.status,303);assert.match(login.headers.get('Set-Cookie'),/Secure; HttpOnly; SameSite=Strict/);const cookie=login.headers.get('Set-Cookie').split(';')[0],session=await req('/api/session',{cookie});assert.equal(session.status,200);const csrf=(await session.json()).token;return {cookie,csrf,call:async(p,b)=>{if(p==='/api/save'&&b?.post?.expectedRevision>0&&!b.post.expectedIdentity){const prior=sql.prepare('SELECT identity FROM posts WHERE blog=? AND slug=?').get(b.blog,b.post.slug);if(prior)b={...b,post:{...b.post,expectedIdentity:prior.identity}}}return req(p,{cookie,csrf,...(b===undefined?{}:{method:'POST',body:b})})}}}
 return {sql,req,owner,env};
}
const blog=slug=>({slug,title:'My Blog',description:'text',lang:'en'});
const post=(body,state='draft',expectedRevision=0,slug='hello')=>({slug,title:'Hello',body,state,expectedRevision,tags:['topic'],kind:'post',pinned:false});
test('hosted session, cross-origin mutation, tenant isolation and draft-only access',async()=>{
 const f=fixture(),a=await f.owner('alice','a'.repeat(64)),b=await f.owner('bob','b'.repeat(64));
 assert.equal((await f.req('/api/blogs')).status,401);
 assert.equal((await a.call('/api/blog',blog('alice'))).status,200);
 assert.equal((await b.call('/api/blog',blog('alice'))).status,409);
 assert.equal((await b.call('/api/blog',blog('bob'))).status,200);
 assert.equal((await a.call('/api/save',{blog:'alice',post:post('alice private secret')})).status,200);
 assert.equal((await b.call('/api/posts/alice')).status,404);
 assert.equal((await b.call('/api/save',{blog:'alice',post:post('overwrite','draft',1)})).status,404);
 assert.equal((await b.call('/api/appearance',{blog:'alice',branding:true})).status,404);
 assert.equal((await f.req('/api/save',{method:'POST',cookie:a.cookie,csrf:a.csrf,origin:'https://evil.test',body:{blog:'alice',post:post('bad','published',1)}})).status,403);
 assert.equal((await f.req('/api/blogs',{cookie:a.cookie})).status,403);
 assert.equal((await f.req('/internal/blog/alice')).status,404);
 const pub=await (await f.req('/internal/blog/alice',{key:publishKey})).json();assert.equal(pub.posts.length,0);assert.ok(!JSON.stringify(pub).includes('alice private'));
 assert.equal((await f.req('/auth/logout',{method:'POST',cookie:a.cookie})).status,403);
 assert.equal((await f.req('/api/session',{cookie:a.cookie})).status,200);
 const logout=await f.req('/auth/logout',{method:'POST',cookie:a.cookie,csrf:a.csrf});assert.equal(logout.status,303);assert.equal((await f.req('/api/session',{cookie:a.cookie})).status,401);
 f.sql.close();
});
test('published revision survives draft, conflicts rejected, withdrawal excludes it; snapshot and acknowledgement',async()=>{
 const f=fixture(),a=await f.owner('alice','a'.repeat(64));await a.call('/api/blog',blog('alice'));
 assert.equal((await a.call('/api/save',{blog:'alice',post:post('public <script>alert(1)</script>','published')})).status,200);
 assert.equal((await a.call('/api/save',{blog:'alice',post:post('PRIVATE DRAFT','draft',1)})).status,200);
 assert.equal((await a.call('/api/save',{blog:'alice',post:post('stale','published',1)})).status,409);
 const pub=await (await f.req('/internal/blog/alice',{key:publishKey})).json();assert.equal(pub.posts[0].revision,1);assert.equal(pub.posts[0].state,'published');
 const snapshot=staticSnapshot([pub.blog],pub.posts,publicOrigin,studio);
 const html=snapshot.files.get('blog/alice/hello/index.html');assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('PRIVATE DRAFT'));assert.ok(!html.includes('<script>alert'));
 assert.equal((await f.req('/internal/ack',{method:'POST',key:publishKey,body:{blogs:[{slug:'alice',generation:pub.blog.generation}]}})).status,200);
 assert.equal((await a.call('/api/save',{blog:'alice',post:post('discard','withdrawn',2)})).status,200);
 const next=await (await f.req('/internal/blog/alice',{key:publishKey})).json();assert.equal(next.posts.length,0);assert.ok(next.blog.generation>next.blog.deployed_generation);
 f.sql.close();
});
test('bounded revisions retain current public version, no PHP/HTML execution, mandatory free-host branding',async()=>{
 const f=fixture(),a=await f.owner('alice','a'.repeat(64));await a.call('/api/blog',blog('alice'));
 await a.call('/api/save',{blog:'alice',post:post('public','published')});
 for(let i=1;i<=23;i++)assert.equal((await a.call('/api/save',{blog:'alice',post:post('draft '+i,'draft',i)})).status,200);
 assert.equal(f.sql.prepare('SELECT count(*) AS n FROM revisions').get().n,21);
 assert.equal((await a.call('/api/save',{blog:'alice',post:post('withdraw','withdrawn',24)})).status,200);
 assert.equal(f.sql.prepare('SELECT count(*) AS n FROM revisions').get().n,20);
 const appearance={blog:'alice',layout:'developer',design:'terminal',branding:false,custom_css:''};assert.equal((await a.call('/api/appearance',appearance)).status,400);
 assert.equal((await a.call('/api/appearance',{...appearance,branding:true,custom_css:'@import "x"'})).status,400);
 assert.equal((await a.call('/api/appearance',{...appearance,branding:true})).status,200);
 assert.equal((await a.call('/api/save',{blog:'alice',post:post('x'.repeat(32769),'draft',0,'large')})).status,400);
 const preview=await (await a.call('/api/preview',{body:'<img src=x onerror=alert(1)> [x](javascript:alert(1))'})).json();assert.ok(!preview.html.includes('<img'));assert.ok(!preview.html.includes('href="javascript:'));
 f.sql.close();
});
test('rate limit bindings fail closed, no public signup or account material',async()=>{
 const f=fixture();f.env.LOGIN_LIMIT={limit:async()=>({success:false})};
 assert.equal((await f.req('/auth/login',{method:'POST',body:'key='+'a'.repeat(64)})).status,429);
 f.env.LOGIN_LIMIT={limit:async()=>({success:true})};const a=await f.owner('alice','a'.repeat(64));
 f.env.STUDIO_LIMIT={limit:async()=>({success:false})};assert.equal((await a.call('/api/blogs')).status,429);
 assert.equal((await f.req('/auth/signup',{method:'POST',body:'name=x'})).status,303);
 f.sql.close();
});

test('rejects normalized Unicode overflow and amplified references, isolates corrupted tenant',async()=>{
 const f=fixture(),a=await f.owner('alice','a'.repeat(64)),b=await f.owner('bob','b'.repeat(64));await a.call('/api/blog',blog('alice'));await b.call('/api/blog',blog('bob'));
 const huge='[a]: https://example.com/'+ 'x'.repeat(10000)+'\n\n'+'[x][a] '.repeat(1800);
 assert.ok(Buffer.byteLength(huge)<32768);
 assert.equal((await a.call('/api/save',{blog:'alice',post:{...post('x','published'),tags:['İ'.repeat(40)]}})).status,400);
 assert.equal((await a.call('/api/save',{blog:'alice',post:post(huge,'published')})).status,400);
 assert.equal((await b.call('/api/save',{blog:'bob',post:post('valid','published')})).status,200);
 const good=await (await f.req('/internal/blog/bob',{key:publishKey})).json();const bad=await (await f.req('/internal/blog/alice',{key:publishKey})).json();
 const corrupted={...good.posts[0],blog:'alice',tags:JSON.stringify(['İ'.repeat(40)])};
 const result=staticSnapshot([bad.blog,good.blog],[corrupted,...good.posts],publicOrigin,studio);
 assert.deepEqual(result.quarantined,[{slug:'alice',generation:bad.blog.generation}]);
 assert.equal(result.files.has('blog/alice/hello/index.html'),false);
 assert.match(result.files.get('blog/bob/hello/index.html'),/valid/);
 assert.equal((await f.req('/internal/ack',{method:'POST',key:publishKey,body:{blogs:result.accepted,quarantined:result.quarantined}})).status,200);
 const after=await (await f.req('/internal/manifest',{key:publishKey})).json();assert.equal(after.blogs[0].blocked_generation,bad.blog.generation);
 f.sql.close();
});
test('preserves first publication date through private edits and republish',async()=>{
 const f=fixture(),a=await f.owner('alice','a'.repeat(64));await a.call('/api/blog',blog('alice'));
 await a.call('/api/save',{blog:'alice',post:post('first','published')});
 const first=f.sql.prepare('SELECT published_at FROM posts').get().published_at;
 await a.call('/api/save',{blog:'alice',post:post('editor','draft',1)});
 await a.call('/api/save',{blog:'alice',post:post('updated','published',2)});
 assert.equal(f.sql.prepare('SELECT published_at FROM posts').get().published_at,first);
 f.sql.close();
});
test('deletion frees quota, erases revisions, queues withdrawal and prevents stale slug reuse',async()=>{
 const f=fixture(),a=await f.owner('alice','a'.repeat(64)),b=await f.owner('bob','b'.repeat(64));await a.call('/api/blog',blog('alice'));
 const first=await (await a.call('/api/save',{blog:'alice',post:post('private','published')})).json();assert.match(first.identity,/^[a-f0-9]{32}$/);
 for(let i=1;i<25;i++)assert.equal((await a.call('/api/save',{blog:'alice',post:post('draft','draft',0,'p'+i)})).status,200);
 assert.equal((await a.call('/api/save',{blog:'alice',post:post('too many','draft',0,'overflow')})).status,409);
 const req={blog:'alice',slug:'hello',expectedRevision:1,expectedIdentity:first.identity};
 assert.equal((await b.call('/api/delete',req)).status,404);
 const generation=f.sql.prepare('SELECT generation FROM blogs').get().generation;
 assert.equal((await a.call('/api/delete',req)).status,200);
 for(const table of ['posts','revisions','public_revisions'])assert.equal(f.sql.prepare('SELECT count(*) n FROM '+table+' WHERE slug=?').get('hello').n,0);
 assert.equal(f.sql.prepare('SELECT generation FROM blogs').get().generation,generation+1);
 const second=await (await a.call('/api/save',{blog:'alice',post:post('new draft')})).json();assert.notEqual(first.identity,second.identity);assert.equal(second.revision,1);
 assert.equal((await a.call('/api/delete',req)).status,409);
 assert.equal((await a.call('/api/save',{blog:'alice',post:{...post('STALE','published',1),expectedIdentity:first.identity}})).status,409);
 f.sql.close();
});
test('publisher accepts consistent newer generation and reader config has no version URLs or code',async()=>{
 const result=await collectPublication({blogs:[{slug:'alice',generation:1}]},async()=>({blog:{slug:'alice',generation:2},posts:[]}));
 assert.equal(result.blogs[0].generation,2);const config=readerDeploymentConfig('./public');assert.equal(config.preview_urls,false);assert.equal(config.main,undefined);assert.equal(config.assets.not_found_handling,'404-page');
});
test('typed HTTP errors, normalized access key, constant-time comparison and safe preview',async()=>{
 const f=fixture(),a=await f.owner('alice','a'.repeat(64));assert.equal(await equalSecret('a'.repeat(64),'a'.repeat(64)),true);assert.equal(await equalSecret('a'.repeat(64),'a'.repeat(63)+'b'),false);assert.equal(await equalSecret('secret','short'),false);
 assert.equal((await f.req('/auth/login',{method:'POST',body:'key='+encodeURIComponent(' '+('A'.repeat(64))+' ')})).status,303);
 assert.equal((await a.call('/api/preview',{body:'x'.repeat(70000)})).status,413);
 const preview=await (await a.call('/api/preview',{body:'![alt](https://example.test/x) ![alt](data:image/png;base64,AA==)'})).json();assert.doesNotMatch(preview.html,/<img/);
 f.env.STUDIO_ORIGIN='http://not-https.test';assert.equal((await f.req('/api/blogs',{cookie:a.cookie,csrf:a.csrf})).status,500);
 f.sql.close();
});
test('migration 0002 backfills existing post identity without changing publication history',async()=>{
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON;'+await readFile(new URL('../hosted/migrations/0001_pilot.sql',import.meta.url),'utf8'));
 db.prepare('INSERT INTO accounts(id,credential_hash,created_at) VALUES(?,?,?)').run('alice','x',0);
 db.prepare('INSERT INTO blogs(slug,owner,title,description,lang,created_at) VALUES(?,?,?,?,?,?)').run('alice','alice','A','','en','2026-01-01');
 db.prepare("INSERT INTO posts(blog,slug,revision,title,body,state,published_at,tags,kind,pinned) VALUES('alice','hello',1,'H','x','published','2026-01-01','[]','post',0)").run();
 const before=db.prepare('SELECT generation FROM blogs').get().generation;
 db.exec(await readFile(new URL('../hosted/migrations/0002_delete_post.sql',import.meta.url),'utf8'));
 assert.match(db.prepare('SELECT identity FROM posts').get().identity,/^[0-9a-f]{32}$/);assert.equal(db.prepare('SELECT count(*) n FROM revisions').get().n,1);assert.equal(db.prepare('SELECT generation FROM blogs').get().generation,before);db.close();
});
