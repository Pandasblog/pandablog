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
 db=openStore(join(dir,'private','db.sqlite'));const blogCount=Number(process.env.PANDA_BENCH_BLOGS??100),postsPerBlog=Number(process.env.PANDA_BENCH_POSTS??20);
 if(!Number.isInteger(blogCount)||blogCount<2||blogCount>200||!Number.isInteger(postsPerBlog)||postsPerBlog<1||postsPerBlog>50)throw Error('Benchmark exceeds pilot bounds');
 for(let b=0;b<blogCount;b++){
  createBlog(db,{slug:'blog-'+b,title:'Example '+b});
  for(let p=0;p<postsPerBlog;p++)savePost(db,'blog-'+b,{slug:'post-'+p,title:'A small article '+p,body:'A paragraph of **writing**.\n\n'+('Text for a sample article. '.repeat(80)),state:'published',expectedRevision:0});
 }
 const t=performance.now();const result=publish(db,join(dir,'public'),'https://read.example.org','https://panda.example.org');const publishMs=performance.now()-t;
 const warmStart=performance.now();const unchanged=publish(db,join(dir,'public'),'https://read.example.org','https://panda.example.org');const noOpMs=performance.now()-warmStart;
 savePost(db,'blog-0',{slug:'post-0',title:'Updated article',body:'Changed **one** post.',state:'published',expectedRevision:1});
 const editStart=performance.now();const incremental=publish(db,join(dir,'public'),'https://read.example.org','https://panda.example.org');const incrementalMs=performance.now()-editStart;
 const before=new Map(result.manifest.map(e=>[e.path,e.sha256]));
 const changedPaths=incremental.manifest.filter(e=>before.get(e.path)!==e.sha256).map(e=>e.path);
 // Article, at most two neighbours, home, RSS, Atom and the search page.
 if(!unchanged.noOp||unchanged.writtenFiles!==0||incremental.renderedBlogs!==1||incremental.renderedPosts!==postsPerBlog||incremental.writtenFiles>7||changedPaths.some(p=>!p.startsWith('blog/blog-0/')))throw Error('Incremental performance regression: '+JSON.stringify(changedPaths));
 db.close();db=null;rmSync(join(dir,'private'),{recursive:true,force:true});
 server=preview(join(dir,'public'));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 let ok=0;const timings=[];for(let i=0;i<200;i++){const start=performance.now();const r=await fetch(url+'/blog/blog-'+(i%blogCount)+'/post-'+(i%postsPerBlog)+'/');await r.arrayBuffer();if(r.status===200)ok++;timings.push(performance.now()-start);}
 timings.sort((a,b)=>a-b);
 const html=readFileSync(join(dir,'public/current/blog/blog-1/post-0/index.html')),css=readFileSync(join(dir,'public/current/assets/panda.css'));
 console.log(JSON.stringify({blogs:blogCount,posts:blogCount*postsPerBlog,files:result.files,bytes:result.bytes,localPublishMs:Math.round(publishMs),noOpMs:Math.round(noOpMs),incrementalMs:Math.round(incrementalMs),incrementalRenderedBlogs:incremental.renderedBlogs,incrementalRenderedPosts:incremental.renderedPosts,incrementalWrittenFiles:incremental.writtenFiles,incrementalReusedFiles:incremental.reusedFiles,staticReads:ok,privateDatabaseDeletedBeforeReads:true,localReadP95Ms:Number(timings[Math.floor(timings.length*.95)].toFixed(2)),exampleHtmlCssGzipBytes:gzipSync(html).length+gzipSync(css).length},null,2));
 if(ok!==200)process.exitCode=1;
}finally{db?.close();if(server)await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}
