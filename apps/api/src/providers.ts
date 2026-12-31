export type ChatMessage={role:"system"|"user"|"assistant";content:string};
type Provider={id:string;name:string;baseUrl:string;apiKey:string;models:string[]};
const e=process.env;
let runtimeDefault:string|undefined;
export function setDefaultModel(id:string){runtimeDefault=id;}
function split(value:string|undefined,fallback:string){return (value||fallback).split(",").map(x=>x.trim()).filter(Boolean);}
function providers():Provider[]{const p:Provider[]=[];
if(e.OLLAMA_BASE_URL)p.push({id:"ollama-local",name:"Ollama (local)",baseUrl:e.OLLAMA_BASE_URL,apiKey:e.OLLAMA_API_KEY||"ollama",models:split(e.OLLAMA_MODELS,e.OLLAMA_MODEL||"qwen3:4b")});
if(e.OLLAMA_CLOUD_API_KEY)p.push({id:"ollama-cloud",name:"Ollama Cloud",baseUrl:e.OLLAMA_CLOUD_BASE_URL||"https://ollama.com/v1",apiKey:e.OLLAMA_CLOUD_API_KEY,models:split(e.OLLAMA_CLOUD_MODELS,e.OLLAMA_CLOUD_MODEL||"gemma4:cloud")});
if(e.AI_BASE_URL&&e.AI_API_KEY)p.push({id:"openai-compatible",name:"OpenAI-compatible",baseUrl:e.AI_BASE_URL,apiKey:e.AI_API_KEY,models:split(e.AI_MODELS,e.AI_MODEL||"default")});
if(e.HF_API_KEY)p.push({id:"huggingface",name:"Hugging Face",baseUrl:e.HF_BASE_URL||"https://router.huggingface.co/v1",apiKey:e.HF_API_KEY,models:split(e.HF_MODELS,e.HF_MODEL||"Qwen/Qwen3-8B")});
return p;}
export type ModelEntry={id:string;model:string;providerId:string;provider:string;available:boolean;isDefault:boolean};
export function listModels():ModelEntry[]{const all=providers();const entries=all.flatMap(p=>p.models.map(model=>({id:`${p.id}:${model}`,model,providerId:p.id,provider:p.name,available:true,isDefault:false})));const def=runtimeDefault||e.NILA_DEFAULT_MODEL||entries[0]?.id;return entries.map(x=>({...x,isDefault:x.id===def}));}
export function defaultModel(){return runtimeDefault||e.NILA_DEFAULT_MODEL||listModels()[0]?.id||null;}
export function resolveModel(requested?:string){const entries=listModels();const wanted=requested||defaultModel();if(!wanted)throw Error("No AI model configured. Configure a provider in backend .env.");const entry=entries.find(x=>x.id===wanted||x.model===wanted);if(!entry)throw Error(`Model '${wanted}' is not configured. Check GET /v1/models.`);const provider=providers().find(p=>p.id===entry.providerId)!;return{entry,provider};}
export async function chat(messages:ChatMessage[],requestedModel?:string){const{entry,provider}=resolveModel(requestedModel);const r=await fetch(provider.baseUrl.replace(/\/$/,"")+"/chat/completions",{method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${provider.apiKey}`},body:JSON.stringify({model:entry.model,messages,temperature:.7,stream:false})});if(!r.ok)throw Error(`${provider.name} returned ${r.status}: ${(await r.text()).slice(0,500)}`);const data=await r.json() as{choices?:Array<{message?:{content?:string}}>;model?:string};const content=data.choices?.[0]?.message?.content;if(!content)throw Error("AI provider returned an empty response.");return{message:{role:"assistant" as const,content},model:data.model||entry.model,modelId:entry.id,provider:provider.name};}
