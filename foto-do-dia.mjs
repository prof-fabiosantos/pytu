// Foto do dia: Sentinel-3 OLCI em cor verdadeira, classificada pelo Gemini em categorias fechadas.
// A IA nunca é fonte de número: horários vêm do Catalog API, AOD do CAMS e a legenda de frases fixas.
import {DocumentConflict} from './document-store.mjs';
const HOUR=3600000;
export const TOKEN_URL='https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token';
export const CATALOG_URL='https://sh.dataspace.copernicus.eu/api/v1/catalog/1.0.0/search';
export const PROCESS_URL='https://sh.dataspace.copernicus.eu/api/v1/process';
export const GEMINI_URL='https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
export const AOD_URL='https://air-quality-api.open-meteo.com/v1/air-quality?latitude=-3.0509033&longitude=-60.0961954&hourly=aerosol_optical_depth&domains=cams_global&timezone=UTC&timeformat=unixtime&past_days=2&forecast_days=1';
export const RECORTES={
 amazonas:{label:'Amazonas',bbox:[-74.5,-10.5,-55.4,2.9],width:1450}, // estado com ~0,6° de margem; ≤1500 m/px (limite do S3 OLCI)
 manaus:{label:'Manaus',bbox:[-61.5,-4.0,-58.5,-1.4],width:1000} // município inteiro com margem; ~330 m/px
};
export const IMAGE_PATH=recorte=>'pytu/foto-do-dia/'+recorte+'.jpg';
export const DOC_PATH='pytu/foto-do-dia.json';
// Janela de um único dia: das 11:00 UTC mais recentes até agora. A passagem da manhã sai ~13–15 UTC, então
// a imagem mostra um só momento (sem emendas entre dias); onde não houve passagem fica a faixa cinza.
export const WINDOW_ANCHOR_UTC_HOUR=11;
export function collectionWindow(now){
 const anchor=new Date(now);anchor.setUTCHours(WINDOW_ANCHOR_UTC_HOUR,0,0,0);if(anchor.getTime()>now)anchor.setUTCDate(anchor.getUTCDate()-1);
 return {from:anchor.toISOString(),to:new Date(now).toISOString()};
}
export const GAP_RGB=[0.35,0.35,0.35]; // cinza médio uniforme: área sem passagem no período
export const CHECK_INTERVAL=3*HOUR;
export const STALE_HOURS=36;
// Limiares HEURÍSTICOS de AOD (550 nm, CAMS) para a conferência; precisam de calibração com casos reais de Manaus.
export const AOD_SMOKE_MIN=0.15; // fumaça densa/moderada com AOD abaixo disto é suspeita
export const AOD_CLEAR_MAX=0.8;  // "não visível" com AOD acima disto (e céu visível) é suspeito
export const ENUMS={
 fumaca:['densa','moderada','leve','nao_visivel','indeterminado'],
 nuvens:['poucas','parciais','muitas'],
 confianca:['alta','media','baixa']
};
export const ATTRIBUTION=year=>`Contém dados Copernicus Sentinel modificados [${year}], processados pelo Sentinel Hub (CDSE).`;
export const NOTICE='A imagem mostra a fumaça vista de cima, no momento em que o satélite passou; ela não mede o ar que se respira. Para isso, veja os sensores e a estação no mapa.';
export const GAP_NOTE='Faixas em cinza uniforme não tiveram passagem do satélite no período; não indicam fumaça nem nuvem.';
export const GEMINI_UNAVAILABLE='Descrição automática indisponível nesta atualização.';
const FORBIDDEN=['saude','perig','evit','recomend','risco','toxic','culpa','responsav','garimp','fazend','agro','pecuar','queimad','incendi','desmat','origem','causad','provocad','criminos','ilegal','respir','alerta'];

