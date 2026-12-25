import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildStudio} from '../hosted/build.mjs';
test('hosted template keeps private UI markers and serves only expected assets',async()=>{
 const root=await mkdtemp(join(tmpdir(),'panda-studio-test-'));try{
  await buildStudio(root);
  const html=await readFile(join(root,'index.html'),'utf8'),headers=await readFile(join(root,'_headers'),'utf8');
  const name=html.match(/src="\/(markdown-it\.[a-f0-9]{16}\.js)"/)?.[1];
  assert.ok(name);assert.ok((await readdir(root)).includes(name));assert.match(html,/data-mode="hosted"/);assert.match(html,/data-local-only[^>]*><summary>Import GitHub projects/);assert.match(html,/id="signout" data-hosted-only/);assert.match(headers,/frame-ancestors 'none'/);assert.match(headers,/immutable/);
  assert.ok(!(await readdir(root)).some(n=>n.endsWith('.sql')||n.endsWith('.jsonc')));
 }finally{await rm(root,{recursive:true,force:true})}
});
