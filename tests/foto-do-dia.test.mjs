import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DocumentConflict} from '../document-store.mjs';
import {toMercator,mercatorBox,processBody,catalogBody,summarizePasses,isNewPass,collectionDue,validateClassification,validateDescription,crossCheck,aodAt,buildCaption,manausTime,timeSentence,NOTICE,GAP_NOTE,collectionWindow,AOD_SMOKE_MIN,AOD_CLEAR_MAX,createFotoCollector,fotoView,agentSummary,agentCategories,parseGemini,geminiBody,parseRecorte,PROCESS_URL,CATALOG_URL,TOKEN_URL,GEMINI_URL,RECORTES,ATTRIBUTION} from '../foto-do-dia.mjs';
import {supabaseObjectUrl} from '../media-store.mjs';
import handler from '../api/index.mjs';
const fixture=name=>readFile(new URL('./fixtures/'+name,import.meta.url),'utf8').then(JSON.parse);
const catalog=await fixture('cdse-catalog-real.json');
const gemini=await fixture('gemini-foto-real.json');
const HOUR=3600000;
const valid={fumaca_regional:'moderada',fumaca_manaus:'leve',nuvens:'parciais',confianca:'alta',descricao:'Véu de fumaça no sul do estado, com nuvens a oeste.'};

