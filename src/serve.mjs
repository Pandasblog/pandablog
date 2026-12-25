import {pathToFileURL} from 'node:url';
// Local preview only. Production can use the static-only CDN or nginx.
import {createServer} from 'node:http';
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,join,extname,sep} from 'node:path';
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.xml':'application/xml; charset=utf-8','.js':'text/javascript; charset=utf-8'};
export function preview(publicRoot){
  return createServer(async(req,res)=>{
    const headers={'Content-Security-Policy':"default-src 'none'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store'};
    const send=(status,body,type)=>{res.writeHead(status,{...headers,'Content-Type':type,'Content-Length':Buffer.byteLength(body)});res.end(req.method==='HEAD'?undefined:body);};
    if(!['GET','HEAD'].includes(req.method)){send(405,'Method not allowed','text/plain');return;}
    let active;
    try{
      active=await realpath(join(publicRoot,'current'));
      const expected=await realpath(publicRoot);
      if(!active.startsWith(expected+sep+'release-'))throw Error('Invalid release');
      const path=req.url.split('?')[0];
      if(!/^\/[a-z0-9./-]*$/.test(path)||path.split('/').some(s=>s==='.'||s==='..'))throw Error('Invalid path');
      let filename=resolve(active,'.'+path);
      if(filename!==active&&!filename.startsWith(active+sep))throw Error('Invalid path');
      const info=await stat(filename);
      if(info.isDirectory()){
        if(!path.endsWith('/')){res.writeHead(308,{...headers,Location:path+'/'});res.end();return;}
        filename=join(filename,'index.html');
      }
      const type=types[extname(filename)];
      if(!type)throw Error('Unsupported asset');
      const real=await realpath(filename);
      if(!real.startsWith(active+sep))throw Error('Invalid asset');
      send(200,await readFile(real),type);
    }catch{
      let body='Not found';
      try{if(active)body=await readFile(join(active,'404.html'));}catch{}
      send(404,body,'text/html; charset=utf-8');
    }
  });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const port=Number(process.env.PORT??8080);
  preview(resolve(process.env.PANDA_PUBLIC??'var/public')).listen(port,'127.0.0.1',()=>console.log('Local static preview: http://127.0.0.1:'+port));
}