// --- Geometria ---
const R=6378137;
export function toMercator([lon,lat]){return [R*lon*Math.PI/180,R*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))];}
export function mercatorBox([w,s,e,n],width){
 const [x0,y0]=toMercator([w,s]),[x1,y1]=toMercator([e,n]);
 return {bbox:[x0,y0,x1,y1],width,height:Math.round(width*(y1-y0)/(x1-x0))};
}
// Cor verdadeira do exemplo oficial do CDSE (B08,B06,B04 com ganho 2,5). Com mosaicking TILE, cada pixel usa a
// primeira cena válida (ordem mostRecent): some o pontilhado nas bordas entre cenas. Pixel inválido dentro da
// faixa (saturação em nuvem brilhante, visto em teste real) fica branco, pois o ângulo solar (SZA) existe em
// toda a faixa; cinza médio só onde nenhuma passagem cobriu o pixel no período.
export const EVALSCRIPT=`//VERSION=3
function setup(){return {input:["B08","B06","B04","SZA","dataMask"],output:{bands:3},mosaicking:"ORBIT"};}
function evaluatePixel(samples){let swath=false;for(const s of samples){if(s.dataMask===1)return [2.5*s.B08,2.5*s.B06,2.5*s.B04];if(s.SZA>0)swath=true;}return swath?[1,1,1]:[${GAP_RGB}];}`;
export function processBody(recorte,from,to){
 const box=mercatorBox(RECORTES[recorte].bbox,RECORTES[recorte].width);
 return {input:{bounds:{bbox:box.bbox,properties:{crs:'http://www.opengis.net/def/crs/EPSG/0/3857'}},data:[{type:'sentinel-3-olci',dataFilter:{timeRange:{from,to},mosaickingOrder:'mostRecent'}}]},output:{width:box.width,height:box.height,responses:[{identifier:'default',format:{type:'image/jpeg'}}]},evalscript:EVALSCRIPT};
}
export function catalogBody(from,to,next){return {collections:['sentinel-3-olci'],bbox:RECORTES.amazonas.bbox,datetime:from+'/'+to,limit:100,fields:{include:['id','bbox','properties.datetime'],exclude:['geometry','assets','links']},...(next?{next}:{})};}

// --- Passagens ---
const intersects=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
export function summarizePasses(features){
 const items=(Array.isArray(features)?features:[]).map(f=>({id:String(f?.id??''),time:Date.parse(f?.properties?.datetime),bbox:f?.bbox})).filter(f=>Number.isFinite(f.time)).sort((a,b)=>a.time-b.time);
 if(!items.length)return null;
 const manaus=items.filter(f=>Array.isArray(f.bbox)&&f.bbox.length===4&&intersects(f.bbox,RECORTES.manaus.bbox)).at(-1);
 const satellites=[...new Set(items.map(f=>f.id.match(/^S3[AB]/)?.[0]).filter(Boolean))].sort();
 return {start:new Date(items[0].time).toISOString(),end:new Date(items.at(-1).time).toISOString(),manaus:manaus?new Date(manaus.time).toISOString():null,satellites,scenes:items.length};
}
export function isNewPass(state,passes){return !!passes&&(!state?.pass?.end||Date.parse(passes.end)>Date.parse(state.pass.end));}
export function manausHour(now){return new Date(now-4*HOUR).getUTCHours();}
export function collectionDue(state,now,force=false){
 const last=state?.lastCheck??0;
 if(force)return now-last>=10*60000; // cron: evita repetição imediata
 return now-last>=CHECK_INTERVAL&&manausHour(now)>=12;
}

