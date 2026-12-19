import {readFileSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname,basename,join} from 'node:path';
import {openStore,createBlog,savePost} from './store.mjs';
import {publish,exportStatic,exportSource} from './publish.mjs';
const [command,...args]=process.argv.slice(2);
const config=()=>{if(!process.env.PANDA_ORIGIN||!process.env.PANDA_BRAND_ORIGIN)throw Error('Set PANDA_ORIGIN and PANDA_BRAND_ORIGIN');return [process.env.PANDA_ORIGIN,process.env.PANDA_BRAND_ORIGIN];};
function physical(path){path=resolve(path);if(existsSync(path))return realpathSync(path);const parent=dirname(path);return parent===path?path:join(physical(parent),basename(path));}
const overlaps=(a,b)=>a===b||a.startsWith(b+'/')||b.startsWith(a+'/');
const parse=path=>JSON.parse(readFileSync(path,'utf8'));
process.umask(0o077);
let db;
try{
  if(!['blog','save','publish','export-static','export-source','status'].includes(command))throw Error('Commands: blog JSON | save BLOG JSON | publish | export-static BLOG DIR | export-source BLOG DIR | status');
  const root=physical(process.env.PANDA_DATA??'var/private');
  // The public directory is separate and contains only generated assets.
  const publicRoot=physical(process.env.PANDA_PUBLIC??'var/public');
  if(overlaps(root,publicRoot))throw Error('Private and public directories must be separate');
  db=openStore(resolve(root,'panda.sqlite'));
  let result;
  switch(command){
    case 'blog':result=createBlog(db,parse(args[0]));break;
    case 'save':result={revision:savePost(db,args[0],parse(args[1]))};break;
    case 'publish':{const {manifest,...summary}=publish(db,publicRoot,...config());result=summary;break;}
    case 'export-static':result={files:exportStatic(db,args[1],args[0],...config()).length};break;
    case 'export-source':if(overlaps(physical(args[1]),publicRoot))throw Error('Private backup cannot overlap public root');exportSource(db,args[0],args[1]);result={privateBackup:true};break;
    case 'status':result=db.prepare('SELECT status,count(*) AS count FROM outbox GROUP BY status').all();break;
  }
  console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}finally{db?.close();}
