import { verifyPassword } from '../../server/password';
import { issueSession, noCache, sameOrigin, sessionCookie, validSecrets } from '../../server/session';
export const config = {path:'/api/auth/login',preferStatic:false,rateLimit:{windowLimit:5,windowSize:180,aggregateBy:['ip','domain']}};
const response=(message:string,status:number)=>Response.json({message},{status,headers:noCache});
export default async function login(request:Request){
 if(request.method!=='POST')return response('Method not allowed.',405);
 if(!sameOrigin(request))return response('Request origin not allowed.',403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return response('Expected JSON.',415);
 const secrets={hash:process.env.STUDIO_PASSWORD_HASH||'',secret:process.env.STUDIO_SESSION_SECRET||''};
 if(!validSecrets(secrets))return response('Studio access is not configured. Contact the owner.',503);
 try{
  // Limit streamed bytes as well as the declared length.
  if(Number(request.headers.get('content-length'))>4096)return response('Request too large.',413);
  const reader=request.body?.getReader();if(!reader)return response('Password required.',400);
  let size=0;const chunks:Uint8Array[]=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return response('Request too large.',413);}chunks.push(value);}
  const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length;}
  let data;try{data=JSON.parse(new TextDecoder().decode(body));}catch{return response('Invalid request.',400);}
  if(typeof data?.password!=='string'||!data.password||data.password.length>1024)return response('Password required (maximum 1,024 characters).',400);
  if(!await verifyPassword(data.password,secrets.hash))return response('Incorrect password. Please try again.',401);
  return Response.json({ok:true},{headers:{...noCache,'Set-Cookie':sessionCookie(await issueSession(secrets))}});
 }catch{return response('Unable to sign in. Please try again.',503);}
}
