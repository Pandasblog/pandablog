import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBlog} from '../src/render.mjs';
const blog={slug:'demo',title:'Demo',description:'Intro',lang:'en',footer:0,mascot:0,created_at:'2026-01-01'};
const render=(settings)=>renderBlog({...blog,...settings},[],'https://example.com','https://example.com');
test('classic defaults remain available',()=>assert.match(render({}).get('blog/demo/index.html'),/design-classic layout-auto/));
test('site CSS is separate and branding optional',()=>{const files=render({layout:'developer',design:'terminal',custom_css:'h1{color:red}',branding:0});const html=files.get('blog/demo/index.html');assert.match(html,/design-terminal layout-developer/);assert.match(html,/href="\/blog\/demo\/appearance.css"/);assert.doesNotMatch(html,/<footer>/);assert.equal(files.get('blog/demo/appearance.css'),'h1{color:red}');});
