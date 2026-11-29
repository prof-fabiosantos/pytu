import test from 'node:test';
import assert from 'node:assert/strict';
import {CHAT_MODEL,CHAT_URL,CHAT_KEY_ENV,CHAT_HISTORY,chatFacts,chatBody,parseChat} from '../chat-llm.mjs';

test('chat usa Qwen pela Groq com a chave GROQ_API_KEY',()=>{
 assert.equal(CHAT_MODEL,'qwen/qwen3.8-27b');assert.equal(CHAT_URL,'https://api.groq.com/openai/v1/chat/completions');assert.equal(CHAT_KEY_ENV,'GROQ_API_KEY');
});
test('corpo no formato OpenAI: sistema, histórico e pergunta, sem raciocínio',()=>{
 const b=chatBody('SISTEMA',[{role:'user',content:'a'},{role:'assistant',content:'b'}],'pergunta');
 assert.deepEqual(b.messages.map(m=>m.role),['system','user','assistant','user']);
 assert.equal(b.messages[0].content,'SISTEMA');assert.equal(b.messages.at(-1).content,'pergunta');
 assert.equal(b.reasoning_effort,'none');assert.equal(b.model,CHAT_MODEL);assert.ok(CHAT_HISTORY<=4);
});
test('histórico do MonitorAr fica fora do contexto do chat',()=>{
 const f=chatFacts({air:{x:1},monitorar:{reading:{iqar:92},history:[1,2,3]}});
 assert.equal(f.monitorar.history,undefined);assert.deepEqual(f.monitorar.reading,{iqar:92});assert.deepEqual(f.air,{x:1});
 assert.deepEqual(chatFacts({air:null}),{air:null});
});
test('resposta: aceita só fim "stop" e remove bloco de raciocínio',()=>{
 assert.equal(parseChat({choices:[{finish_reason:'stop',message:{content:'<think>x</think>\nResposta [CAMS]'}}]}),'Resposta [CAMS]');
 assert.equal(parseChat({choices:[{finish_reason:'length',message:{content:'cortada'}}]}),null);
 assert.equal(parseChat({choices:[{finish_reason:'stop',message:{content:'  '}}]}),null);
 assert.equal(parseChat({}),null);
});
