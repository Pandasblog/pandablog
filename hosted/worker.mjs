// Hosted control plane. Public reading remains on the separate static Pages origin.
import MarkdownIt from 'markdown-it';
import {cleanText as text, tagList, hostedMarkdownBudget} from '../src/content-policy.mjs';
const md=new MarkdownIt({html:false,linkify:false,maxNesting:20});
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
md.renderer.rules.image=(tokens,i)=>escape(tokens[i].content);
const enc=new TextEncoder(), MAX_BODY=32768, MAX_JSON=65536, MAX_AGE=7*86400;
const NO_STORE={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src blob: data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
export const digest=async value=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value))));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const validKey=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const json=(obj,status=200,headers={})=>new Response(JSON.stringify(obj),{status,headers:{...NO_STORE,'Content-Type':'application/json; charset=utf-8',...headers}});
const error=(message,status=400)=>json({error:message},status);
const redirect=(path,headers={})=>new Response(null,{status:303,headers:{...NO_STORE,Location:path,...headers}});
const cookie=(secret,age=MAX_AGE)=>'__Host-panda='+secret+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
const now=()=>Math.floor(Date.now()/1000);
const slug=v=>typeof v==='string'&&/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(v)&&!['index','404','feed','atom','rss','sitemap','assets','admin','api','tags','robots'].includes(v);
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const invalid=(message,status=400)=>{throw new HttpError(status,message)};
export async function equalSecret(expected,supplied){
 if(typeof expected!=='string'||typeof supplied!=='string'||expected.length!==supplied.length)return false;
 const a=await crypto.subtle.digest('SHA-256',enc.encode(expected)),b=await crypto.subtle.digest('SHA-256',enc.encode(supplied));
 if(typeof crypto.subtle.timingSafeEqual==='function')return crypto.subtle.timingSafeEqual(a,b);
 // Portable WebCrypto verification fallback for the Node test runtime.
 const ca=await crypto.subtle.importKey('raw',a,{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const cb=await crypto.subtle.importKey('raw',b,{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const message=enc.encode('panda-token-v1');
 return crypto.subtle.verify('HMAC',ca,await crypto.subtle.sign('HMAC',cb,message),message);
}
async function parseJSON(req){let result;try{result=JSON.parse(await body(req))}catch(e){if(e instanceof HttpError)throw e;invalid('Invalid JSON')}return result}
async function body(req){
 const reader=req.body?.getReader();if(!reader)invalid('Missing body');
 const chunks=[];let len=0;try{for(;;){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>MAX_JSON){await reader.cancel();invalid('Request too large',413)}chunks.push(value)}}finally{reader.releaseLock()}
 const all=new Uint8Array(len);let off=0;for(const c of chunks){all.set(c,off);off+=c.length}
 return new TextDecoder().decode(all);
}
const query=(db,sql,...params)=>db.prepare(sql).bind(...params);
const rows=async(db,sql,...p)=>(await query(db,sql,...p).all()).results;
async function auth(req,db){
 const raw=req.headers.get('Cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith('__Host-panda='))?.slice(13);
 if(!validKey(raw))return null;
 const hash=await digest(raw);const row=await query(db,'SELECT s.owner FROM sessions s JOIN accounts a ON a.id=s.owner WHERE s.hash=? AND s.expires>? AND a.enabled=1',hash,now()).first();
 return row?{owner:row.owner,hash,csrf:await digest('csrf:'+raw)}:null;
}
const postOrigin=(req,origin)=>req.headers.get('Origin')===origin && req.headers.get('Sec-Fetch-Site')!=='cross-site';
const siteCols='slug,title,description,lang,footer,mascot,created_at,layout,design,custom_css,branding,generation,deployed_generation,blocked_generation';
const owned=(db,owner,blog)=>query(db,'SELECT slug FROM blogs WHERE slug=? AND owner=?',blog,owner).first();
const publicPosts='SELECT r.blog,r.slug,r.revision,r.title,r.body,r.state,r.published_at,r.tags,r.kind,r.pinned FROM public_revisions p JOIN revisions r ON r.blog=p.blog AND r.slug=p.slug AND r.revision=p.revision';
function validateOrigin(env){try{const u=new URL(env.STUDIO_ORIGIN),v=new URL(env.PUBLIC_ORIGIN);if(u.origin!==env.STUDIO_ORIGIN||v.origin!==env.PUBLIC_ORIGIN||u.protocol!=='https:'||v.protocol!=='https:'||u.origin===v.origin)throw Error();return u.origin;}catch{invalid('Studio origin configuration unavailable',500)}}
export default {async fetch(req,env){
 try{
 const origin=validateOrigin(env),url=new URL(req.url),db=env.DB,p=url.pathname;
 if(url.origin!==origin)return error('Unknown host',421);
 if(req.method==='POST'&&!postOrigin(req,origin)&&!p.startsWith('/internal/'))return error('Invalid request origin',403);
 // The publisher receives only public fields, never draft rows, account IDs, or session data.
 if(p.startsWith('/internal/')){
  const key=env.PUBLISH_KEY;
  if(!validKey(key)||!await equalSecret('Bearer '+key,req.headers.get('Authorization')))return error('Not found',404);
  if(p==='/internal/manifest'&&req.method==='GET')return json({blogs:await rows(db,'SELECT slug,generation,deployed_generation,blocked_generation FROM blogs ORDER BY slug')});
  if(p.startsWith('/internal/blog/')&&req.method==='GET'){
   const blog=p.slice(15);if(!slug(blog))return error('Not found',404);
   const [meta,posts]=await db.batch([query(db,'SELECT '+siteCols+' FROM blogs WHERE slug=?',blog),query(db,publicPosts+' WHERE r.blog=? ORDER BY r.slug',blog)]);
   return meta.results.length?json({blog:meta.results[0],posts:posts.results}):error('Not found',404);
  }
  if(p==='/internal/ack'&&req.method==='POST'){
   const x=await parseJSON(req);const validReceipt=items=>Array.isArray(items)&&items.length<=20&&items.every(b=>b&&slug(b.slug)&&Number.isSafeInteger(b.generation)&&b.generation>=0);
   if(!x||!validReceipt(x.blogs)||!validReceipt(x.quarantined??[])||x.blogs.length+(x.quarantined??[]).length>20)return error('Invalid manifest receipt');
   const updates=[...x.blogs.map(b=>query(db,'UPDATE blogs SET deployed_generation=max(deployed_generation,?),blocked_generation=CASE WHEN blocked_generation<=? THEN -1 ELSE blocked_generation END WHERE slug=? AND generation>=?',b.generation,b.generation,b.slug,b.generation)),...(x.quarantined??[]).map(b=>query(db,'UPDATE blogs SET blocked_generation=max(blocked_generation,?) WHERE slug=? AND generation=?',b.generation,b.slug,b.generation))];
   if(updates.length)await db.batch(updates);
   return json({ok:true});
  }
  return error('Not found',404);
 }
 if(p==='/auth/login'&&req.method==='POST'){
  if(!env.LOGIN_LIMIT||!(await env.LOGIN_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')??'unknown'})).success)return error('Too many sign-in attempts. Try later.',429);
  if(!req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return error('Invalid request');
  const value=(new URLSearchParams(await body(req)).get('key')??'').trim().toLowerCase();if(!validKey(value))return redirect('/login.html?invalid=1');
  const account=await query(db,'SELECT id FROM accounts WHERE credential_hash=? AND enabled=1',await digest(value)).first();
  if(!account)return redirect('/login.html?invalid=1');
  const secret=random(),hash=await digest(secret);
  await db.batch([query(db,'DELETE FROM sessions WHERE owner=? AND (expires<=? OR hash NOT IN (SELECT hash FROM sessions WHERE owner=? ORDER BY expires DESC LIMIT 3))',account.id,now(),account.id),query(db,'INSERT INTO sessions(hash,owner,expires) VALUES(?,?,?)',hash,account.id,now()+MAX_AGE)]);
  return redirect('/',{'Set-Cookie':cookie(secret)});
 }
 if(p==='/login.html'||p==='/studio.css'||p==='/login.mjs'){
  if(req.method!=='GET'&&req.method!=='HEAD')return error('Not found',404);
  const asset=await env.ASSETS.fetch(req);return new Response(asset.body,{status:asset.status,headers:{...NO_STORE,'Content-Type':p.endsWith('.css')?'text/css':p.endsWith('.mjs')?'text/javascript':'text/html; charset=utf-8'}});
 }
 const session=await auth(req,db);
 if(!session)return p.startsWith('/api/')?error('Sign in to Panda Studio',401):redirect('/login.html');
 if(p.startsWith('/api/')&&(!env.STUDIO_LIMIT||!(await env.STUDIO_LIMIT.limit({key:session.owner})).success))return error('Please wait before making another request',429);
 if(p==='/auth/logout'&&req.method==='POST'){
  if(!await equalSecret(session.csrf,req.headers.get('x-panda-token')))return error('Invalid session',403);
  await query(db,'DELETE FROM sessions WHERE hash=?',session.hash).run();return redirect('/login.html',{'Set-Cookie':cookie('',0)});
 }
 if(!p.startsWith('/api/')){
  if(!['/','/index.html','/studio.mjs','/drafts.mjs','/portable.mjs'].includes(p)&&!/^\/markdown-it\.[a-f0-9]{16}\.js$/.test(p)||!['GET','HEAD'].includes(req.method))return error('Not found',404);
  const html=p==='/'||p==='/index.html';const asset=await env.ASSETS.fetch(html?new Request(origin+'/index.html',req):req);return new Response(asset.body,{status:asset.status,headers:{...NO_STORE,'Content-Type':html?'text/html; charset=utf-8':'text/javascript; charset=utf-8'}});
 }
 if(p==='/api/session'&&req.method==='GET')return json({token:session.csrf,account:session.owner,hosted:true,publicOrigin:env.PUBLIC_ORIGIN});
 if(!await equalSecret(session.csrf,req.headers.get('x-panda-token')))return error('Invalid session',403);
 if(p==='/api/blogs'&&req.method==='GET')return json(await rows(db,'SELECT '+siteCols+' FROM blogs WHERE owner=? ORDER BY slug',session.owner));
 if(p.startsWith('/api/posts/')&&req.method==='GET'){
  const blog=p.slice(11);if(!slug(blog)||!await owned(db,session.owner,blog))return error('Not found',404);
  return json((await rows(db,'SELECT slug,title,body,state,revision,published_at,tags,kind,pinned,identity FROM posts WHERE blog=? ORDER BY slug',blog)).map(r=>({...r,tags:JSON.parse(r.tags),pinned:!!r.pinned})));
 }
 if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return error('Not found',404);
 const x=await parseJSON(req);if(!x||typeof x!=='object'||Array.isArray(x))return error('Invalid request');
 if(p==='/api/blog'){
  if(!slug(x.slug)||!text(x.title,200)||!x.title.trim()||!text(x.description??'',1000)||typeof x.lang!=='string'||!/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(x.lang))return error('Invalid blog metadata');
  const res=await query(db,'INSERT OR IGNORE INTO blogs(slug,owner,title,description,lang,created_at) VALUES(?,?,?,?,?,?)',x.slug,session.owner,x.title,x.description??'',x.lang,new Date().toISOString()).run();
  return res.meta.changes?json({slug:x.slug}):error('Slug unavailable or your pilot blog already exists',409);
 }
 if(p==='/api/preview'){try{hostedMarkdownBudget(x.body)}catch(e){return error(e.message)}const html=md.render(x.body);if(enc.encode(html).length>262144)return error('Preview too large',413);return json({html})}
 if(p==='/api/github-projects')return error('Hosted GitHub import is disabled in the security pilot. Import Markdown instead.',409);
 if(!slug(x.blog)||!await owned(db,session.owner,x.blog))return error('Not found',404);
 if(p==='/api/blog/settings'){
  if(!text(x.title,200)||!x.title.trim()||!text(x.description??'',1000)||typeof x.lang!=='string'||!/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(x.lang)||!Number.isInteger(x.footer)||x.footer<0||x.footer>3||!Number.isInteger(x.mascot)||x.mascot<0||x.mascot>1)return error('Check blog name, description, language and footer choices');
  await query(db,'UPDATE blogs SET title=?,description=?,lang=?,footer=?,mascot=?,generation=generation+1 WHERE slug=? AND owner=?',x.title,x.description??'',x.lang,x.footer,x.mascot,x.blog,session.owner).run();return json({slug:x.blog});
 }
 if(p==='/api/appearance'){
  if(!['auto','blog','personal','developer'].includes(x.layout)||!['classic','paper','minimal','terminal','editorial'].includes(x.design)||x.custom_css!==''||x.branding!==true)return error('Choose a hosted layout/preset; custom CSS is local-only in the pilot and Panda footer is required');
  await query(db,'UPDATE blogs SET layout=?,design=?,custom_css=?,generation=generation+1 WHERE slug=? AND owner=?',x.layout,x.design,x.custom_css??'',x.blog,session.owner).run();return json({slug:x.blog});
 }
 if(p==='/api/save'){
  const a=x.post;if(!a||!slug(a.slug))return error('Choose a lowercase URL slug with letters, numbers or hyphens');
  if(!text(a.title,200)||!a.title.trim())return error('Enter a title under 200 bytes');
  if(!text(a.body,MAX_BODY))return error('Post exceeds 32 KiB or contains invalid text');
  if(!Number.isSafeInteger(a.expectedRevision)||a.expectedRevision<0||a.expectedRevision>=2147483647||!['draft','published','withdrawn'].includes(a.state)||!['post','page'].includes(a.kind)||typeof a.pinned!=='boolean')return error('Invalid post state or revision; reload and retry');
  let tag;try{tag=JSON.stringify(tagList(a.tags??[]));if(a.state==='published')hostedMarkdownBudget(a.body)}catch(e){return error(e.message)}
  const date=a.state==='published'?new Date().toISOString():null;
  let res,identity=a.expectedIdentity;
  if(a.expectedRevision===0){
   identity=random().slice(0,32);
   res=await query(db,'INSERT OR IGNORE INTO posts(blog,slug,revision,title,body,state,published_at,tags,kind,pinned,identity) SELECT ?,?,1,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM blogs WHERE slug=? AND owner=?)',x.blog,a.slug,a.title,a.body,a.state,date,tag,a.kind,+a.pinned,identity,x.blog,session.owner).run();
  }else{
   if(typeof identity!=='string'||!/^[0-9a-f]{32}$/.test(identity))return error('Reload the post before editing',409);
   res=await query(db,'UPDATE posts SET revision=revision+1,title=?,body=?,state=?,published_at=coalesce(published_at,?),tags=?,kind=?,pinned=? WHERE blog=? AND slug=? AND revision=? AND identity=? AND EXISTS(SELECT 1 FROM blogs WHERE slug=? AND owner=?)',a.title,a.body,a.state,date,tag,a.kind,+a.pinned,x.blog,a.slug,a.expectedRevision,identity,x.blog,session.owner).run();
  }
  return res.meta.changes?json({revision:a.expectedRevision+1,identity}):error('Revision conflict. Reload or export your draft.',409);
 }
 if(p==='/api/delete'){
  if(!slug(x.slug)||!Number.isSafeInteger(x.expectedRevision)||x.expectedRevision<1||typeof x.expectedIdentity!=='string'||!/^[0-9a-f]{32}$/.test(x.expectedIdentity))return error('Invalid post identity or revision');
  const res=await query(db,'DELETE FROM posts WHERE blog=? AND slug=? AND revision=? AND identity=? AND EXISTS(SELECT 1 FROM blogs WHERE slug=? AND owner=?)',x.blog,x.slug,x.expectedRevision,x.expectedIdentity,x.blog,session.owner).run();
  return res.meta.changes?json({deleted:true}):error('Revision conflict. Reload before deleting.',409);
 }
 return error('Not found',404);
 }catch(e){
  if(e instanceof HttpError)return error(e.message,e.status);
  if(String(e.message).includes('Pilot post quota'))return error('Pilot post quota reached (25)',409);
  console.error('Panda operation failed', {code:'CONTROL_PLANE_FAILURE'});return error('Service temporarily unavailable. Retry later.',503);
 }
}};
