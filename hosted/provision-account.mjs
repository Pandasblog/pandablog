// Generate a pilot account insert for the dedicated database. Keep output private.
import {randomBytes,createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
const [path]=process.argv.slice(2);if(!path)throw Error('Provide a private output file path outside Git');
const key=randomBytes(32).toString('hex'),id=randomBytes(16).toString('hex'),hash=createHash('sha256').update(key).digest('hex');
await writeFile(path,JSON.stringify({account:id,access_key:key,sql:"INSERT INTO accounts(id,credential_hash,created_at) VALUES ('"+id+"','"+hash+"',"+Math.floor(Date.now()/1000)+");"})+'\n',{flag:'wx',mode:0o600});
console.log('Created private account provision file. Apply only the SQL to dedicated Panda D1; share access key privately.');
