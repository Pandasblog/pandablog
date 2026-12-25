import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
export async function buildStudio(root=resolve('var/hosted-studio')){
 await mkdir(root,{recursive:true});
 for(const name of ['studio.css','studio.mjs','drafts.mjs','portable.mjs'])await cp('studio/'+name,root+'/'+name);
 for(const name of ['login.html','login.mjs'])await cp('hosted/'+name,root+'/'+name);
 await cp('node_modules/markdown-it/dist/browser/markdown-it.umd.min.js',root+'/markdown-it.umd.min.js');
 const html=(await readFile('studio/index.html','utf8')).replace('<script type="module" src="/studio.mjs">','<script defer src="/markdown-it.umd.min.js"></script><script type="module" src="/studio.mjs">').replace('<body>','<body data-hosted="true">').replace('</header>','<form action="/auth/logout" method="post"><button type="submit">Sign out</button></form></header>').replace('Publish locally','Queue publication').replace('Save and rebuild locally','Save appearance').replace('Rebuild static site','Publication status').replace('Private local studio. Publishing generates static files on this machine, not a Cloudflare deployment. Preview colours are local preferences.','Hosted pilot. Saving drafts is private. Publish queues a verified static snapshot; it is not live until the next successful publication.').replace('<input type="checkbox" id="site-branding" checked>','<input type="checkbox" id="site-branding" checked disabled>').replace('<details><summary>Import GitHub projects</summary>','<details hidden><summary>Import GitHub projects</summary>').replace('<details><summary>Advanced custom CSS</summary>','<details hidden><summary>Advanced custom CSS</summary>');
 await writeFile(root+'/index.html',html);
 await writeFile(root+'/studio.css',(await readFile(root+'/studio.css','utf8'))+'\n.panda-login{max-width:32rem;margin:4rem auto;padding:1.5rem}.panda-login label{display:block}.panda-login form{display:grid;gap:1rem}.panda-login button{justify-self:start}\n');
 return root;
}
if(import.meta.url===new URL('file://'+resolve(process.argv[1])).href)await buildStudio();
