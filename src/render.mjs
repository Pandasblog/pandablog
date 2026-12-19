import MarkdownIt from 'markdown-it';
const md = new MarkdownIt({html:false,linkify:false,typographer:false,maxNesting:20});
export const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const phrases=['A little Panda Blog','Published on Panda','Written with love, hosted by Panda','A corner of the Panda web'];
export const mascots=['ʕ◕ω◕ʔ','●ᴥ●'];
export const slug = value => {
  if(typeof value!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(value)||['index','404','feed','atom','rss','sitemap','assets','admin','api','tags','robots'].includes(value)) throw Error('Invalid or reserved slug');
  return value;
};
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
  const html=md.renderer.render(tokens,md.options,env);
  // Count natural-language tokens and individual CJK characters without external libraries.
  const plain=tokens.filter(t=>t.type==='inline'||t.type==='fence'||t.type==='code_block').map(t=>t.content).join(' ');
  const cjk=plain.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length??0;
  const words=plain.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu,' ').match(/[\p{L}\p{N}]+/gu)?.length??0;
  return {html,headings,minutes:Math.max(1,Math.ceil(words/220+cjk/500))};
}
export function markdown(source){return articleContent(source).html;}
export function articleNavigation(headings){
  const outline=headings.filter(h=>h.level===2||h.level===3).slice(0,40);
  return outline.length<2?'':'<nav class="contents" aria-label="Table of contents"><details><summary>On this page</summary><ul>'+outline.map(h=>'<li'+(h.level===3?' class="subheading"':'')+'><a href="#'+esc(h.id)+'">'+esc(h.text)+'</a></li>').join('')+'</ul></details></nav>';
}
md.renderer.rules.image=(tokens,i)=>esc(tokens[i].content);
const css=`html{color-scheme:light dark}body{font:1.05rem/1.7 system-ui,sans-serif;max-width:42rem;margin:0 auto;padding:2rem 1.25rem;overflow-wrap:anywhere}a{color:#276e61;text-underline-offset:.2em}a:focus-visible{outline:2px solid currentColor;outline-offset:3px}header{margin-bottom:2rem}header a{font-weight:650}h1,h2,h3{line-height:1.25}footer{margin-top:3rem;border-top:1px solid #8885;padding-top:1rem;font-size:.85rem}pre{overflow:auto;padding:1rem;background:#8882}code{font-family:ui-monospace,monospace}blockquote{border-inline-start:3px solid #888;padding-inline-start:1rem;margin-inline:0}time{font-size:.9rem;color:inherit}img{max-width:100%;height:auto}@media(prefers-color-scheme:dark){a{color:#92d7c9}}td,th{border:1px solid #8888;padding:.35rem}table{border-collapse:collapse;max-width:100%}.contents{border:1px solid #8885;padding:.6rem 1rem;border-radius:.4rem}.contents summary{cursor:pointer}.contents ul{padding-inline-start:1.3rem}.contents .subheading{margin-inline-start:1rem}.post-neighbours{display:flex;flex-direction:column;gap:.5rem;margin-top:2rem;border-top:1px solid #8885;padding-top:1rem}`;
export function renderBlog(blog,posts,baseOrigin,brandOrigin){
  const root='/blog/'+slug(blog.slug)+'/';
  const home=origin(baseOrigin)+root, brand=origin(brandOrigin);
  const files=new Map();
  const publicPosts=posts.filter(p=>p.state==='published').sort((a,b)=>b.published_at.localeCompare(a.published_at)||a.slug.localeCompare(b.slug));
  const rendered=new Map(publicPosts.map(p=>[p.slug,articleContent(p.body)]));
  const page=(title,body,url,description='')=>'<!doctype html><html lang="'+esc(blog.lang)+'" dir="auto"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+esc(url)+'"><link rel="alternate" type="application/rss+xml" href="'+home+'feed.xml"><link rel="stylesheet" href="/assets/panda.css"></head><body><header><a href="'+root+'">'+esc(blog.title)+'</a></header><main>'+body+'</main><footer><a href="'+esc(brand)+'">'+esc(mascots[blog.mascot]+' '+phrases[blog.footer])+'</a></footer></body></html>';
  const list=publicPosts.map(p=>'<li><a href="'+root+slug(p.slug)+'/">'+esc(p.title)+'</a> <time datetime="'+esc(p.published_at)+'">'+esc(p.published_at.slice(0,10))+'</time></li>').join('');
  files.set(root.slice(1)+'index.html',page(blog.title,'<h1>'+esc(blog.title)+'</h1><p>'+esc(blog.description)+'</p><ul>'+list+'</ul>',home,blog.description));
  for(const [i,p] of publicPosts.entries()){
    const url=home+slug(p.slug)+'/', article=rendered.get(p.slug);
    const newer=publicPosts[i-1],older=publicPosts[i+1];
    const links=[newer?'<a rel="next" href="'+root+slug(newer.slug)+'/">Newer: '+esc(newer.title)+'</a>':'',older?'<a rel="prev" href="'+root+slug(older.slug)+'/">Older: '+esc(older.title)+'</a>':''].filter(Boolean);
    const nav=links.length?'<nav class="post-neighbours" aria-label="More posts">'+links.join('')+'</nav>':'';
    files.set(root.slice(1)+p.slug+'/index.html',page(p.title+' | '+blog.title,'<article><h1>'+esc(p.title)+'</h1><p><time datetime="'+esc(p.published_at)+'">'+esc(p.published_at.slice(0,10))+'</time> · '+article.minutes+' min read</p>'+articleNavigation(article.headings)+article.html+'</article>'+nav,url));
  }
  const xml='<?xml version="1.0" encoding="UTF-8"?>';
  files.set(root.slice(1)+'feed.xml',xml+'<rss version="2.0"><channel><title>'+esc(blog.title)+'</title><link>'+home+'</link><description>'+esc(blog.description)+'</description>'+publicPosts.slice(0,50).map(p=>'<item><title>'+esc(p.title)+'</title><link>'+home+p.slug+'/</link><guid>'+home+p.slug+'/</guid><pubDate>'+new Date(p.published_at).toUTCString()+'</pubDate><description>'+esc(rendered.get(p.slug).html)+'</description></item>').join('')+'</channel></rss>');
  files.set(root.slice(1)+'atom.xml',xml+'<feed xmlns="http://www.w3.org/2005/Atom"><id>'+home+'</id><title>'+esc(blog.title)+'</title><updated>'+(publicPosts[0]?.published_at??blog.created_at)+'</updated><link href="'+home+'"/><link rel="self" href="'+home+'atom.xml"/><author><name>'+esc(blog.title)+'</name></author>'+publicPosts.slice(0,50).map(p=>'<entry><id>'+home+p.slug+'/</id><title>'+esc(p.title)+'</title><link href="'+home+p.slug+'/"/><updated>'+esc(p.published_at)+'</updated><content type="html">'+esc(rendered.get(p.slug).html)+'</content></entry>').join('')+'</feed>');
  files.set(root.slice(1)+'sitemap.xml',xml+'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[home,...publicPosts.map(p=>home+p.slug+'/')].map(u=>'<url><loc>'+esc(u)+'</loc></url>').join('')+'</urlset>');
  return files;
}
export const supportUrl='https://buymeacoffee.com/pandablog';
export function platformPage(about=false){
  const title=about?'About Panda Blog':'Panda Blog';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><link rel="stylesheet" href="/assets/panda.css"></head><body><header><a href="/">Panda Blog</a> · <a href="/about/">About</a></header><main><h1>'+title+'</h1><p>Less noise. More writing.</p><p>Panda aims to keep independent blogging free, fast and accessible.</p></main><footer><a href="'+supportUrl+'" rel="noopener noreferrer">Feed the Panda ʕ◕ω◕ʔ</a><p>Optional support helps cover Panda Blog’s infrastructure costs.</p></footer></body></html>';
}
export function sharedFiles(){return new Map([['assets/panda.css',css],['404.html','<!doctype html><html lang="en"><meta charset="utf-8"><title>Not found</title><h1>Not found</h1><p>This page is unavailable.</p></html>'],['_headers','/*\n  Content-Security-Policy: default-src \'none\'; style-src \'self\'; base-uri \'none\'; form-action \'none\'; frame-ancestors \'none\'\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Cache-Control: public, max-age=60\n']]);}
