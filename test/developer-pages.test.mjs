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
