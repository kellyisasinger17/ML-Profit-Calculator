import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
export async function hashPassword(password:string){
 const salt=randomBytes(16).toString('hex');
 const result=await derive(password,salt);
 return `scrypt$32768$8$3$${salt}$${result.toString('hex')}`;
}
async function derive(password:string,salt:string):Promise<Buffer>{return new Promise((resolve,reject)=>scryptCallback(password,Buffer.from(salt,'hex'),64,{N:32768,r:8,p:3,maxmem:64*1024*1024},(error,key)=>error?reject(error):resolve(key)));}
export async function verifyPassword(password:string,hash:string){
 if(!/^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(hash))return false;
 const parts=hash.split('$'),actual=await derive(password,parts[4]);
 return timingSafeEqual(actual,Buffer.from(parts[5],'hex'));
}