test('enums: valores fora da lista viram indeterminado, muitas ou baixa',()=>{
 assert.deepEqual(validateClassification({fumaca_regional:'intensa',fumaca_manaus:42,nuvens:'nenhuma',confianca:'altissima',descricao:'Fumaça ao sul.'}),{fumaca_regional:'indeterminado',fumaca_manaus:'indeterminado',nuvens:'muitas',confianca:'baixa',descricao:null});
 assert.equal(validateClassification(null),null);
 assert.deepEqual(validateClassification(valid),valid);
});
test('descrição: dígitos, tamanho, termos proibidos e confiança baixa são descartados',()=>{
 assert.equal(validateDescription('Fumaça em 3 áreas ao sul.','alta'),null);
 assert.equal(validateDescription('a'.repeat(281),'alta'),null);
 for(const t of ['Fumaça ao sul, evite sair.','Há risco ao norte.','Fumaça de garimpo a leste.','Fumaça vinda de fazendas.','Fumaça tóxica ao sul.','O agronegócio é responsável.','Faz mal à saúde.'])assert.equal(validateDescription(t,'alta'),null,t);
 assert.equal(validateDescription('Fumaça ao sul.','baixa'),null);
 assert.equal(validateDescription('Um. Dois. Três.','alta'),null);
 assert.equal(validateDescription('  Fumaça   ao sul.  ','media'),'Fumaça ao sul.');
});
test('conferência CAMS: coerente, discordância nos dois sentidos e sem AOD',()=>{
 const c=validateClassification({...valid,fumaca_manaus:'densa'});
 assert.equal(crossCheck(c,0.9).conferencia,'coerente');
 const low=crossCheck(c,AOD_SMOKE_MIN-0.01);assert.equal(low.conferencia,'discordancia');assert.equal(low.classification.fumaca_manaus,'indeterminado');assert.equal(low.classification.descricao,null);assert.equal(low.classification.fumaca_regional,'moderada');
 const clear=validateClassification({...valid,fumaca_manaus:'nao_visivel',nuvens:'poucas'});
 assert.equal(crossCheck(clear,AOD_CLEAR_MAX+0.1).conferencia,'discordancia');
 assert.equal(crossCheck({...clear,nuvens:'muitas'},AOD_CLEAR_MAX+0.1).conferencia,'nao_aplicavel');
 assert.equal(crossCheck(clear,0.3).conferencia,'coerente');
 assert.equal(crossCheck(c,null).conferencia,'sem_aod');assert.equal(crossCheck(c,null).classification,c);
 assert.equal(crossCheck(null,0.5).conferencia,'sem_classificacao');
 assert.equal(crossCheck({...c,fumaca_manaus:'indeterminado'},1.5).conferencia,'nao_aplicavel');
});
test('AOD: usa a hora mais próxima da passagem, dentro de 90 minutos',()=>{
 const t0=Date.parse('2026-11-27T14:00:00Z')/1000;const raw={hourly:{time:[t0-3600,t0,t0+3600],aerosol_optical_depth:[0.2,0.35,null]}};
 assert.deepEqual(aodAt(raw,'2026-11-27T14:20:00Z'),{value:0.35,time:'2026-11-27T14:00:00.000Z'});
 assert.equal(aodAt(raw,'2026-11-27T20:00:00Z'),null);assert.equal(aodAt({},'2026-11-27T14:00:00Z'),null);
});
test('legenda: só horário (America/Manaus) e aviso, sem o resultado da classificação',()=>{
 assert.deepEqual(manausTime('2026-11-27T14:05:00Z'),{date:'27/11',time:'10h05'});
 assert.deepEqual(manausTime('2026-11-28T02:30:00Z'),{date:'27/11',time:'22h30'}); // vira o dia em UTC, não em Manaus
 const pass={start:'2026-11-26T13:40:00Z',end:'2026-11-27T14:05:00Z'};
 assert.equal(timeSentence(pass),'Imagem do Sentinel-3 entre 26/11 às 09h40 e 27/11 às 10h05 (horário de Manaus).');
 assert.equal(timeSentence({start:'2026-11-28T13:32:00Z',end:'2026-11-28T14:37:00Z'}),'Imagem do Sentinel-3 de 28/11, entre 09h32 e 10h37 (horário de Manaus).');
 const expected=[timeSentence(pass),NOTICE];
 const disagree=crossCheck(validateClassification({...valid,fumaca_manaus:'densa'}),0.05);
 assert.deepEqual(buildCaption({pass,...disagree}),expected);
 assert.deepEqual(buildCaption({pass,classification:validateClassification(valid),conferencia:'coerente'}),expected);
 assert.deepEqual(buildCaption({pass,classification:{fumaca_regional:'nao_visivel',fumaca_manaus:'nao_visivel',nuvens:'muitas',confianca:'alta'},conferencia:'nao_aplicavel'}),expected);
 assert.deepEqual(buildCaption({pass,classification:null,conferencia:'sem_classificacao'}),expected);
 assert(!expected.includes(GAP_NOTE));
 assert.equal(ATTRIBUTION(2026),'Contém dados Copernicus Sentinel modificados [2026], processados pelo Sentinel Hub (CDSE).');
});
test('EPSG:3857: conversão do bbox e corpo do Process API',()=>{
 {const [x0,y0]=toMercator([0,0]);assert(Math.abs(x0)<1e-6&&Math.abs(y0)<1e-6);}
 const [x,y]=toMercator([-60,-3]);assert(Math.abs(x+6679169.45)<1);assert(Math.abs(y+334111.17)<1);
 const box=mercatorBox(RECORTES.amazonas.bbox,RECORTES.amazonas.width);assert.equal(box.width,1450);assert(box.height>1000&&box.height<1050,String(box.height));
 {const b=RECORTES.amazonas.bbox;assert(b[0]<-73.8&&b[2]>-56.1&&b[1]<-9.82&&b[3]>2.25,'recorte contém o estado com margem');}
 {const mb=mercatorBox(RECORTES.amazonas.bbox,RECORTES.amazonas.width);assert((mb.bbox[2]-mb.bbox[0])/mb.width<=1500,'pixel acima do limite de 1500 m do S3 OLCI');}
 const body=processBody('manaus','2026-11-26T12:00:00.000Z','2026-11-27T18:00:00.000Z');
 assert.equal(body.input.bounds.properties.crs,'http://www.opengis.net/def/crs/EPSG/0/3857');
 assert.deepEqual(body.input.bounds.bbox,mercatorBox(RECORTES.manaus.bbox,1000).bbox);
 assert.equal(body.input.data[0].type,'sentinel-3-olci');assert.equal(body.input.data[0].dataFilter.mosaickingOrder,'mostRecent');
 assert.deepEqual(body.input.data[0].dataFilter.timeRange,{from:'2026-11-26T12:00:00.000Z',to:'2026-11-27T18:00:00.000Z'});
 assert.equal(body.output.width,1000);assert.equal(body.output.responses[0].format.type,'image/jpeg');
 for(const b of ['B08','B06','B04','SZA','dataMask','2.5','[0.35,0.35,0.35]','mosaicking:"ORBIT"'])assert(body.evalscript.includes(b),b);
 assert.deepEqual(catalogBody('a','b').collections,['sentinel-3-olci']);
});
test('Catalog real: resumo das passagens e decisão de passagem nova',()=>{
 const passes=summarizePasses(catalog.response.features);
 assert(passes);assert(Date.parse(passes.start)<=Date.parse(passes.end));assert(passes.satellites.every(s=>/^S3[AB]$/.test(s)));
 assert(passes.manaus===null||Date.parse(passes.manaus)<=Date.parse(passes.end));
 assert.equal(isNewPass({},passes),true);assert.equal(isNewPass({pass:{end:passes.end}},passes),false);
 assert.equal(isNewPass({pass:{end:new Date(Date.parse(passes.end)-HOUR).toISOString()}},passes),true);
 assert.equal(summarizePasses([]),null);assert.equal(isNewPass({},null),false);
});
test('disparo por acesso: só após 3 h e depois das 12h em Manaus; cron só evita repetição imediata',()=>{
 const noon=Date.parse('2026-11-27T16:30:00Z'),morning=Date.parse('2026-11-27T14:00:00Z');
 assert.equal(collectionDue({},noon),true);assert.equal(collectionDue({},morning),false);
 assert.equal(collectionDue({lastCheck:noon-2*HOUR},noon),false);assert.equal(collectionDue({lastCheck:noon-3*HOUR},noon),true);
 assert.equal(collectionDue({lastCheck:noon-60000},noon,true),false);assert.equal(collectionDue({lastCheck:morning},noon,true),true);
});
test('Gemini real: JSON com enums é validado; resposta incompleta vira indisponível',()=>{
 const parsed=parseGemini(gemini.response);assert(parsed);
 for(const k of ['fumaca_regional','fumaca_manaus'])assert(['densa','moderada','leve','nao_visivel','indeterminado'].includes(parsed[k]));
 assert.equal(parseGemini({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'{}'}]}}]}),null);
 assert.equal(parseGemini({candidates:[{finishReason:'STOP',content:{parts:[{text:'não é json'}]}}]}),null);
 const body=geminiBody('AAA','BBB');assert.equal(body.generationConfig.responseMimeType,'application/json');assert.deepEqual(body.generationConfig.responseSchema.properties.nuvens.enum,['poucas','parciais','muitas']);assert.equal(body.generationConfig.thinkingConfig.thinkingBudget,0);
});

