import MarkdownIt from 'markdown-it';
import {tagList} from './content-policy.mjs';
export {tagList} from './content-policy.mjs';
import {installTechnical,technicalCss} from './technical.mjs';
const md = new MarkdownIt({html:false,linkify:false,typographer:false,maxNesting:20});
installTechnical(md);
export const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const phrases=['A little Panda Blog','Published on Panda','Written with love, hosted by Panda','A corner of the Panda web'];
export const mascots=['ʕ◕ω◕ʔ','●ᴥ●'];
export const slug = value => {
  if(typeof value!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(value)||['index','404','feed','atom','rss','sitemap','assets','admin','api','tags','robots'].includes(value)) throw Error('Invalid or reserved slug');
  return value;
};
const tagAnchor=tag=>'tag-'+Array.from(tag,c=>c.codePointAt(0).toString(16)).join('-');
export function origin(value){
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Use a bare HTTPS origin');
  return u.origin;
}
function articleContent(source){
  const env={},tokens=md.parse(source,env),headings=[];
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i];if(t.type!=='heading_open')continue;
    const text=(tokens[i+1]?.children??[]).map(c=>c.type==='text'||c.type==='code_inline'?c.content:c.type==='image'?c.content:'').join('').trim();
    if(!text)continue;
    const key=text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,70)||'heading';
    // Number every heading to avoid collisions between duplicate and numbered titles.
    const id='section-'+(headings.length+1)+'-'+key;
    t.attrSet('id',id);headings.push({id,text,level:Number(t.tag.slice(1))});
  }
  for(let i=0;i<tokens.length;i++){
    if(tokens[i].type!=='inline')continue;
    const children=tokens[i].children??[];
    if(tokens[i-2]?.type==='list_item_open'&&children[0]?.type==='text'){
      const match=/^\[([ xX])\]\s+/.exec(children[0].content);
      if(match){children[0].content=(match[1]===' '?'☐ ':'☑ ')+children[0].content.slice(match[0].length);}
    }
  }
  const html=md.renderer.render(tokens,md.options,env);
  // Count natural-language tokens and individual CJK characters without external libraries.
  const plain=tokens.filter(t=>t.type==='inline'||t.type==='fence'||t.type==='code_block').map(t=>t.content).join(' ');
  const cjk=plain.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length??0;
  const words=plain.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu,' ').match(/[\p{L}\p{N}]+/gu)?.length??0;
  const searchable=tokens.flatMap(t=>t.type==='inline'?(t.children??[]).filter(c=>['text','code_inline','image'].includes(c.type)).map(c=>c.content):['fence','code_block'].includes(t.type)?[t.content]:[]).join(' ');
  return {html,headings,searchable,minutes:Math.max(1,Math.ceil(words/220+cjk/500))};
}
export function markdown(source){return articleContent(source).html;}
export function articleNavigation(headings){
  const outline=headings.filter(h=>h.level===2||h.level===3).slice(0,40);
  return outline.length<2?'':'<nav class="contents" aria-label="Table of contents"><details><summary>On this page</summary><ul>'+outline.map(h=>'<li'+(h.level===3?' class="subheading"':'')+'><a href="#'+esc(h.id)+'">'+esc(h.text)+'</a></li>').join('')+'</ul></details></nav>';
}
md.renderer.rules.image=(tokens,i)=>esc(tokens[i].content);
const searchScript=`(()=>{const input=document.getElementById('search-query'),list=document.getElementById('search-results'),count=document.getElementById('search-count');if(!input||!list||!count)return;const norm=v=>v.normalize('NFKC').toLocaleLowerCase();const items=[...list.children].map(el=>[el,norm(el.dataset.search||'')]);const filter=()=>{const terms=norm(input.value).trim().split(/\\s+/u).filter(Boolean);let n=0;for(const [el,text] of items){el.hidden=!terms.every(t=>text.includes(t));if(!el.hidden)n++;}count.textContent=n+' result'+(n===1?'':'s');};input.addEventListener('input',filter);filter();})();`;
const css=`html{color-scheme:light dark}body{font:1.05rem/1.7 system-ui,sans-serif;max-width:42rem;margin:0 auto;padding:2rem 1.25rem;overflow-wrap:anywhere}a{color:#276e61;text-underline-offset:.2em}a:focus-visible{outline:2px solid currentColor;outline-offset:3px}header{margin-bottom:2rem}header a{font-weight:650}h1,h2,h3{line-height:1.25}footer{margin-top:3rem;border-top:1px solid #8885;padding-top:1rem;font-size:.85rem}pre{overflow:auto;padding:1rem;background:#8882}code{font-family:ui-monospace,monospace}blockquote{border-inline-start:3px solid #888;padding-inline-start:1rem;margin-inline:0}time{font-size:.9rem;color:inherit}img{max-width:100%;height:auto}@media(prefers-color-scheme:dark){a{color:#92d7c9}}td,th{border:1px solid #8888;padding:.35rem}table{border-collapse:collapse;max-width:100%}.contents{border:1px solid #8885;padding:.6rem 1rem;border-radius:.4rem}.contents summary{cursor:pointer}.contents ul{padding-inline-start:1.3rem}.contents .subheading{margin-inline-start:1rem}.site-nav{display:flex;flex-wrap:wrap;gap:.4rem 1rem;margin-top:.6rem}.site-nav a{font-weight:400}.post-neighbours{display:flex;flex-direction:column;gap:.5rem;margin-top:2rem;border-top:1px solid #8885;padding-top:1rem}`;
export function renderBlog(blog,posts,baseOrigin,brandOrigin){
  const root='/blog/'+slug(blog.slug)+'/';
  const home=origin(baseOrigin)+root, brand=origin(brandOrigin);
  const direction=/^(ar|fa|he|ur|ps|yi|sd|ug|dv)(-|$)/i.test(blog.lang)?'rtl':'ltr';
  const files=new Map();
  const publicPosts=posts.filter(p=>p.state==='published').sort((a,b)=>b.published_at.localeCompare(a.published_at)||a.slug.localeCompare(b.slug));
  const timeline=publicPosts.filter(p=>p.kind!=='page');
  const tags=new Map();
  for(const p of publicPosts)for(const tag of tagList(JSON.parse(p.tags??'[]'))){
    if(!tags.has(tag))tags.set(tag,[]);tags.get(tag).push(p);
  }
  const rendered=new Map(publicPosts.map(p=>[p.slug,articleContent(p.body)]));
  // Published standalone pages are opt-in navigation; drafts never appear here.
  const sections=publicPosts.filter(p=>p.kind==='page').sort((a,b)=>a.title.localeCompare(b.title)||a.slug.localeCompare(b.slug));
  const layout=blog.layout??'auto',design=blog.design??'classic';
  const personalHome=layout==='blog'?undefined:sections.find(p=>p.slug==='home');
  const custom=blog.custom_css??'';if(custom)files.set(root.slice(1)+'appearance.css',custom);
  const navSections=sections.filter(p=>p!==personalHome);
  const navLinks=navSections.map(p=>'<a href="'+root+slug(p.slug)+'/">'+esc(p.title)+'</a>');
  const hasWritingIndex=!!timeline.length&&(!!personalHome||layout==='personal'||layout==='developer');
  if(hasWritingIndex)navLinks.push('<a href="'+root+'tags/blog/">Blog</a>');
  const sectionNav=navLinks.length?'<nav class="site-nav" aria-label="Site pages">'+navLinks.join('')+'</nav>':'';
  const page=(title,body,url,description='')=>'<!doctype html><html lang="'+esc(blog.lang)+'" dir="'+direction+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+esc(url)+'"><link rel="alternate" type="application/rss+xml" href="'+home+'feed.xml"><link rel="stylesheet" href="/assets/panda.css">'+(custom?'<link rel="stylesheet" href="'+root+'appearance.css">':'')+'</head><body class="design-'+esc(design)+' layout-'+esc(layout)+'"><header><a href="'+root+'">'+esc(blog.title)+'</a>'+sectionNav+'</header><main>'+body+'</main>'+(blog.branding===0?'':'<footer><a href="'+esc(brand)+'">'+esc(mascots[blog.mascot]+' '+phrases[blog.footer])+'</a></footer>')+'</body></html>';
  const listItems=items=>items.map(p=>'<li><a href="'+root+slug(p.slug)+'/">'+esc(p.title)+'</a> <time datetime="'+esc(p.published_at)+'">'+esc(p.published_at.slice(0,10))+'</time></li>').join('');
  const pinned=publicPosts.filter(p=>p.kind==='page'||p.pinned);
  const searchLink=publicPosts.length>1?'<p><a href="'+root+'tags/search/">Search this blog</a></p>':'';
  const catalogue=tags.size?'<p><a href="'+root+'tags/">Browse topics</a></p>':'';
  const featured=pinned.length?'<section><h2>Featured</h2><ul>'+listItems(pinned)+'</ul></section>':'';
  files.set(root.slice(1)+'index.html',page(blog.title,'<h1>'+esc(blog.title)+'</h1><p>'+esc(blog.description)+'</p>'+featured+catalogue+searchLink+'<ul>'+listItems(timeline.filter(p=>!p.pinned))+'</ul>',home,blog.description));
  if(layout==='personal'||layout==='developer'){
    const projects=sections.filter(p=>p.slug==='projects');const links=sections.filter(p=>p.slug!=='home'&&p.slug!=='projects');
    const intro=personalHome?'<article><h1>'+esc(personalHome.title)+'</h1>'+rendered.get(personalHome.slug).html+'</article>':'<h1>'+esc(blog.title)+'</h1><p>'+esc(blog.description)+'</p>';
    files.set(root.slice(1)+'index.html',page(blog.title,intro+(layout==='developer'&&projects.length?'<section><h2>Projects</h2>'+rendered.get(projects[0].slug).html.replace(/<(\/?)h([1-5])(?=[ >])/g,(_,close,level)=>'<'+close+'h'+(Number(level)+1))+'</section>':'')+(links.length?'<section><h2>Pages</h2><ul>'+listItems(links)+'</ul></section>':'')+(timeline.length?'<section><h2>Recent writing</h2><ul>'+listItems(timeline.slice(0,5))+'</ul><p><a href="'+root+'tags/blog/">All writing</a></p>'+catalogue+searchLink+'</section>':''),home,blog.description));
  }
  if(personalHome){
    if(layout==='auto')files.set(root.slice(1)+'index.html',page(blog.title,'<article><h1>'+esc(personalHome.title)+'</h1>'+rendered.get(personalHome.slug).html+'</article>',home,blog.description));
  }
  if(hasWritingIndex)files.set(root.slice(1)+'tags/blog/index.html',page('Blog | '+blog.title,'<h1>Blog</h1>'+catalogue+searchLink+'<ul>'+listItems(timeline)+'</ul>',home+'tags/blog/'));
  if(tags.size)files.set(root.slice(1)+'tags/index.html',page('Topics | '+blog.title,'<h1>Topics</h1>'+[...tags].sort(([a],[b])=>a.localeCompare(b)).map(([tag,items])=>'<section id="'+tagAnchor(tag)+'"><h2>'+esc(tag)+'</h2><ul>'+listItems(items)+'</ul></section>').join(''),home+'tags/'));
  if(publicPosts.length>1){
    const items=publicPosts.map(p=>'<li data-search="'+esc([p.title,...tagList(JSON.parse(p.tags??'[]')),rendered.get(p.slug).headings.map(h=>h.text).join(' ').slice(0,300),rendered.get(p.slug).searchable.slice(0,400)].join(' '))+'"><a href="'+root+p.slug+'/">'+esc(p.title)+'</a></li>').join('');
    files.set(root.slice(1)+'tags/search/index.html',page('Search | '+blog.title,'<h1>Search this blog</h1><label for="search-query">Search title, tags, headings and excerpt</label> <input type="search" id="search-query" maxlength="200" autocomplete="off"><p id="search-count" role="status"></p><ul id="search-results">'+items+'</ul><noscript>Use your browser Find command to search the titles.</noscript><script src="/assets/search.js" defer></script>',home+'tags/search/'));
  }
  for(const p of publicPosts){
    const url=p===personalHome?home:home+slug(p.slug)+'/', article=rendered.get(p.slug);
    const position=timeline.indexOf(p),newer=position<0?null:timeline[position-1],older=position<0?null:timeline[position+1];
    const topics=tagList(JSON.parse(p.tags??'[]'));const tagLinks=topics.length?'<p class="post-tags">'+topics.map(tag=>'<a href="'+root+'tags/#'+tagAnchor(tag)+'">'+esc(tag)+'</a>').join(' · ')+'</p>':'';
    const metadata=p.kind==='page'?'':'<p><time datetime="'+esc(p.published_at)+'">'+esc(p.published_at.slice(0,10))+'</time> · '+article.minutes+' min read</p>';
    const links=[newer?'<a rel="next" href="'+root+slug(newer.slug)+'/">Newer: '+esc(newer.title)+'</a>':'',older?'<a rel="prev" href="'+root+slug(older.slug)+'/">Older: '+esc(older.title)+'</a>':''].filter(Boolean);
    const nav=links.length?'<nav class="post-neighbours" aria-label="More posts">'+links.join('')+'</nav>':'';
    files.set(root.slice(1)+p.slug+'/index.html',page(p.title+' | '+blog.title,'<article><h1>'+esc(p.title)+'</h1>'+metadata+tagLinks+articleNavigation(article.headings)+article.html+'</article>'+nav,url,article.searchable.replace(/\s+/gu,' ').trim().slice(0,160)));
  }
  const feedContent=p=>{const a=rendered.get(p.slug);return Buffer.byteLength(a.html)<=16384?a.html:'<p>'+esc(a.searchable.slice(0,2000))+'… <a href="'+home+p.slug+'/">Read the complete article</a></p>'};
  const xml='<?xml version="1.0" encoding="UTF-8"?>';
  files.set(root.slice(1)+'feed.xml',xml+'<rss version="2.0"><channel><title>'+esc(blog.title)+'</title><link>'+home+'</link><description>'+esc(blog.description)+'</description>'+timeline.slice(0,50).map(p=>'<item><title>'+esc(p.title)+'</title><link>'+home+p.slug+'/</link><guid>'+home+p.slug+'/</guid><pubDate>'+new Date(p.published_at).toUTCString()+'</pubDate><description>'+esc(feedContent(p))+'</description></item>').join('')+'</channel></rss>');
  files.set(root.slice(1)+'atom.xml',xml+'<feed xmlns="http://www.w3.org/2005/Atom"><id>'+home+'</id><title>'+esc(blog.title)+'</title><updated>'+(timeline[0]?.published_at??blog.created_at)+'</updated><link href="'+home+'"/><link rel="self" href="'+home+'atom.xml"/><author><name>'+esc(blog.title)+'</name></author>'+timeline.slice(0,50).map(p=>'<entry><id>'+home+p.slug+'/</id><title>'+esc(p.title)+'</title><link href="'+home+p.slug+'/"/><updated>'+esc(p.published_at)+'</updated><content type="html">'+esc(feedContent(p))+'</content></entry>').join('')+'</feed>');
  files.set(root.slice(1)+'sitemap.xml',xml+'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[home,...(tags.size?[home+'tags/']:[]),...(hasWritingIndex?[home+'tags/blog/']:[]),...publicPosts.filter(p=>p!==personalHome).map(p=>home+p.slug+'/')].map(u=>'<url><loc>'+esc(u)+'</loc></url>').join('')+'</urlset>');
  return files;
}
export const supportUrl='https://buymeacoffee.com/pandablog';
export function platformPage(about=false){
  const title=about?'About Panda Blog':'Panda Blog';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><link rel="stylesheet" href="/assets/panda.css"></head><body><header><a href="/">Panda Blog</a> · <a href="/about/">About</a></header><main><h1>'+title+'</h1><p>Less noise. More writing.</p><p>Panda aims to keep independent blogging free, fast and accessible.</p></main><footer><a href="'+supportUrl+'" rel="noopener noreferrer">Feed the Panda ʕ◕ω◕ʔ</a><p>Optional support helps cover Panda Blog’s infrastructure costs.</p></footer></body></html>';
}
export function sharedFiles(){return new Map([['assets/panda.css',css+technicalCss+appearanceCss],['assets/search.js',searchScript],['404.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found</title><link rel="stylesheet" href="/assets/panda.css"></head><body><main><h1>Not found</h1><p>This page is unavailable.</p><a href="/">Panda Blog</a></main></body></html>'],['_headers','/*\n  Content-Security-Policy: default-src \'none\'; style-src \'self\'; img-src data:; script-src \'self\'; base-uri \'none\'; form-action \'none\'; frame-ancestors \'none\'\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Referrer-Policy: no-referrer\n  Cache-Control: public, max-age=60\n']]);}

const appearanceCss=`body:not(.design-classic){color-scheme:light;background:var(--background);color:var(--text);max-width:var(--content-width,42rem);font-family:var(--typeface,system-ui,sans-serif)}body:not(.design-classic) a{color:var(--accent)}.design-paper{--background:#faf8f2;--text:#33332e;--accent:#526c49;--typeface:Georgia,serif}.design-minimal{--background:#fff;--text:#222;--accent:#315e9a}.design-terminal{color-scheme:dark!important;--background:#161b22;--text:#d6e2d6;--accent:#7ee787;--typeface:ui-monospace,monospace}.design-editorial{--background:#f3eee6;--text:#302821;--accent:#9a493a;--typeface:Georgia,serif;--content-width:46rem}.layout-developer main>section,.layout-personal main>section{margin-top:2rem}`;
