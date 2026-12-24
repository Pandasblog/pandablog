import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
const mermaidCli=process.env.PANDA_MERMAID_CLI;
const optional=async name=>{try{return await import(name);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return null;throw e;}};
const shiki=await optional('shiki'),katexModule=await optional('katex');
const katex=katexModule?.default;
const dollarMath=katex?await optional('markdown-it-dollarmath'):null;
const langs=['javascript','typescript','python','bash','json','html','css','sql','rust','go','java','cpp','c','yaml','markdown','latex'];
const highlighter=shiki?await shiki.createHighlighter({themes:['github-light'],langs}):null;
const aliases={js:'javascript',ts:'typescript',py:'python',sh:'bash',yml:'yaml',md:'markdown',tex:'latex'};
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const technicalVersion=JSON.stringify([highlighter?'shiki-on':'shiki-off',katex?.version??'katex-off',Boolean(dollarMath),mermaidCli??'mermaid-off']);
export function code(source,language){
 const lang=aliases[language]??language;
 if(!highlighter||!langs.includes(lang)||source.length>40000)return null;
 // Token colors become CSS classes, avoiding inline styles under strict CSP.
 const result=highlighter.codeToTokens(source,{lang,theme:'github-light'});
 return '<pre class="panda-code"><code>'+result.tokens.map(line=>line.map(t=>'<span class="syntax-'+(t.color??'#24292e').replace(/^#/,'').toLowerCase()+'">'+escape(t.content)+'</span>').join('')).join('\n')+'</code></pre>';
}
export function math(source,display=false){
 if(!katex||source.length>4000)return null;
 try{return katex.renderToString(source,{displayMode:display,output:'mathml',trust:false,strict:'error',throwOnError:true,maxExpand:200,maxSize:10});}catch{return null;}
}
// Explicit local-only opt-in. Never enable this process adapter for untrusted hosted tenants.
export function diagram(source){
 if(!mermaidCli||source.length>12000||/%%\{|^\s*(?:click|style|classDef|linkStyle)\b/im.test(source))return null;
 const dir=mkdtempSync(join(tmpdir(),'panda-diagram-'));
 try{
 const input=join(dir,'diagram.mmd'),output=join(dir,'diagram.svg'),config=join(dir,'config.json');
 writeFileSync(input,source);writeFileSync(config,JSON.stringify({securityLevel:'strict',flowchart:{htmlLabels:false},maxTextSize:12000,maxEdges:100}));
 const result=spawnSync(mermaidCli,['-i',input,'-o',output,'-c',config],{timeout:15000,maxBuffer:256*1024,stdio:'pipe',shell:false});
 if(result.status!==0)return null;
 const svg=readFileSync(output);if(svg.length>512*1024)return null;
 return '<img class="panda-diagram" alt="Mermaid diagram" src="data:image/svg+xml;base64,'+svg.toString('base64')+'">';
 }catch{return null;}finally{rmSync(dir,{recursive:true,force:true});}
}
export function installTechnical(md){
 const fence=md.renderer.rules.fence;
 md.renderer.rules.fence=(tokens,i,options,env,self)=>{
 const t=tokens[i],lang=t.info.trim().split(/\s+/)[0].toLowerCase();
 if(lang==='mermaid')return diagram(t.content)??fence(tokens,i,options,env,self);
 if(lang==='math'||lang==='latex-math')return math(t.content,true)??fence(tokens,i,options,env,self);
 return code(t.content,lang)??fence(tokens,i,options,env,self);
 };
 // Delegate delimiter parsing to the maintained Markdown-it integration.
 if(dollarMath)md.use(dollarMath.default,{
  allow_space:false,allow_digits:false,allow_labels:false,allow_inline_double:false,
  renderer:(source,{displayMode})=>math(source,displayMode)??escape((displayMode?'$$':'$')+source+(displayMode?'$$':'$'))
 });
}
export const technicalCss='.panda-diagram{display:block;max-width:100%;height:auto;margin:1rem auto}.panda-code{background:#f6f8fa;color:#24292e}.panda-code span{font-style:normal}math[display="block"]{display:block;overflow-x:auto;padding:.5rem 0}'+['24292e','d73a49','6f42c1','005cc5','032f62','6a737d','22863a','e36209','b31d28','735c0f','24292f','cf222e','8250df','0550ae','0a3069','6e7781','116329','953800'].map(c=>'.syntax-'+c+'{color:#'+c+'}').join('');
