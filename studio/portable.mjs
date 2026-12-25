// Deliberately narrow, dependency-free interchange format; not a general YAML parser.
const max=100*1024;
const utf8=new TextEncoder();
function scalar(raw){
 if(raw.startsWith('"')){const value=JSON.parse(raw);if(typeof value!=='string')throw Error('Invalid text metadata');return value;}
 if(raw.startsWith("'")){if(!/^'(?:[^']|'')*'$/.test(raw))throw Error('Invalid quoted text metadata');return raw.slice(1,-1).replace(/''/g,"'");}
 return raw;
}

export function parseMarkdown(text,filename='untitled.md'){
  if(typeof text!=='string'||utf8.encode(text).length>max+4096)throw Error('Markdown file exceeds limit');
  text=text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
  const meta={};let body=text;
  if(text.startsWith('---\n')){
    const end=text.indexOf('\n---\n',4);
    if(end<0||end>4096)throw Error('Invalid or oversized front matter');
    const lines=text.slice(4,end).split('\n');
    for(let i=0;i<lines.length;i++){const line=lines[i];
      if(!line.trim())continue;
      const m=/^([a-z]+):\s*(.*)$/.exec(line);
      if(!m||!['title','slug','draft','tags','kind','pinned','date'].includes(m[1])||Object.hasOwn(meta,m[1]))throw Error('Unsupported or duplicate metadata field');
      const [,key,raw]=m;
      if(key==='tags'){
        let value;
        if(!raw){value=[];while(i+1<lines.length&&/^\s+-\s+/.test(lines[i+1]))value.push(scalar(lines[++i].replace(/^\s+-\s+/,'')));}
        else try{value=JSON.parse(raw);}catch{if(!/^\[.*\]$/.test(raw))throw Error('Invalid tags');value=raw.slice(1,-1).split(',').map(s=>s.trim()).filter(Boolean).map(scalar);}
        if(!Array.isArray(value)||value.some(x=>typeof x!=='string'))throw Error('Invalid tags');meta[key]=value;
      }else if(['draft','pinned'].includes(key)){
        if(!['true','false'].includes(raw))throw Error('Invalid boolean metadata');meta[key]=raw==='true';
      }else{meta[key]=scalar(raw);if(typeof meta[key]!=='string')throw Error('Invalid text metadata');}
    }
    body=text.slice(end+5).replace(/^\n/,'');
  }
  if(utf8.encode(body).length>max)throw Error('Markdown body exceeds limit');
  const stem=filename.replace(/\.(?:md|markdown)$/i,'');
  const suggested=stem.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,64).replace(/-$/,'');
  let hash=2166136261;for(const b of utf8.encode(stem))hash=Math.imul(hash^b,16777619);const slug=meta.slug??(suggested||'post-'+(hash>>>0).toString(36));
  const title=meta.title??body.match(/^# (.+)$/m)?.[1]??stem;
  return {title,slug,body,tags:meta.tags??[],kind:meta.kind??'post',pinned:meta.pinned??false,state:'draft',expectedRevision:0};
}
export function markdownFile(post){
  return '---\n'+['title: '+JSON.stringify(post.title),'slug: '+JSON.stringify(post.slug),'draft: '+(post.state!=='published'),'tags: '+JSON.stringify(post.tags??[]),'kind: '+(post.kind??'post'),'pinned: '+!!post.pinned].join('\n')+'\n---\n\n'+post.body;
}
