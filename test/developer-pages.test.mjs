import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBlog} from '../src/render.mjs';
const blog={slug:'alex',title:'Alex',description:'Developer',lang:'en',footer:0,mascot:0,created_at:'2026-01-01T00:00:00Z'};
const item=(slug,title,kind='page',state='published')=>({slug,title,kind,state,body:'Example',published_at:'2026-01-01T00:00:00Z',tags:'[]'});
const render=posts=>renderBlog(blog,posts,'https://example.com','https://example.com');
test('published portfolio pages appear in navigation, not feeds',()=>{
 const files=render([item('projects','Projects'),item('uses','Uses'),item('private','Private','page','draft'),item('article','Article','post')]);
 const home=files.get('blog/alex/index.html');
 const nav=home.match(/<nav class="site-nav"[^>]*>.*?<\/nav>/)?.[0];
 assert.ok(nav);assert.match(nav,/\/blog\/alex\/projects\//);assert.match(nav,/Uses/);assert.doesNotMatch(nav,/Private|Article/);
 assert.match(files.get('blog/alex/article/index.html'),/class="site-nav"/);
 assert.doesNotMatch(files.get('blog/alex/feed.xml'),/Projects|Uses|Private/);
 assert.equal(files.has('blog/alex/private/index.html'),false);
});
test('ordinary blogs have no extra navigation and titles are escaped',()=>{
 assert.doesNotMatch(render([item('article','Article','post')]).get('blog/alex/index.html'),/class="site-nav"/);
 assert.match(render([item('projects','<script>')]).get('blog/alex/index.html'),/&lt;script&gt;/);
});

test('personal homepage shows introduction with optional blog link',()=>{
 const files=render([item('home','Hello'),item('article','Article','post')]);
 const home=files.get('blog/alex/index.html');
 assert.match(home,/<h1>Hello<\/h1>/);
 assert.match(home,/href="\/blog\/alex\/tags\/blog\/">Blog/);
 assert.doesNotMatch(home,/<li>.*Article/);
 assert.match(files.get('blog/alex/tags/blog/index.html'),/Article/);
 assert.doesNotMatch(files.get('blog/alex/feed.xml'),/Hello/);
});
test('single page personal website and draft homepage fallback',()=>{
 const files=render([item('home','Hello')]);
 assert.equal(files.has('blog/alex/tags/blog/index.html'),false);
 assert.doesNotMatch(files.get('blog/alex/index.html'),/>Blog<\/a>/);
 assert.match(render([item('home','Secret','page','draft')]).get('blog/alex/index.html'),/<h1>Alex<\/h1>/);
});

test('portfolio without home page links all writing and capped search',()=>{const posts=Array.from({length:25},(_,i)=>({...item('article-'+i,'Article '+i,'post'),body:'word '.repeat(6400)}));const files=renderBlog({...blog,layout:'developer'},posts,'https://example.com','https://example.com');assert.match(files.get('blog/alex/index.html'),/All writing/);assert.match(files.get('blog/alex/tags/blog/index.html'),/Article 24/);assert.ok(Buffer.byteLength(files.get('blog/alex/tags/search/index.html'))<50000);});
