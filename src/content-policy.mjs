// Shared, Worker-safe content boundaries; no Node-only modules.
const encoder=new TextEncoder();
export const bytes=value=>encoder.encode(value).byteLength;
export const cleanText=(value,limit)=>typeof value==='string'&&bytes(value)<=limit&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|[\uD800-\uDFFF]/u.test(value);
export function tagList(values){
 if(!Array.isArray(values)||values.length>8)throw Error('Invalid tags: up to eight per post');
 return [...new Set(values.map(value=>{
  if(typeof value!=='string')throw Error('Invalid tag');
  const tag=value.normalize('NFC').trim().toLocaleLowerCase('en').normalize('NFC');
  if(!tag||tag.length>40||!/^\p{L}[\p{L}\p{N}\p{M} _-]*$/u.test(tag))throw Error('Invalid tag');
  return tag;
 }))].sort();
}
// Repeated reference definitions can expand URLs and titles thousands of times.
// Conservative source-only work bound (no Markdown parse on every draft save).
// The publisher also enforces actual rendered byte caps and isolates failures.
export function hostedMarkdownBudget(source){
 if(!cleanText(source,32768))throw Error('Post exceeds 32 KiB or contains invalid text');
 // Markdown reference definitions can span lines; treat any ]: as a possible one.
 if(/\]\s*:/.test(source)){
  const brackets=(source.match(/\[/g)??[]).length;
  const longest=Math.max(0,...source.split(/\r?\n/).map(bytes));
  if(brackets*longest>65536)throw Error('Too many repeated or long Markdown references; shorten links or split the post');
 }
 return source;
}
