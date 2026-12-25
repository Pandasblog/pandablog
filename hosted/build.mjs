import {cp,mkdir,readFile,writeFile,readdir,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
export async function buildStudio(root=resolve('var/hosted-studio')){
 await mkdir(root,{recursive:true});
 const allowed=new Set(['index.html','studio.css','studio.mjs','drafts.mjs','portable.mjs','login.html','login.mjs','_headers']);
 for(const entry of await readdir(root,{withFileTypes:true})){
  if(!entry.isFile())throw Error('Unexpected hosted build output type');
  if(/^markdown-it\.(?:umd\.min|[a-f0-9]{16})\.js$/.test(entry.name))await unlink(root+'/'+entry.name);
  else if(!allowed.has(entry.name))throw Error('Unexpected hosted build asset: '+entry.name);
 }
 for(const name of ['studio.css','studio.mjs','drafts.mjs','portable.mjs'])await cp('studio/'+name,root+'/'+name);
 for(const name of ['login.html','login.mjs'])await cp('hosted/'+name,root+'/'+name);
 const vendor=await readFile('node_modules/markdown-it/dist/browser/markdown-it.umd.min.js');
 const vendorName='markdown-it.'+createHash('sha256').update(vendor).digest('hex').slice(0,16)+'.js';
 await writeFile(root+'/'+vendorName,vendor);
 const source=await readFile('studio/index.html','utf8');
 if(source.split('<!-- HOSTED_HEAD -->').length!==2||source.split('data-mode="local"').length!==2)throw Error('Hosted Studio template markers missing or duplicated');
 const html=source.replace('<!-- HOSTED_HEAD -->','<script defer src="/'+vendorName+'"></script>').replace('data-mode="local"','data-mode="hosted"');
 await writeFile(root+'/index.html',html);
 await writeFile(root+'/_headers',`/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src blob: data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: same-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/${vendorName}
  Cache-Control: public, max-age=31536000, immutable
`);
 await writeFile(root+'/studio.css',(await readFile(root+'/studio.css','utf8'))+'\n.panda-login{max-width:32rem;margin:4rem auto;padding:1.5rem}.panda-login label{display:block}.panda-login form{display:grid;gap:1rem}.panda-login button{justify-self:start}\n');
 return root;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await buildStudio();
