import {pathToFileURL} from 'node:url';
import { createServer } from 'node:http';
import { readFileSync, realpathSync, existsSync } from 'node:fs';
import { resolve, dirname, join, sep } from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { openStore, createBlog, savePost, updateAppearance } from './store.mjs';
import { githubProjects } from './github-projects.mjs';
import { publish } from './publish.mjs';
import { markdown, slug, origin } from './render.mjs';
const assets = new Map([['/', ['../studio/index.html', 'text/html; charset=utf-8']], ['/studio.css', ['../studio/studio.css', 'text/css; charset=utf-8']], ['/studio.mjs', ['../studio/studio.mjs', 'text/javascript; charset=utf-8']], ['/drafts.mjs', ['../studio/drafts.mjs','text/javascript; charset=utf-8']], ['/portable.mjs',['../studio/portable.mjs','text/javascript; charset=utf-8']]]);
const headers = {'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin'};
const maxRequest=128*1024;
function physical(path){path=resolve(path);return existsSync(path)?realpathSync(path):join(physical(dirname(path)),path.split(sep).at(-1));}
function separate(a,b){return a!==b&&!a.startsWith(b+sep)&&!b.startsWith(a+sep);}
async function readJSON(req){let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>maxRequest)throw Error('Request too large');chunks.push(chunk);}const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid request');return input;}
export function studio(db,root,base,brand){
  origin(base);origin(brand);const token=randomBytes(32).toString('hex');
  const server=createServer(async(req,res)=>{
    function response(status,data,type='application/json; charset=utf-8'){const body=type.startsWith('application/json')?JSON.stringify(data):data;res.writeHead(status,{...headers,'Content-Type':type,'Content-Length':Buffer.byteLength(body)});res.end(req.method==='HEAD'?undefined:body);}
    const expected='127.0.0.1:'+server.address().port;
    if(req.headers.host!==expected||req.headers['sec-fetch-site']==='cross-site'){response(403,{error:'Local access only'});return;}
    const path=req.url.split('?')[0];
    try{
      if(assets.has(path)&&['GET','HEAD'].includes(req.method)){const [file,type]=assets.get(path);response(200,readFileSync(new URL(file,import.meta.url)),type);return;}
      if(req.method==='GET'&&path==='/api/session'){response(200,{token});return;}
      const supplied=req.headers['x-panda-token'];
      if(typeof supplied!=='string'||supplied.length!==token.length||!timingSafeEqual(Buffer.from(supplied),Buffer.from(token))){response(403,{error:'Invalid session'});return;}
      if(req.method==='GET'&&path==='/api/blogs'){response(200,db.prepare('SELECT * FROM blogs ORDER BY title,slug').all());return;}
      if(req.method==='GET'&&/^\/api\/posts\/[a-z0-9-]+$/.test(path)){const blog=slug(path.split('/').at(-1));response(200,db.prepare('SELECT slug,title,body,state,revision,published_at,tags,kind,pinned FROM posts WHERE blog=? ORDER BY published_at DESC,slug').all(blog).map(p=>({...p,tags:JSON.parse(p.tags),pinned:!!p.pinned})));return;}
      if(req.method!=='POST'||req.headers.origin!=='http://'+expected||!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']??'')){response(403,{error:'Invalid request origin or method'});return;}
      const input=await readJSON(req);
      if(path==='/api/github-projects'){if(input.private===true&&!process.env.PANDA_GITHUB_INSTALLATION_TOKEN){response(400,{error:'Private import requires a configured GitHub App installation token.'});return;}try{response(200,{markdown:await githubProjects(input.owner,input.names,fetch,{token:input.private===true?process.env.PANDA_GITHUB_INSTALLATION_TOKEN:undefined,fields:Array.isArray(input.fields)?input.fields:[]})});}catch(e){response(400,{error:'GitHub import failed. Check public repository names or try again later.'});}return;}
      if(path==='/api/appearance'){response(200,updateAppearance(db,input));return;}
      if(path==='/api/blog'){response(200,{slug:createBlog(db,input)});return;}
      if(path==='/api/save'){response(200,{revision:savePost(db,input.blog,input.post)});return;}
      if(path==='/api/preview'){if(typeof input.body!=='string'||Buffer.byteLength(input.body)>100*1024)throw Error('Invalid preview body');response(200,{html:markdown(input.body)});return;}
      if(path==='/api/publish'){const {manifest,...summary}=publish(db,root,base,brand);response(200,summary);return;}
      response(404,{error:'Unknown route'});
    }catch(e){response(400,{error: e.message==='Revision conflict'?'Revision conflict. Reload the post before saving.': (e.message.match(/^(Invalid|Use a bare|Pilot|Blog does not|Request too large|Static capacity|Asset exceeds)/)?e.message:'Operation failed. Check local data and configuration.')});}
  });server.requestTimeout=10000;server.headersTimeout=5000;return server;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  process.umask(0o077);const data=physical(process.env.PANDA_DATA??'var/private'),root=physical(process.env.PANDA_PUBLIC??'var/public');
  if(!separate(data,root))throw Error('Private and public directories must be separate');
  const base=process.env.PANDA_ORIGIN,brand=process.env.PANDA_BRAND_ORIGIN;if(!base||!brand)throw Error('Set PANDA_ORIGIN and PANDA_BRAND_ORIGIN');
  const db=openStore(join(data,'panda.sqlite'));const server=studio(db,root,base,brand);server.listen(Number(process.env.PANDA_STUDIO_PORT??8090),'127.0.0.1',()=>console.log('Private author studio: http://127.0.0.1:'+server.address().port));server.on('close',()=>db.close());
}
