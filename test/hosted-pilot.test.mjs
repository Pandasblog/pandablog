import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import worker,{digest} from '../hosted/worker.mjs';
import {staticSnapshot} from '../hosted/publisher.mjs';
const studio='https://studio.example.test',publicOrigin='https://public.example.test',publishKey='f'.repeat(64);
const schema=await readFile(new URL('../hosted/migrations/0001_pilot.sql',import.meta.url),'utf8');
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON;'+schema);
 function statement(q,args=[]){return {bind:(...a)=>statement(q,a),async first(){return sql.prepare(q).get(...args)??null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){const r=sql.prepare(q).run(...args);return {meta:{changes:Number(r.changes)}}},q,args}}
 const db={prepare:q=>statement(q),async batch(stmts){sql.exec('BEGIN');try{const a=stmts.map(s=>{const st=sql.prepare(s.q);if(/^SELECT/i.test(s.q))return {results:st.all(...s.args)};return {meta:st.run(...s.args)}});sql.exec('COMMIT');return a}catch(e){sql.exec('ROLLBACK');throw e}}};
 const env={DB:db,STUDIO_ORIGIN:studio,PUBLIC_ORIGIN:publicOrigin,PUBLISH_KEY:publishKey,LOGIN_LIMIT:{limit:async()=>({success:true})},STUDIO_LIMIT:{limit:async()=>({success:true})},ASSETS:{fetch:async()=>new Response('asset')}};
 const req=(path,{method='GET',cookie,csrf,body,origin=studio,key}={})=>worker.fetch(new Request(studio+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(csrf?{'x-panda-token':csrf}:{}),...(key?{Authorization:'Bearer '+key}:{}),...(body===undefined?{}:{'Content-Type':typeof body==='string'?'application/x-www-form-urlencoded':'application/json'})},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})}),env);
 async function owner(id,key){sql.prepare('INSERT INTO accounts(id,credential_hash,created_at) VALUES(?,?,?)').run(id,await digest(key),0);const login=await req('/auth/login',{method:'POST',body:'key='+key});assert.equal(login.status,303);assert.match(login.headers.get('Set-Cookie'),/Secure; HttpOnly; SameSite=Strict/);const cookie=login.headers.get('Set-Cookie').split(';')[0],session=await req('/api/session',{cookie});assert.equal(session.status,200);const csrf=(await session.json()).token;return {cookie,csrf,call:(p,b)=>req(p,{cookie,csrf,...(b===undefined?{}:{method:'POST',body:b})})}}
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
 const logout=await f.req('/auth/logout',{method:'POST',cookie:a.cookie});assert.equal(logout.status,303);assert.equal((await f.req('/api/session',{cookie:a.cookie})).status,401);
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