// --- Validação da classificação ---
const normalize=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
export function validateDescription(text,confianca){
 if(typeof text!=='string')return null;
 const t=text.trim().replace(/\s+/g,' ');
 if(!t||t.length>280||/\d/.test(t)||confianca==='baixa')return null;
 if((t.match(/[.!?](\s|$)/g)??[]).length>2)return null;
 const n=normalize(t);if(FORBIDDEN.some(w=>n.includes(w)))return null;
 return t;
}
export function validateClassification(raw){
 if(!raw||typeof raw!=='object')return null;
 const pick=(v,list,fallback)=>list.includes(v)?v:fallback;
 const c={fumaca_regional:pick(raw.fumaca_regional,ENUMS.fumaca,'indeterminado'),fumaca_manaus:pick(raw.fumaca_manaus,ENUMS.fumaca,'indeterminado'),nuvens:pick(raw.nuvens,ENUMS.nuvens,'muitas'),confianca:pick(raw.confianca,ENUMS.confianca,'baixa')};
 return {...c,descricao:validateDescription(raw.descricao,c.confianca)};
}
// Conferência com o AOD do CAMS no horário da passagem sobre Manaus.
export function crossCheck(classification,aod){
 if(!classification)return {classification,conferencia:'sem_classificacao'};
 if(typeof aod!=='number'||!Number.isFinite(aod))return {classification,conferencia:'sem_aod'};
 const m=classification.fumaca_manaus;// Sem conclusão sobre Manaus, ou "não visível" sob muitas nuvens: o AOD não confirma nem contradiz a imagem.
 if(m==='indeterminado'||(m==='nao_visivel'&&classification.nuvens==='muitas'))return {classification,conferencia:'nao_aplicavel'};
 const conflict=(['densa','moderada'].includes(m)&&aod<AOD_SMOKE_MIN)||(m==='nao_visivel'&&classification.nuvens!=='muitas'&&aod>AOD_CLEAR_MAX);
 return conflict?{classification:{...classification,fumaca_manaus:'indeterminado',descricao:null},conferencia:'discordancia'}:{classification,conferencia:'coerente'};
}
export function aodAt(raw,iso){
 const t=raw?.hourly?.time,v=raw?.hourly?.aerosol_optical_depth,when=Date.parse(iso);
 if(!Array.isArray(t)||!Array.isArray(v)||t.length!==v.length||!Number.isFinite(when))return null;
 let best=null;
 t.forEach((s,i)=>{const d=Math.abs(s*1000-when);if(typeof v[i]==='number'&&Number.isFinite(v[i])&&v[i]>=0&&d<=90*60000&&(!best||d<best.d))best={d,value:v[i],time:new Date(s*1000).toISOString()};});
 return best?{value:best.value,time:best.time}:null;
}

// --- Legenda por frases fixas ---
export function manausTime(iso){
 const d=new Date(Date.parse(iso)-4*HOUR),p=n=>String(n).padStart(2,'0');
 return {date:p(d.getUTCDate())+'/'+p(d.getUTCMonth()+1),time:p(d.getUTCHours())+'h'+p(d.getUTCMinutes())};
}
const REGIONAL={densa:'Há fumaça densa visível sobre parte do Amazonas.',moderada:'Há fumaça moderada visível sobre parte do Amazonas.',leve:'Há fumaça leve visível em áreas do Amazonas.',nao_visivel:'Não há fumaça visível na imagem do Amazonas, nas áreas em que as nuvens permitem ver a superfície.',indeterminado:'Não foi possível identificar com segurança se há fumaça na imagem do Amazonas.'};
const MANAUS={densa:'Sobre Manaus e arredores, há fumaça densa visível.',moderada:'Sobre Manaus e arredores, há fumaça moderada visível.',leve:'Sobre Manaus e arredores, há fumaça leve visível.',nao_visivel:'Sobre Manaus e arredores, não há fumaça visível nas áreas sem nuvens.',indeterminado:'Sobre Manaus e arredores, não foi possível identificar com segurança se há fumaça.'};
const CLOUDS={poucas:'Há poucas nuvens nas imagens.',parciais:'Nuvens cobrem parte das imagens e podem esconder fumaça.',muitas:'Muitas nuvens cobrem as imagens; a fumaça pode estar escondida.'};
export const DISAGREEMENT='A leitura da imagem sobre Manaus não combinou com a estimativa de partículas do modelo CAMS para o horário da passagem. Por isso, a situação sobre Manaus aparece como indeterminada.';
export function timeSentence(pass){
 const a=manausTime(pass.start),b=manausTime(pass.end);
 return pass.start===pass.end?`Passagem do Sentinel-3 em ${a.date} às ${a.time} (horário de Manaus).`:`Composição de passagens do Sentinel-3 entre ${a.date} às ${a.time} e ${b.date} às ${b.time} (horário de Manaus).`;
}
export function buildCaption({pass,classification,conferencia}){
 const lines=[timeSentence(pass),GAP_NOTE];
 if(!classification)lines.push(GEMINI_UNAVAILABLE);
 else{
  lines.push(REGIONAL[classification.fumaca_regional],MANAUS[classification.fumaca_manaus],CLOUDS[classification.nuvens]);
  if(conferencia==='discordancia')lines.push(DISAGREEMENT);
  if(classification.descricao)lines.push(classification.descricao);
 }
 lines.push(NOTICE);return lines;
}
export function altText(recorte,pass){const a=manausTime(pass.end);return `Imagem de satélite Sentinel-3 em cor verdadeira de ${RECORTES[recorte].label}, vista de cima, composta com a passagem mais recente em ${a.date} às ${a.time} (horário de Manaus). Faixas em cinza uniforme não tiveram passagem do satélite no período.`;}

