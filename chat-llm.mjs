// Modelo do chat (Agente Amazônia): Qwen3.8 27B pela API da Groq, compatível com OpenAI.
// A Foto do dia continua no Gemini (foto-do-dia.mjs); assim a cota gratuita do Gemini fica reservada para a foto.
export const CHAT_MODEL='qwen/qwen3.8-27b';
export const CHAT_LABEL='Qwen3.8 27B (Groq)';
export const CHAT_URL='https://api.groq.com/openai/v1/chat/completions';
export const CHAT_KEY_ENV='GROQ_API_KEY';
// O plano gratuito da Groq limita a entrada a ~7 mil tokens por minuto; o contexto ocupa ~6,3 mil, então o histórico é curto.
export const CHAT_HISTORY=4,CHAT_HISTORY_CHARS=600;
// O histórico de leituras do MonitorAr não é usado nas respostas e ocupa ~12 mil caracteres; fica fora do contexto.
export function chatFacts(facts){return facts.monitorar?{...facts,monitorar:{...facts.monitorar,history:undefined}}:facts;}
export function chatBody(system,history,question){
 return {model:CHAT_MODEL,temperature:0.2,max_completion_tokens:1800,reasoning_effort:'none',messages:[{role:'system',content:system},...history.map(m=>({role:m.role==='assistant'?'assistant':'user',content:m.content})),{role:'user',content:question}]};
}
export function chatRequest(key,body){return fetch(CHAT_URL,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body),signal:AbortSignal.timeout(55000)});}
// Devolve o texto da resposta ou null se ela veio vazia ou cortada.
export function parseChat(result){
 const c=result?.choices?.[0];if(!c||c.finish_reason!=='stop')return null;
 const text=typeof c.message?.content==='string'?c.message.content.replace(/<think>[\s\S]*?<\/think>/g,'').trim():'';
 return text||null;
}
export const CHAT_BUSY='O modelo gratuito do chat atingiu o limite por minuto. Aguarde um minuto e pergunte de novo.';
