// Deliberately narrow, dependency-free interchange format; not a general YAML parser.
const max=100*1024;
const utf8=new TextEncoder();
export function parseMarkdown(text,filename='untitled.md'){
  if(typeof text!=='string'||utf8.encode(text).length>max+4096)throw Error('Markdown file exceeds limit');
  text=text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
  const meta={};let body=text;
  if(text.startsWith('---\n')){
    const end=text.indexOf('\n---\n',4);
    if(end<0||end>4096)throw Error('Invalid or oversized front matter');
    for(const line of text.slice(4,end).split('\n')){
      if(!line.trim())continue;
      const m=/^([a-z]+):\s*(.*)$/.exec(line);
      if(!m||!['title','slug','draft','tags','kind','pinned','date'].includes(m[1])||Object.hasOwn(meta,m[1]))throw Error('Unsupported or duplicate metadata field');
      const [,key,raw]=m;
      if(key==='tags'){
        let value;try{value=JSON.parse(raw);}catch{if(!/^\[.*\]$/.test(raw))throw Error('Invalid tags');value=raw.slice(1,-1).split(',').map(s=>s.trim()).filter(Boolean);}
        if(!Array.isArray(value)||value.some(x=>typeof x!=='string'))throw Error('Invalid tags');meta[key]=value;
      }else if(['draft','pinned'].includes(key)){
        if(!['true','false'].includes(raw))throw Error('Invalid boolean metadata');meta[key]=raw==='true';
      }else{meta[key]=raw.startsWith('"')?JSON.parse(raw):raw;if(typeof meta[key]!=='string')throw Error('Invalid text metadata');}
    }
    body=text.slice(end+5).replace(/^\n/,'');
  }
  if(utf8.encode(body).length>max)throw Error('Markdown body exceeds limit');
  const stem=filename.replace(/\.(?:md|markdown)$/i,'');
  const slug=meta.slug??stem.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,64).replace(/-$/,'');
  const title=meta.title??body.match(/^# (.+)$/m)?.[1]??stem;
  return {title,slug,body,tags:meta.tags??[],kind:meta.kind??'post',pinned:meta.pinned??false,state:'draft',expectedRevision:0};
}
export function markdownFile(post){
  return '---\n'+['title: '+JSON.stringify(post.title),'slug: '+JSON.stringify(post.slug),'draft: '+(post.state!=='published'),'tags: '+JSON.stringify(post.tags??[]),'kind: '+(post.kind??'post'),'pinned: '+!!post.pinned].join('\n')+'\n---\n\n'+post.body;
}
