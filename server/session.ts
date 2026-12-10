export const COOKIE = '__Host-studio_session';
export const TTL = 7 * 24 * 60 * 60;
export const noCache = {'Cache-Control':'private, no-store, max-age=0','CDN-Cache-Control':'no-store','Netlify-CDN-Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'};
export type Secrets = {hash:string;secret:string};
const encoder = new TextEncoder();
const hex = (bytes:ArrayBuffer) => Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
export function validSecrets(s:Secrets){return /^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(s.hash)&&/^[a-f0-9]{64}$/.test(s.secret);}
async function key(secret:string){return crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
async function version(hash:string){return hex(await crypto.subtle.digest('SHA-256',encoder.encode(hash)));}
export async function issueSession(s:Secrets,now=Date.now()){
 if(!validSecrets(s))throw new Error('Authentication is not configured.');
 const issued=Math.floor(now/1000),payload=`${issued}.${issued+TTL}.${await version(s.hash)}.${crypto.randomUUID()}`;
 return `${payload}.${hex(await crypto.subtle.sign('HMAC',await key(s.secret),encoder.encode(payload)))}`;
}
export async function validateSession(token:string|undefined,s:Secrets,now=Date.now()){
 if(!token||!validSecrets(s)||token.length>400)return false;
 const parts=token.split('.');if(parts.length!==5)return false;
 const [issued,expires,v,nonce,signature]=parts;
 if(!/^\d{10}$/.test(issued)||!/^\d{10}$/.test(expires)||! /^[a-f0-9-]{36}$/.test(nonce)||! /^[a-f0-9]{64}$/.test(signature))return false;
 const current=Math.floor(now/1000);
 if(Number(issued)>current||Number(expires)<=current||Number(expires)-Number(issued)!==TTL||v!==await version(s.hash))return false;
 const bytes=Uint8Array.from(signature.match(/../g)!,x=>parseInt(x,16));
 return crypto.subtle.verify('HMAC',await key(s.secret),bytes,encoder.encode(parts.slice(0,4).join('.')));
}
export function cookieToken(request:Request){return request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);}
export function sessionCookie(token:string,clear=false){return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${clear?0:TTL}`;}
export function sameOrigin(request:Request){return request.headers.get('origin')===new URL(request.url).origin;}
