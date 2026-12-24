import test from 'node:test';
import assert from 'node:assert/strict';
import {githubProjects} from '../src/github-projects.mjs';
import {parseMarkdown} from '../studio/portable.mjs';
test('public repository import is a portable private page draft',async()=>{
 const result=await githubProjects('alex',['demo'],async url=>{
 assert.equal(url,'https://api.github.com/repos/alex/demo');
 return new Response(JSON.stringify({private:false,full_name:'alex/demo',name:'demo',description:'Example',language:'JS',stargazers_count:5,homepage:'javascript:alert(1)'}));
 });
 const page=parseMarkdown(result,'projects.md');
 assert.equal(page.kind,'page');assert.equal(page.state,'draft');assert.match(page.body,/Stars: 5/);assert.doesNotMatch(page.body,/javascript:/);
});
test('reject private repositories and invalid paths',async()=>{
 await assert.rejects(githubProjects('alex',['../secret']),/Supply/);
 await assert.rejects(githubProjects('alex',['demo'],async()=>new Response(JSON.stringify({private:true,full_name:'alex/demo'}))),/non-public/);
});