function memory(initial=null){
 let doc=initial?{value:initial,etag:'0'}:null,n=0;const images={};
 return {images,get doc(){return doc;},read:async()=>doc&&structuredClone(doc),write:async(value,etag)=>{if((doc?.etag??undefined)!==etag)throw new DocumentConflict();doc={value:structuredClone(value),etag:String(++n)};return {etag:doc.etag};},writeImage:async(p,b)=>{images[p]=b;},readImage:async p=>images[p]?{bytes:images[p]}:null};
}
const jpeg=Buffer.concat([Buffer.from([0xff,0xd8]),Buffer.alloc(5000)]);
function fakeApi({geminiOk=true,aod=0.4}={}){
 const calls=[];
 const request=async(url,opts={})=>{
  const u=String(url);calls.push(u);
  if(u===TOKEN_URL)return Response.json({access_token:'t',expires_in:600});
  if(u===CATALOG_URL)return Response.json(catalog.response);
  if(u===PROCESS_URL)return new Response(jpeg,{headers:{'content-type':'image/jpeg'}});
  if(u===GEMINI_URL)return geminiOk?Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({...valid,fumaca_manaus:'densa'})}]}}]}):new Response('x',{status:500});
  if(u.startsWith('https://air-quality-api.open-meteo.com/')){const passes=summarizePasses(catalog.response.features);const t=Math.round(Date.parse(passes.manaus??passes.end)/HOUR)*3600;return Response.json({hourly:{time:[t],aerosol_optical_depth:[aod]}});}
  throw Error('unexpected '+u);
 };
 return {calls,request};
}
const after=()=>Date.parse(summarizePasses(catalog.response.features).end)+3*HOUR;
test('sem credenciais: não consulta nada e não aparece',async()=>{
 const m=memory(),api=fakeApi();
 const c=createFotoCollector({...m,request:api.request,env:{},now:after});
 const view=await c.collect(true);assert.equal(view.configured,false);assert.equal(view.available,false);assert.equal(api.calls.length,0);assert.equal(m.doc,null);
 assert.deepEqual(agentSummary(view),{disponivel:false,configurada:false});
});
const env={CDSE_CLIENT_ID:'id',CDSE_CLIENT_SECRET:'secret',GEMINI_API_KEY:'g'};
test('coleta: passagem nova gera imagens, legenda e uma consulta Gemini; repetida não refaz',async()=>{
 const m=memory(),api=fakeApi({aod:0.05});let now=after();
 const c=createFotoCollector({...m,request:api.request,env,now:()=>now});
 const view=await c.collect(true);
 assert.equal(view.available,true);assert.deepEqual(Object.keys(m.images).sort(),['pytu/foto-do-dia/amazonas.jpg','pytu/foto-do-dia/manaus.jpg']);
 assert.equal(view.conferencia.status,summarizePasses(catalog.response.features).manaus?'discordancia':'sem_aod');
 assert.equal(view.caption.at(-1),NOTICE);assert.equal(api.calls.filter(u=>u===GEMINI_URL).length,1);
 assert(!JSON.stringify(view).includes('secret'));assert.equal(view.images.amazonas.url.startsWith('/api/foto-imagem?recorte=amazonas&v='),true);
 now+=4*HOUR;await c.collect(true);
 assert.equal(api.calls.filter(u=>u===GEMINI_URL).length,1);assert.equal(api.calls.filter(u=>u===PROCESS_URL).length,2);
});
test('coleta: Gemini falhando publica a imagem com legenda de indisponível',async()=>{
 const m=memory(),api=fakeApi({geminiOk:false});
 const view=await createFotoCollector({...m,request:api.request,env,now:after}).collect(true);
 assert.equal(view.available,true);assert.equal(view.classification,null);assert.equal(view.caption.at(-1),NOTICE);assert.equal(agentSummary(view).classificacaoDisponivel,false);
});
test('coleta: falha ao gravar imagem não publica a passagem e informa armazenamento',async()=>{
 const m=memory(),api=fakeApi();
 const view=await createFotoCollector({...m,writeImage:async()=>{throw Error('bucket ausente');},request:api.request,env,now:after}).collect(true);
 assert.equal(view.available,false);assert.match(view.error,/armazenamento/);assert.equal(m.doc.value.pass,undefined);
});
test('coleta: lease ocupado por outra instância não consulta o CDSE',async()=>{
 const m=memory({lastCheck:0}),api=fakeApi();
 const c=createFotoCollector({...m,read:async()=>({value:{lastCheck:0},etag:'antigo'}),request:api.request,env,now:after});
 await c.collect(true);assert.equal(api.calls.length,0);
});
test('visão: imagem com mais de 36 h é marcada como desatualizada',()=>{
 const state={pass:{start:'2026-11-25T13:00:00Z',end:'2026-11-25T14:00:00Z',manaus:null,satellites:['S3A']},version:'x',images:{amazonas:{width:1,height:1,bytes:1},manaus:{width:1,height:1,bytes:1}},classification:null,conferencia:'sem_classificacao',caption:[NOTICE]};
 assert.equal(fotoView(state,Date.parse('2026-11-26T12:00:00Z')).stale,false);assert.equal(fotoView(state,Date.parse('2026-11-27T03:00:00Z')).stale,true);
});
test('rota de imagem: recorte inválido é recusado antes de ler o armazenamento',async()=>{
 assert.equal(parseRecorte('manaus'),'manaus');for(const v of ['','../evidence','Manaus','amazonas.jpg',null])assert.equal(parseRecorte(v),null);
 for(const q of ['recorte=../../pytu/evidence','recorte=para','','recorte=manaus&v=../x']){
  let status;const res={writeHead:s=>{status=s;},end:()=>{}};
  await handler({url:'/api/foto-imagem?route=foto-imagem&'+q,method:'GET',headers:{}},res);assert.equal(status,400,q);
 }
 assert.throws(()=>supabaseObjectUrl('https://x.supabase.co','../segredo'));
});
test('janela de um único dia, desde as 11:00 UTC mais recentes: cron e coleta tardia usam as mesmas passagens',()=>{
 assert.deepEqual(collectionWindow(Date.parse('2026-11-28T17:30:00Z')),{from:'2026-11-28T11:00:00.000Z',to:'2026-11-28T17:30:00.000Z'});
 assert.equal(collectionWindow(Date.parse('2026-11-28T20:37:00Z')).from,'2026-11-28T11:00:00.000Z');
 assert.equal(collectionWindow(Date.parse('2026-11-28T11:00:00Z')).from,'2026-11-28T11:00:00.000Z');
 assert.equal(collectionWindow(Date.parse('2026-11-28T09:00:00Z')).from,'2026-11-27T11:00:00.000Z');
});
test('coleta envia a janela ancorada ao Catalog e ao Process API',async()=>{
 const m=memory(),bodies=[];const api=fakeApi();const request=async(u,o={})=>{if(String(u)===CATALOG_URL||String(u)===PROCESS_URL)bodies.push(JSON.parse(o.body));return api.request(u,o);};
 const now=Date.parse('2026-11-28T17:30:00Z');await createFotoCollector({...m,request,env,now:()=>now}).collect(true);
 assert.equal(bodies[0].datetime,'2026-11-28T11:00:00.000Z/2026-11-28T17:30:00.000Z');
 assert.deepEqual(bodies[1].input.data[0].dataFilter.timeRange,{from:'2026-11-28T11:00:00.000Z',to:'2026-11-28T17:30:00.000Z'});
});
test('contorno do IBGE: arquivo pequeno, válido e dentro do recorte do Amazonas',async()=>{
 const raw=await readFile(new URL('../dist/amazonas-contorno.json',import.meta.url),'utf8');assert(raw.length<20000);
 const j=JSON.parse(raw);assert.match(j.properties.fonte,/IBGE/);const g=j.features[0].geometry;assert.equal(g.type,'Polygon');
 const b=RECORTES.amazonas.bbox;for(const [lon,lat] of g.coordinates.flat())assert(lon>b[0]&&lon<b[2]&&lat>b[1]&&lat<b[3]);
});
test('contorno do município de Manaus (IBGE): arquivo pequeno e inteiro dentro do recorte de Manaus',async()=>{
 const j=JSON.parse(await readFile(new URL('../dist/manaus-contorno.json',import.meta.url),'utf8'));assert.match(j.properties.fonte,/IBGE/);assert.equal(j.features[0].properties.codarea,'1302603');
 const b=RECORTES.manaus.bbox;for(const [lon,lat] of j.features[0].geometry.coordinates.flat())assert(lon>b[0]&&lon<b[2]&&lat>b[1]&&lat<b[3]);
 const mb=mercatorBox(b,RECORTES.manaus.width);assert((mb.bbox[2]-mb.bbox[0])/mb.width<=1500);
});
test('visão usa o recorte gravado com cada imagem, não o recorte atual do código',async()=>{
 const m=memory(),api=fakeApi();const view=await createFotoCollector({...m,request:api.request,env,now:after}).collect(true);
 assert.deepEqual(m.doc.value.images.manaus.bbox,RECORTES.manaus.bbox);assert.deepEqual(view.images.manaus.bounds,[[RECORTES.manaus.bbox[1],RECORTES.manaus.bbox[0]],[RECORTES.manaus.bbox[3],RECORTES.manaus.bbox[2]]]);
 const old={...m.doc.value,images:{...m.doc.value.images,manaus:{...m.doc.value.images.manaus,bbox:[-61.2,-4.2,-59,-2.2]}}};
 assert.deepEqual(fotoView(old,after()).images.manaus.bounds,[[-4.2,-61.2],[-2.2,-59]]);
});
test('agente: com muitas nuvens, não visível vira indeterminado (nuvens impedem avaliar)',()=>{
 const cloudy={fumaca_regional:'nao_visivel',fumaca_manaus:'nao_visivel',nuvens:'muitas',confianca:'alta'};
 assert.deepEqual(agentCategories(cloudy),{categorias:{...cloudy,fumaca_regional:'indeterminado',fumaca_manaus:'indeterminado'},nuvensImpedemAvaliar:true});
 const smoke={...cloudy,fumaca_regional:'densa'};
 assert.deepEqual(agentCategories(smoke).categorias,{...smoke,fumaca_manaus:'indeterminado'});
 const clear={...cloudy,nuvens:'poucas'};
 assert.deepEqual(agentCategories(clear),{categorias:clear,nuvensImpedemAvaliar:false});
 assert.deepEqual(agentCategories(null),{categorias:null,nuvensImpedemAvaliar:false});
});
