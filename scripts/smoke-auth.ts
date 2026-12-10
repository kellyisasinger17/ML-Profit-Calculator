import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { writeFile, unlink } from 'node:fs/promises';
import { hashPassword } from '../server/password.ts';
const password=randomBytes(24).toString('hex');
const origin='http://localhost:8888';
const hash=await hashPassword(password),secret=randomBytes(32).toString('hex');
// Never overwrite an owner's local configuration. Netlify Dev registers edge env keys from .env.
await writeFile('.env',`STUDIO_PASSWORD_HASH='${hash}'\nSTUDIO_SESSION_SECRET='${secret}'\n`,{flag:'wx',mode:0o600});
const child=spawn(process.execPath,['node_modules/netlify-cli/bin/run.js','dev','--offline','--no-open'],{env:{...process.env,STUDIO_PASSWORD_HASH:hash,STUDIO_SESSION_SECRET:secret,NETLIFY_CLI_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe'],detached:true});
let logs='';child.stdout.on('data',b=>{logs+=b.toString();});child.stderr.on('data',b=>{logs+=b.toString();});
async function get(path:string,cookie?:string){return fetch(origin+path,{redirect:'manual',headers:cookie?{cookie,accept:'text/html'}:{accept:'text/html'}});}
try{
 let ready=false;for(let i=0;i<100;i++){if(child.exitCode!==null)break;try{if((await get('/login')).status===200){ready=true;break;}}catch{/* startup */}await delay(500);}
 assert(ready,'Netlify Dev failed to start.');
 assert.equal((await get('/calculator')).status,303);
 assert.equal((await get('/index.html')).status,401);
 assert.equal((await get('/src/finance.ts')).status,401);
 assert.equal((await get('/api/internal')).status,401);
 const post=(value:string)=>fetch(origin+'/api/auth/login',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({password:value})});
 assert.equal((await post('wrong')).status,401);
 const result=await post(password);assert.equal(result.status,200);const cookie=result.headers.get('set-cookie')!.split(';')[0];assert(cookie.startsWith('__Host-studio_session='));
 assert.equal((await get('/api/auth/session',cookie)).status,200);
 assert.equal((await get('/calculator',cookie)).status,200);
 assert.equal((await get('/src/finance.ts',cookie)).status,200);
 assert.equal((await get('/src/finance.ts',cookie+'x')).status,401);
 const logout=await fetch(origin+'/api/auth/logout',{method:'POST',headers:{origin,cookie}});assert.equal(logout.status,200);assert(logout.headers.get('set-cookie')!.includes('Max-Age=0'));
 assert.equal((await get('/api/auth/session')).status,401);
 console.log('Netlify Dev HTTP smoke checks passed: login, route and asset gates, valid/tampered sessions, refresh and logout. Platform rate limiting requires a deployed Netlify check.');
}catch(error){console.error(logs);throw error;}
finally{try{if(child.pid&&child.exitCode===null)process.kill(-child.pid,'SIGTERM');}finally{await unlink('.env');}}