// --- Visão pública ---
export function fotoView(state,now=Date.now(),configured=true){
 const base={configured,available:false,error:state?.error??null,lastCheck:state?.lastCheck?new Date(state.lastCheck).toISOString():null};
 if(!configured||!state?.pass||!state?.images)return base;
 const ageHours=(now-Date.parse(state.pass.end))/HOUR;
 const images=Object.fromEntries(Object.keys(RECORTES).filter(k=>state.images[k]).map(k=>{const b=state.images[k].bbox??RECORTES[k].bbox;return [k,{label:RECORTES[k].label,bounds:[[b[1],b[0]],[b[3],b[2]]],url:'/api/foto-imagem?recorte='+k+'&v='+state.version,width:state.images[k].width,height:state.images[k].height,bytes:state.images[k].bytes,alt:altText(k,state.pass)}];}));
 const c=state.classification;
 return {...base,available:Object.keys(images).length===2,pass:{...state.pass,startManaus:manausTime(state.pass.start),endManaus:manausTime(state.pass.end),manausManaus:state.pass.manaus?manausTime(state.pass.manaus):null},images,classification:c?{fumaca_regional:c.fumaca_regional,fumaca_manaus:c.fumaca_manaus,nuvens:c.nuvens,confianca:c.confianca}:null,classifier:{model:'gemini-2.5-flash',status:c?'ok':'indisponivel'},conferencia:{status:state.conferencia,aod:state.aod?.value??null,aodTime:state.aod?.time??null,source:'CAMS Global via Open-Meteo (AOD 550 nm)',note:'Limiares heurísticos, ainda não calibrados.'},caption:state.caption,attribution:ATTRIBUTION(new Date(state.pass.end).getUTCFullYear()),stale:ageHours>STALE_HOURS,ageHours:Math.round(ageHours),source:'Copernicus Sentinel-3 OLCI (~300 m) · Sentinel Hub (CDSE)'};
}
// Resumo para o agente: sem imagem, sem URLs.
export function agentSummary(view){
 if(!view?.available)return {disponivel:false,configurada:!!view?.configured};
 return {disponivel:true,fonte:'Copernicus Sentinel-3',significado:'Fumaça visível de cima no horário da passagem; não é qualidade do ar.',passagensManaus:{inicio:view.pass.startManaus,fim:view.pass.endManaus,sobreManaus:view.pass.manausManaus},categorias:view.classification,classificacaoDisponivel:!!view.classification,conferenciaCAMS:view.conferencia.status,desatualizada:view.stale,idadeHoras:view.ageHours,legenda:view.caption};
}

