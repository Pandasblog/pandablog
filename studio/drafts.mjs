const DB='panda-studio-v1';
let connection;
function open(){return connection??=new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('drafts');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function action(mode,fn){const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction('drafts',mode);const r=fn(t.objectStore('drafts'));t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error??Error('Local transaction aborted'));});}
export const recover=key=>action('readonly',s=>s.get(key));
export const remember=(key,value)=>action('readwrite',s=>s.put(value,key));
export const forget=key=>action('readwrite',s=>s.delete(key));
// Account-specific local cache removal. Never wipe another account's drafts.
export async function forgetPrefix(prefix){
 if(typeof prefix!=='string'||!prefix.endsWith(':')||prefix.length<2)throw Error('Invalid draft scope');
 const db=await open();return new Promise((resolve,reject)=>{
  const tx=db.transaction('drafts','readwrite'),cursor=tx.objectStore('drafts').openCursor();
  cursor.onsuccess=()=>{const row=cursor.result;if(!row)return;if(typeof row.key==='string'&&row.key.startsWith(prefix))row.delete();row.continue()};
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('Local transaction aborted'));
 });
}
