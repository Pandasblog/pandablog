import test from 'node:test';
import assert from 'node:assert/strict';
import {markdown} from '../src/render.mjs';
test('unknown fenced language remains escaped',()=>{const html=markdown('\x60\x60\x60unknown\n<script>alert(1)</script>\n\x60\x60\x60');assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);});
test('ordinary currency remains ordinary text',()=>assert.match(markdown('Costs $5 and $10.'),/\$5 and \$10/));
test('technical code remains readable with or without optional renderer',()=>assert.match(markdown('\x60\x60\x60js\nconst x = 1;\n\x60\x60\x60').replace(/<[^>]+>/g,''),/const x = 1;/));
