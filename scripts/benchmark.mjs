import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {gzipSync} from 'node:zlib';
import {openStore,createBlog,savePost} from '../src/store.mjs';
import {publish} from '../src/publish.mjs';
import {preview} from '../src/serve.mjs';
const dir=mkdtempSync(join(tmpdir(),'panda-bench-'));
let server,db;
try{
 db=openStore(join(dir,'private','db.sqlite'));const blogCount=100,postsPerBlog=20;
 for(let b=0;b<blogCount;b++){
  createBlog(db,{slug:'blog-'+b,title:'Example '+b});
  for(let p=0;p<postsPerBlog;p++)savePost(db,'blog-'+b,{slug:'post-'+p,title:'A small article '+p,body:'A paragraph of **writing**.\n\n'+('Text for a sample article. '.repeat(80)),state:'published',expectedRevision:0});
 }
 const t=performance.now();const result=publish(db,join(dir,'public'),'https://read.example.org','https://panda.example.org');const publishMs=performance.now()-t;
 db.close();db=null;rmSync(join(dir,'private'),{recursive:true,force:true});
 server=preview(join(dir,'public'));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 let ok=0;const timings=[];for(let i=0;i<200;i++){const start=performance.now();const r=await fetch(url+'/blog/blog-'+(i%100)+'/post-'+(i%20)+'/');await r.arrayBuffer();if(r.status===200)ok++;timings.push(performance.now()-start);}
 timings.sort((a,b)=>a-b);
 const html=readFileSync(join(dir,'public/current/blog/blog-0/post-0/index.html')),css=readFileSync(join(dir,'public/current/assets/panda.css'));
 console.log(JSON.stringify({blogs:blogCount,posts:blogCount*postsPerBlog,files:result.files,bytes:result.bytes,localPublishMs:Math.round(publishMs),staticReads:ok,privateDatabaseDeletedBeforeReads:true,localReadP95Ms:Number(timings[Math.floor(timings.length*.95)].toFixed(2)),exampleHtmlCssGzipBytes:gzipSync(html).length+gzipSync(css).length},null,2));
 if(ok!==200)process.exitCode=1;
}finally{db?.close();if(server)await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}