// --- Coleta ---
const ERRORS={catalog:'Não foi possível consultar as passagens do Sentinel-3 nesta verificação.',empty:'Nenhuma passagem do Sentinel-3 encontrada no período consultado.',process:'Não foi possível gerar as imagens do Sentinel-3 nesta verificação.',auth:'Credenciais Copernicus recusadas pelo serviço.',storage:'Não foi possível gravar as imagens no armazenamento nesta verificação.'};
export function createFotoCollector({read,write,readImage,writeImage,request=fetch,now=Date.now,env=process.env}){
 let token=null,pending=null;
 const configured=()=>!!(env.CDSE_CLIENT_ID&&env.CDSE_CLIENT_SECRET);
 async function getToken(){
  if(token&&token.until>now())return token.value;
  const r=await request(TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:env.CDSE_CLIENT_ID,client_secret:env.CDSE_CLIENT_SECRET}),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Object.assign(Error('auth'),{code:'auth'});
  const j=await r.json();if(typeof j.access_token!=='string')throw Object.assign(Error('auth'),{code:'auth'});
  token={value:j.access_token,until:now()+Math.max(60,(j.expires_in??300)-60)*1000};return token.value;
 }
 async function catalog(from,to){
  const features=[];let next;
  for(let page=0;page<5;page++){
   const r=await request(CATALOG_URL,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await getToken()},body:JSON.stringify(catalogBody(from,to,next)),signal:AbortSignal.timeout(25000)});
   if(!r.ok)throw Object.assign(Error('catalog'),{code:r.status===401||r.status===403?'auth':'catalog'});
   const j=await r.json();if(!Array.isArray(j.features))throw Object.assign(Error('catalog'),{code:'catalog'});
   features.push(...j.features);next=j.context?.next;if(!next)break;
  }
  return features;
 }
 async function image(recorte,from,to){
  const r=await request(PROCESS_URL,{method:'POST',headers:{'Content-Type':'application/json',Accept:'image/jpeg',Authorization:'Bearer '+await getToken()},body:JSON.stringify(processBody(recorte,from,to)),signal:AbortSignal.timeout(60000)});
  if(!r.ok||!(r.headers.get('content-type')??'').startsWith('image/jpeg'))throw Object.assign(Error('process'),{code:'process'});
  const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length<1000||bytes[0]!==0xff||bytes[1]!==0xd8)throw Object.assign(Error('process'),{code:'process'});
  const box=mercatorBox(RECORTES[recorte].bbox,RECORTES[recorte].width);return {bytes,width:box.width,height:box.height};
 }
 async function collect(force){
  if(!configured())return fotoView(null,now(),false);
  const old=await read(),state=old?.value??{},start=now();
  if(!collectionDue(state,start,force))return fotoView(state,start);
  let lease;try{lease=await write({...state,lastCheck:start},old?.etag);}catch(e){if(!(e instanceof DocumentConflict))throw e;return fotoView((await read())?.value??{},now());}
  let updated={...state,lastCheck:start};
  try{
   const {from,to}=collectionWindow(start);
   const passes=summarizePasses(await catalog(from,to));
   if(!passes){updated.error=ERRORS.empty;}
   else if(!isNewPass(state,passes)){updated.error=null;}
   else{
    const [amazonas,manaus]=await Promise.all([image('amazonas',from,to),image('manaus',from,to)]);
    const [classification,aodRaw]=await Promise.all([classify(amazonas.bytes,manaus.bytes,{request,env}).catch(()=>{console.error('PYTU: Gemini indisponível para a foto do dia');return null;}),passes.manaus?request(AOD_URL,{signal:AbortSignal.timeout(20000)}).then(r=>r.ok?r.json():null).catch(()=>null):null]);
    const aod=passes.manaus?aodAt(aodRaw,passes.manaus):null;
    const checked=crossCheck(classification,aod?.value);
    try{await writeImage(IMAGE_PATH('amazonas'),amazonas.bytes);await writeImage(IMAGE_PATH('manaus'),manaus.bytes);}catch(e){console.error('PYTU: foto do dia, armazenamento:',/HTTP \d{3}/.exec(e.message)?.[0]??e.name);throw Object.assign(Error('storage'),{code:'storage'});}
    updated={...updated,pass:passes,version:Date.parse(passes.end).toString(36),images:{amazonas:{width:amazonas.width,height:amazonas.height,bytes:amazonas.bytes.length,bbox:RECORTES.amazonas.bbox},manaus:{width:manaus.width,height:manaus.height,bytes:manaus.bytes.length,bbox:RECORTES.manaus.bbox}},classification:checked.classification,conferencia:checked.conferencia,aod,caption:buildCaption({pass:passes,...checked}),collectedAt:new Date(now()).toISOString(),error:null};
   }
  }catch(e){updated.error=ERRORS[e.code]??ERRORS.process;console.error('PYTU: foto do dia',e.code??e.name);}
  await write(updated,lease.etag);
  return fotoView(updated,now());
 }
 const run=(force=false)=>pending??(pending=collect(force).finally(()=>{pending=null;}));
 return {collect:run,view:async()=>configured()?fotoView((await read())?.value??null,now()):fotoView(null,now(),false),configured};
}

