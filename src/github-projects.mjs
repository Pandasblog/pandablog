import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {markdownFile} from '../studio/portable.mjs';
const safeText=v=>String(v??'').replace(/[\r\n\x00-\x1f]/g,' ').replace(/[\\\x60*_[\]<>!#|~]/g,'\\$&').slice(0,500);
const validName=v=>typeof v==='string'&&/^[A-Za-z0-9_.-]{1,100}$/.test(v)&&v!=='.'&&v!=='..';
export async function githubProjects(owner,names,fetcher=fetch,options={}){
 if(!validName(owner)||!Array.isArray(names)||!names.length||names.length>20||names.some(n=>!validName(n)))throw Error('Supply a GitHub owner and 1–20 repository names');
 const sections=[];
 const deadline=AbortSignal.timeout(25000);
 for(const name of [...new Set(names)]){
  const url='https://api.github.com/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(name);
  const res=await fetcher(url,{headers:{Accept:'application/vnd.github+json','User-Agent':'PandaBlog',...(options.token?{Authorization:'Bearer '+options.token}:{})},redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(10000)])});
  if(!res.ok)throw Error('GitHub returned HTTP '+res.status+' for '+name);
  const reader=res.body?.getReader();if(!reader)throw Error('Missing repository metadata');
  const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256*1024){await reader.cancel();throw Error('Repository metadata exceeds limit');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
  const raw=Buffer.concat(chunks).toString('utf8');
  const p=JSON.parse(raw);if((p.private!==false&&!(p.private===true&&options.token))||p.full_name?.toLowerCase()!==(owner+'/'+name).toLowerCase())throw Error('Unexpected or non-public repository');
  if(p.private===true){
   const fields=options.fields??[];
   sections.push('## '+(fields.includes('name')?safeText(p.name):'Private project')+'\n\n'+(fields.includes('description')?safeText(p.description):'')+'\n\n'+(fields.includes('language')&&p.language?'Language: '+safeText(p.language):''));
   continue;
  }
  const links=['[Repository](https://github.com/'+encodeURIComponent(owner)+'/'+encodeURIComponent(name)+')'];
  try{const u=new URL(p.homepage);if(u.protocol==='https:'&&!u.username&&!u.password)links.push('[Demo](<'+u.href.replace(/[<>]/g,encodeURIComponent)+'>)');}catch{}
  sections.push('## '+safeText(p.name)+'\n\n'+safeText(p.description)+'\n\n'+[p.language&&'Language: '+safeText(p.language),Number.isSafeInteger(p.stargazers_count)&&'Stars: '+p.stargazers_count,p.license?.spdx_id&&'License: '+safeText(p.license.spdx_id)].filter(Boolean).join(' · ')+'\n\n'+links.join(' · '));
 }
 return markdownFile({title:'Projects',slug:'projects',kind:'page',state:'draft',body:sections.join('\n\n')});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [owner,...names]=process.argv.slice(2);
 try{await writeFile('projects.md',await githubProjects(owner,names),{flag:'wx',mode:0o600});console.log('Created private projects.md draft; import and review in Panda Studio.');}catch(e){console.error(e.message);process.exitCode=1;}
}
