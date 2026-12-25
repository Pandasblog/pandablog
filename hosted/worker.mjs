// Hosted control plane. Public reading remains on the separate static Pages origin.
import MarkdownIt from 'markdown-it';
const md=new MarkdownIt({html:false,linkify:false,maxNesting:20});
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
const text=(v,limit)=>typeof v==='string'&&enc.encode(v).length<=limit&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
const tags=v=>Array.isArray(v)&&v.length<=8&&v.every(t=>typeof t==='string'&&t.trim().length<=40&&/^\p{L}[\p{L}\p{N}\p{M} _-]*$/u.test(t.trim()));
async function body(req){
 const reader=req.body?.getReader();if(!reader)throw Error('Missing body');
 const chunks=[];let len=0;try{for(;;){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>MAX_JSON){await reader.cancel();throw Error('Request too large')}chunks.push(value)}}finally{reader.releaseLock()}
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
const siteCols='slug,title,description,lang,footer,mascot,created_at,layout,design,custom_css,branding,generation,deployed_generation';
const owned=(db,owner,blog)=>query(db,'SELECT slug FROM blogs WHERE slug=? AND owner=?',blog,owner).first();
const publicPosts='SELECT r.blog,r.slug,r.revision,r.title,r.body,r.state,r.published_at,r.tags,r.kind,r.pinned FROM public_revisions p JOIN revisions r ON r.blog=p.blog AND r.slug=p.slug AND r.revision=p.revision';
function validateOrigin(env){const u=new URL(env.STUDIO_ORIGIN);if(u.origin!==env.STUDIO_ORIGIN||u.protocol!=='https:'||u.origin===env.PUBLIC_ORIGIN)throw Error('Unsafe origin configuration');return u.origin;}
export default {async fetch(req,env){
 try{
 const origin=validateOrigin(env),url=new URL(req.url),db=env.DB,p=url.pathname;
 if(url.origin!==origin)return error('Unknown host',421);
 if(req.method==='POST'&&!postOrigin(req,origin)&&!p.startsWith('/internal/'))return error('Invalid request origin',403);
 // The publisher receives only public fields, never draft rows, account IDs, or session data.
 if(p.startsWith('/internal/')){
  const key=env.PUBLISH_KEY;
  if(!validKey(key)||req.headers.get('Authorization')!=='Bearer '+key)return error('Not found',404);
  if(p==='/internal/manifest'&&req.method==='GET')return json({blogs:await rows(db,'SELECT slug,generation,deployed_generation FROM blogs ORDER BY slug')});
  if(p.startsWith('/internal/blog/')&&req.method==='GET'){
   const blog=p.slice(15);if(!slug(blog))return error('Not found',404);
   const [meta,posts]=await db.batch([query(db,'SELECT '+siteCols+' FROM blogs WHERE slug=?',blog),query(db,publicPosts+' WHERE r.blog=? ORDER BY r.slug',blog)]);
   return meta.results.length?json({blog:meta.results[0],posts:posts.results}):error('Not found',404);
  }
  if(p==='/internal/ack'&&req.method==='POST'){
   const x=JSON.parse(await body(req));if(!Array.isArray(x.blogs)||x.blogs.length>20||x.blogs.some(b=>!slug(b.slug)||!Number.isSafeInteger(b.generation)||b.generation<0))return error('Invalid manifest receipt');
   if(x.blogs.length)await db.batch(x.blogs.map(b=>query(db,'UPDATE blogs SET deployed_generation=max(deployed_generation,?) WHERE slug=? AND generation>=?',b.generation,b.slug,b.generation)));
   return json({ok:true});
  }
  return error('Not found',404);
 }
 if(p==='/auth/login'&&req.method==='POST'){
  if(!env.LOGIN_LIMIT||!(await env.LOGIN_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')??'unknown'})).success)return error('Too many sign-in attempts. Try later.',429);
  if(!req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return error('Invalid request');
  const value=new URLSearchParams(await body(req)).get('key');if(!validKey(value))return redirect('/login.html?invalid=1');
  const account=await query(db,'SELECT id FROM accounts WHERE credential_hash=? AND enabled=1',await digest(value)).first();
  if(!account)return redirect('/login.html?invalid=1');
  const secret=random(),hash=await digest(secret);
  await db.batch([query(db,'DELETE FROM sessions WHERE owner=? AND (expires<=? OR hash NOT IN (SELECT hash FROM sessions WHERE owner=? ORDER BY expires DESC LIMIT 3))',account.id,now(),account.id),query(db,'INSERT INTO sessions(hash,owner,expires) VALUES(?,?,?)',hash,account.id,now()+MAX_AGE)]);
  return redirect('/',{'Set-Cookie':cookie(secret)});
 }
 if(p==='/login.html'||p==='/studio.css'||p==='/login.mjs'){
  if(req.method!=='GET'&&req.method!=='HEAD')return error('Not found',404);
  return new Response((await env.ASSETS.fetch(req)).body,{headers:{...NO_STORE,'Content-Type':p.endsWith('.css')?'text/css':p.endsWith('.mjs')?'text/javascript':'text/html; charset=utf-8'}});
 }
 const session=await auth(req,db);
 if(!session)return p.startsWith('/api/')?error('Sign in to Panda Studio',401):redirect('/login.html');
 if(p.startsWith('/api/')&&(!env.STUDIO_LIMIT||!(await env.STUDIO_LIMIT.limit({key:session.owner})).success))return error('Please wait before making another request',429);
 if(p==='/auth/logout'&&req.method==='POST'){await query(db,'DELETE FROM sessions WHERE hash=?',session.hash).run();return redirect('/login.html',{'Set-Cookie':cookie('',0)})}
 if(!p.startsWith('/api/')){
  if(!['/','/studio.mjs','/drafts.mjs','/portable.mjs','/markdown-it.umd.min.js'].includes(p)||!['GET','HEAD'].includes(req.method))return error('Not found',404);
  const asset=await env.ASSETS.fetch(req);return new Response(asset.body,{status:asset.status,headers:{...NO_STORE,'Content-Type':p==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8'}});
 }
 if(p==='/api/session'&&req.method==='GET')return json({token:session.csrf,account:session.owner,hosted:true,publicOrigin:env.PUBLIC_ORIGIN});
 if(req.headers.get('x-panda-token')!==session.csrf)return error('Invalid session',403);
 if(p==='/api/blogs'&&req.method==='GET')return json(await rows(db,'SELECT '+siteCols+' FROM blogs WHERE owner=? ORDER BY slug',session.owner));
 if(p.startsWith('/api/posts/')&&req.method==='GET'){
  const blog=p.slice(11);if(!slug(blog)||!await owned(db,session.owner,blog))return error('Not found',404);
  return json((await rows(db,'SELECT slug,title,body,state,revision,published_at,tags,kind,pinned FROM posts WHERE blog=? ORDER BY slug',blog)).map(r=>({...r,tags:JSON.parse(r.tags),pinned:!!r.pinned})));
 }
 if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return error('Not found',404);
 const x=JSON.parse(await body(req));if(!x||typeof x!=='object'||Array.isArray(x))return error('Invalid request');
 if(p==='/api/blog'){
  if(!slug(x.slug)||!text(x.title,200)||!x.title.trim()||!text(x.description??'',1000)||typeof x.lang!=='string'||!/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(x.lang))return error('Invalid blog metadata');
  const res=await query(db,'INSERT OR IGNORE INTO blogs(slug,owner,title,description,lang,created_at) VALUES(?,?,?,?,?,?)',x.slug,session.owner,x.title,x.description??'',x.lang,new Date().toISOString()).run();
  return res.meta.changes?json({slug:x.slug}):error('Slug unavailable or your pilot blog already exists',409);
 }
 if(p==='/api/preview'){if(!text(x.body,MAX_BODY))return error('Draft too large');return json({html:md.render(x.body)})}
 if(p==='/api/github-projects')return error('Hosted GitHub import is disabled in the security pilot. Import Markdown instead.',409);
 if(p==='/api/publish')return json({queued:true,message:'Queued for the next verified public snapshot. Drafts never enter it.'});
 if(!slug(x.blog)||!await owned(db,session.owner,x.blog))return error('Not found',404);
 if(p==='/api/appearance'){
  if(!['auto','blog','personal','developer'].includes(x.layout)||!['classic','paper','minimal','terminal','editorial'].includes(x.design)||x.custom_css!==''||x.branding!==true)return error('Choose a hosted layout/preset; custom CSS is local-only in the pilot and Panda footer is required');
  await query(db,'UPDATE blogs SET layout=?,design=?,custom_css=?,generation=generation+1 WHERE slug=? AND owner=?',x.layout,x.design,x.custom_css??'',x.blog,session.owner).run();return json({slug:x.blog});
 }
 if(p==='/api/save'){
  const a=x.post;if(!a||!slug(a.slug)||!text(a.title,200)||!a.title.trim()||!text(a.body,MAX_BODY)||!Number.isSafeInteger(a.expectedRevision)||a.expectedRevision<0||a.expectedRevision>=2147483647||!['draft','published','withdrawn'].includes(a.state)||!tags(a.tags??[])||!['post','page'].includes(a.kind)||typeof a.pinned!=='boolean')return error('Invalid post or pilot limit (32 KiB per post)');
  const tag=JSON.stringify([...new Set((a.tags??[]).map(t=>t.normalize('NFC').trim().toLowerCase()))]),date=a.state==='published'?new Date().toISOString():null;
  let res;
  if(a.expectedRevision===0){
   res=await query(db,'INSERT OR IGNORE INTO posts(blog,slug,revision,title,body,state,published_at,tags,kind,pinned) SELECT ?,?,1,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM blogs WHERE slug=? AND owner=?)',x.blog,a.slug,a.title,a.body,a.state,date,tag,a.kind,+a.pinned,x.blog,session.owner).run();
  }else{
   res=await query(db,'UPDATE posts SET revision=revision+1,title=?,body=?,state=?,published_at=CASE WHEN ? IS NULL THEN NULL ELSE coalesce(published_at,?) END,tags=?,kind=?,pinned=? WHERE blog=? AND slug=? AND revision=? AND EXISTS(SELECT 1 FROM blogs WHERE slug=? AND owner=?)',a.title,a.body,a.state,date,date,tag,a.kind,+a.pinned,x.blog,a.slug,a.expectedRevision,x.blog,session.owner).run();
  }
  return res.meta.changes?json({revision:a.expectedRevision+1}):error('Revision conflict. Reload or export your draft.',409);
 }
 return error('Not found',404);
 }catch(e){
  if(String(e.message).includes('Pilot post quota'))return error('Pilot post quota reached (25)',409);
  return error('Operation failed. Check the input or retry later.',400);
 }
}};