// --- Gemini ---
export const PROMPT=`Você recebe duas imagens de satélite Sentinel-3 em cor verdadeira, projetadas em Web Mercator. Imagem 1: estado do Amazonas (recorte amplo). Imagem 2: Manaus e arredores (recorte próximo, a cidade fica no centro, junto ao encontro dos rios). Faixas de cinza perfeitamente uniforme, sem textura e com bordas retas e inclinadas, são áreas sem passagem do satélite: ignore-as; NÃO são fumaça nem nuvem.
Classifique SOMENTE o que é visível:
- Fumaça: véu difuso cinza-azulado, cinza-amarelado ou marrom, semitransparente, que deixa a superfície (floresta, rios) aparecer borrada, sem bordas nítidas, às vezes em faixas alongadas.
- Nuvem: branca e brilhante, opaca, com bordas definidas, textura em flocos, torres ou camadas, e frequentemente com sombras.
- Neblina, reflexo do sol na água e rios barrentos NÃO são fumaça.
fumaca_regional refere-se à imagem 1; fumaca_manaus à imagem 2. nuvens resume as duas imagens. Se houver dúvida entre fumaça e nuvem, ou se nuvens esconderem a área, responda indeterminado. Não adivinhe.
descricao: 1 ou 2 frases curtas em português, apenas sobre onde a fumaça ou as nuvens aparecem, usando direções (norte, sul, leste, oeste, centro). Não use números, não indique causas ou origem, não fale de saúde nem faça recomendações.`;
export const RESPONSE_SCHEMA={type:'OBJECT',properties:{fumaca_regional:{type:'STRING',enum:ENUMS.fumaca},fumaca_manaus:{type:'STRING',enum:ENUMS.fumaca},nuvens:{type:'STRING',enum:ENUMS.nuvens},confianca:{type:'STRING',enum:ENUMS.confianca},descricao:{type:'STRING'}},required:['fumaca_regional','fumaca_manaus','nuvens','confianca','descricao'],propertyOrdering:['fumaca_regional','fumaca_manaus','nuvens','confianca','descricao']};
export function geminiBody(amazonasB64,manausB64){return {contents:[{role:'user',parts:[{text:PROMPT},{text:'Imagem 1: Amazonas'},{inlineData:{mimeType:'image/jpeg',data:amazonasB64}},{text:'Imagem 2: Manaus'},{inlineData:{mimeType:'image/jpeg',data:manausB64}}]}],generationConfig:{temperature:0,maxOutputTokens:400,responseMimeType:'application/json',responseSchema:RESPONSE_SCHEMA,thinkingConfig:{thinkingBudget:0}}};}
export function parseGemini(result){
 const candidate=result?.candidates?.[0];if(candidate?.finishReason!=='STOP')return null;
 const text=(candidate.content?.parts??[]).filter(p=>typeof p.text==='string'&&!p.thought).map(p=>p.text).join('');
 try{return validateClassification(JSON.parse(text));}catch{return null;}
}
export async function classify(amazonas,manaus,{request=fetch,env=process.env}={}){
 const key=env.GEMINI_API_KEY||env.GOOGLE_API_KEY;if(!key)return null;
 const body=JSON.stringify(geminiBody(amazonas.toString('base64'),manaus.toString('base64')));
 // Uma consulta por passagem; só repete uma vez se o serviço travar ou responder 429/5xx (observado em testes reais).
 for(let attempt=0;;attempt++){
  let r;
  try{r=await request(GEMINI_URL,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body,signal:AbortSignal.timeout(25000)});}
  catch(e){if(attempt===0&&e.name==='TimeoutError')continue;throw e;}
  if(!r.ok){if(attempt===0&&(r.status===429||r.status>=500))continue;throw Error('Gemini HTTP '+r.status);}
  const parsed=parseGemini(await r.json());if(!parsed)throw Error('Gemini sem JSON válido');return parsed;
 }
}
export const RECORTE_PATTERN=/^(amazonas|manaus)$/;
export function parseRecorte(value){return typeof value==='string'&&RECORTE_PATTERN.test(value)?value:null;}
