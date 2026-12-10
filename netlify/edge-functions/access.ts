import { cookieToken, noCache, sameOrigin, sessionCookie, validateSession, validSecrets, type Secrets } from '../../server/session.ts';
// Exact allowlist: no calculator code or arbitrary /assets paths are public.
const publicPaths=new Set(['/login','/login.html','/login.js','/style.css','/fonts.css','/fonts/inter-latin.woff2','/fonts/cormorant-latin.woff2','/robots.txt','/api/auth/login']);
export type EdgeContext={next:()=>Promise<Response>};
export async function access(request:Request,context:EdgeContext,secrets:Secrets){
 const path=new URL(request.url).pathname;
 if(publicPaths.has(path))return uncached(await context.next());
 if(!validSecrets(secrets))return new Response('Studio access is not configured.',{status:503,headers:noCache});
 if(path==='/api/auth/logout'){
  if(request.method!=='POST'||!sameOrigin(request))return new Response('Request not allowed.',{status:403,headers:noCache});
  return Response.json({ok:true},{headers:{...noCache,'Set-Cookie':sessionCookie('',true)}});
 }
 const authorized=await validateSession(cookieToken(request),secrets);
 if(path==='/api/auth/session')return Response.json({authenticated:authorized},{status:authorized?200:401,headers:noCache});
 if(!authorized){
  if(path.startsWith('/api/')||path.startsWith('/.netlify/')||/\.[^/]+$/.test(path))return new Response('Unauthorized',{status:401,headers:noCache});
  return new Response(null,{status:303,headers:{...noCache,Location:'/login'}});
 }
 return uncached(await context.next());
}
function uncached(response:Response){const headers=new Headers(response.headers);for(const [k,v] of Object.entries(noCache))headers.set(k,v);return new Response(response.body,{status:response.status,statusText:response.statusText,headers});}
declare const Netlify:{env:{get:(key:string)=>string|undefined}};
export default async function handler(request:Request,context:EdgeContext){
 try{return await access(request,context,{hash:Netlify.env.get('STUDIO_PASSWORD_HASH')||'',secret:Netlify.env.get('STUDIO_SESSION_SECRET')||''});}
 catch{return new Response('Studio access is temporarily unavailable.',{status:503,headers:noCache});}
}
export const config={path:'/*'};
