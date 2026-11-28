// Binários (imagens) no armazenamento configurado. O document-store guarda apenas JSON.
// Supabase: bucket PRIVADO do Storage, acessado só pelo servidor com a Secret key.
import {get,put} from '@vercel/blob';
import {backend} from './document-store.mjs';
export const SUPABASE_BUCKET='pytu-media';
export function supabaseObjectUrl(url,path){
 const origin=new URL(url);if(origin.protocol!=='https:')throw Error('Supabase requires HTTPS');
 if(!/^[a-z0-9/_.-]+$/.test(path)||path.includes('..'))throw Error('Invalid object path');
 return new URL('/storage/v1/object/'+SUPABASE_BUCKET+'/'+path,origin);
}
function supabaseHeaders(key){
 if(!key)throw Error('Configure SUPABASE_URL and SUPABASE_SECRET_KEY');
 return {apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key})};
}
export function createSupabaseMedia({url,key,request=fetch}){
 return {
  async write(path,bytes,contentType){
   const r=await request(supabaseObjectUrl(url,path),{method:'POST',headers:{...supabaseHeaders(key),'Content-Type':contentType,'x-upsert':'true','Cache-Control':'max-age=300'},body:bytes,signal:AbortSignal.timeout(30000)});
   if(!r.ok)throw Object.assign(Error('Supabase Storage write failed (HTTP '+r.status+')'),{name:'StorageUnavailable'});
  },
  async read(path){
   const r=await request(supabaseObjectUrl(url,path),{headers:supabaseHeaders(key),signal:AbortSignal.timeout(20000)});
   if(r.status===404||r.status===400)return null; // Storage responde 400 "Object not found" para ausentes
   if(!r.ok)throw Object.assign(Error('Supabase Storage read failed (HTTP '+r.status+')'),{name:'StorageUnavailable'});
   return {bytes:Buffer.from(await r.arrayBuffer()),contentType:r.headers.get('content-type')??'application/octet-stream'};
  }
 };
}
function supabase(){return createSupabaseMedia({url:process.env.SUPABASE_URL,key:process.env.SUPABASE_SECRET_KEY});}
export async function writeImage(path,bytes,contentType='image/jpeg'){
 if(backend()==='supabase')return supabase().write(path,bytes,contentType);
 await put(path,bytes,{access:'private',addRandomSuffix:false,allowOverwrite:true,contentType});
}
export async function readImage(path){
 if(backend()==='supabase')return supabase().read(path);
 const result=await get(path,{access:'private',useCache:false});
 return result?{bytes:Buffer.from(await new Response(result.stream).arrayBuffer()),contentType:result.blob.contentType??'image/jpeg'}:null;
}
