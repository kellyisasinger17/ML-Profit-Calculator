import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { hashPassword } from '../server/password.ts';
async function hidden(prompt:string):Promise<string>{
 if(!process.stdin.isTTY)throw new Error('Run this script in an interactive terminal.');
 process.stdout.write(prompt);process.stdin.setRawMode(true);process.stdin.resume();process.stdin.setEncoding('utf8');
 return new Promise((resolve,reject)=>{let value='';const finish=()=>{process.stdin.off('data',onData);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');};const onData=(chunk:string)=>{for(const char of chunk){if(char==='\u0003'){finish();reject(new Error('Cancelled.'));return;}if(char==='\r'||char==='\n'){finish();resolve(value);return;}if(char==='\u007f'||char==='\b')value=value.slice(0,-1);else if(char>=' ')value+=char;}};process.stdin.on('data',onData);});
}
try{
 const password=await hidden('New shared password (hidden; at least 16 characters): ');
 if(password.length<16||password.length>1024)throw new Error('Use between 16 and 1,024 characters.');
 if(password!==await hidden('Confirm password (hidden): '))throw new Error('Passwords did not match.');
 const hash=await hashPassword(password),secret=randomBytes(32).toString('hex');
 // Exclusive creation prevents accidental overwrite; move your previous .env before rotation.
 await writeFile('.env',`STUDIO_PASSWORD_HASH='${hash}'\nSTUDIO_SESSION_SECRET='${secret}'\n`,{mode:0o600,flag:'wx'});
 console.log('Created ignored .env with owner-only permissions. Transfer both values securely into Netlify; do not commit or share this file.');
}catch(error){console.error(error instanceof Error?error.message:'Setup failed.');process.exitCode=1;}
