import {cloudMonitorAr} from './monitorar.mjs';
import {createReadCache} from './read-cache.mjs';
const evidenceReads=createReadCache();
import {archiveEvidence} from './history-cloud.mjs';
import {readDocument,writeDocument,DocumentConflict} from './document-store.mjs';
import {EvidenceStore} from './sources.mjs';
import {PurpleAirStore} from './purpleair.mjs';
import {JevClassifier} from './classification.mjs';
const HOUR=3600000;
export {writeEtag,readDocument,writeDocument} from './document-store.mjs';
export function hydrate(value){
 const store=new EvidenceStore('');store.state=structuredClone(value.evidence);store.lastAttempt=Date.parse(store.state.lastAttempt)||value.lastAttempt;store.save=async()=>{};
 const pa=new PurpleAirStore('');pa.state=structuredClone(value.purpleair);pa.save=async()=>{};
 const jev=new JevClassifier('');jev.cache=structuredClone(value.jev);jev.status=jev.cache.status??'waiting';jev.save=async()=>{};
 return {store,pa,jev};
}
export function cloudEvidence({force=false}={}){
 if(force)evidenceReads.clear("evidence");
 return evidenceReads.read("evidence",collectEvidence);
}
async function collectEvidence(){
 let doc=await readDocument('pytu/evidence.json');if(!doc)throw Error('Cache inicial não configurado');
 const collectDue=Date.now()-doc.value.lastAttempt>=HOUR;
 if(collectDue||(!doc.value.historyAttempt)){
  const reserved={...doc.value,lastAttempt:Date.now(),historyAttempt:doc.value.historyAttempt??new Date().toISOString()};let lease;
  try{lease=await writeDocument('pytu/evidence.json',reserved,doc.etag);}catch(e){if(!(e instanceof DocumentConflict))throw e;}
  if(lease){
   const {store,pa,jev}=hydrate(reserved);
   if(doc.value.historyError){try{await archiveEvidence(jev.decorate(store.view(),pa.view()));}catch{console.error('PYTU: tentativa de recuperar arquivo histórico falhou');}}
   if(collectDue){await Promise.all([store.refresh(),pa.refresh()]);await jev.refresh(store.view(),pa.view());}
   let historyError=null;try{await archiveEvidence(jev.decorate(store.view(),pa.view()));}catch{historyError="Não foi possível registrar a última coleta no histórico.";console.error("PYTU: falha no arquivo histórico");}
   const updated={lastAttempt:collectDue?reserved.lastAttempt:doc.value.lastAttempt,evidence:store.state,purpleair:pa.state,jev:jev.cache,historyAttempt:new Date().toISOString(),historyError};
   await writeDocument('pytu/evidence.json',updated,lease.etag);doc={value:updated};
  }else doc=await readDocument('pytu/evidence.json');
 }
 const {store,pa,jev}=hydrate(doc.value);const evidence=jev.decorate(store.view(),pa.view());
 return {...evidence,monitorar:await cloudMonitorAr(),history:{lastAttempt:doc.value.historyAttempt??null,error:doc.value.historyError??null},nextCollection:new Date(doc.value.lastAttempt+HOUR).toISOString(),collectionMode:'on_access',collectionNote:'Na Vercel: atualização no primeiro acesso após uma hora, com cache compartilhado. Sem acesso, os horários não avançam. Há também uma verificação automática diária.',agent:{configured:!!process.env[CHAT_KEY_ENV],status:process.env[CHAT_KEY_ENV]?'configured':'unconfigured',model:CHAT_LABEL}};
}
export async function reserveChat(){
 for(let i=0;i<3;i++){
  const doc=await readDocument('pytu/chat-budget.json');if(!doc)throw Error('Limite de uso não configurado');
  const now=Date.now(),day=new Date(now).toISOString().slice(0,10);const old=doc.value;const recent=(old.recent??[]).filter(t=>t>now-60000);const count=old.day===day?old.count:0;
  if(count>=100||recent.length>=6)return false;
  try{await writeDocument('pytu/chat-budget.json',{day,count:count+1,recent:[...recent,now]},doc.etag);return true;}catch(e){if(!(e instanceof DocumentConflict))throw e;}
 }return false;
}
import {createFotoCollector,DOC_PATH,fotoView} from './foto-do-dia.mjs';
import {readImage,writeImage} from './media-store.mjs';
import {CHAT_LABEL,CHAT_KEY_ENV} from './chat-llm.mjs';
const fotoReads=createReadCache();
const foto=createFotoCollector({read:()=>readDocument(DOC_PATH),write:(value,etag)=>writeDocument(DOC_PATH,value,etag),readImage,writeImage});
const ON_ACCESS_BUDGET=55000;
// No acesso: tenta atualizar (com lease), mas responde com o estado salvo se passar do orçamento de tempo.
export function cloudFoto({force=false}={}){
 if(force){fotoReads.clear('foto');fotoReads.clear('view');return foto.collect(true);}
 return fotoReads.read('foto',()=>Promise.race([foto.collect(),new Promise(r=>setTimeout(r,ON_ACCESS_BUDGET)).then(()=>foto.view())]));
}
// Leitura sem coleta, para o chat.
export async function cloudFotoView(){try{return await fotoReads.read('view',()=>foto.view());}catch{return fotoView(null,Date.now(),foto.configured());}}
export {readImage};
