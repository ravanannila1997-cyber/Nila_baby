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
if(e.GEMINI_API_KEY)p.push({id:"google-gemini",name:"Google Gemini",baseUrl:e.GEMINI_BASE_URL||"https://generativelanguage.googleapis.com/v1beta/openai",apiKey:e.GEMINI_API_KEY,models:split(e.GEMINI_MODELS,e.GEMINI_MODEL||"gemini-2.5-flash")});
if(e.HF_API_KEY)p.push({id:"huggingface",name:"Hugging Face",baseUrl:e.HF_BASE_URL||"https://router.huggingface.co/v1",apiKey:e.HF_API_KEY,models:split(e.HF_MODELS,e.HF_MODEL||"Qwen/Qwen3-8B")});
return p;}
export type ModelEntry={id:string;model:string;providerId:string;provider:string;available:boolean;isDefault:boolean;capabilities:string[]};
export function listModels():ModelEntry[]{const all=providers();const entries=all.flatMap(p=>p.models.map(model=>({id:`${p.id}:${model}`,model,providerId:p.id,provider:p.name,available:true,isDefault:false,capabilities:["chat","conversation-memory"]})));const def=runtimeDefault||e.NILA_DEFAULT_MODEL||entries[0]?.id;return entries.map(x=>({...x,isDefault:x.id===def}));}
export function defaultModel(){return runtimeDefault||e.NILA_DEFAULT_MODEL||listModels()[0]?.id||null;}
export function resolveModel(requested?:string){const entries=listModels();const wanted=requested||defaultModel();if(!wanted)throw Error("No AI model configured. Configure a provider in backend .env.");const entry=entries.find(x=>x.id===wanted||x.model===wanted);if(!entry)throw Error(`Model '${wanted}' is not configured. Check GET /v1/models.`);const provider=providers().find(p=>p.id===entry.providerId)!;return{entry,provider};}
export async function testModel(requested?:string){const{entry,provider}=resolveModel(requested);const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);try{const r=await fetch(provider.baseUrl.replace(/\/$/,"")+"/chat/completions",{method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${provider.apiKey}`},body:JSON.stringify({model:entry.model,messages:[{role:"user",content:"Reply with exactly: Nila OK"}],max_tokens:16,stream:false}),signal:controller.signal});if(!r.ok)throw Error(`${provider.name} returned HTTP ${r.status}: ${(await r.text()).slice(0,300)}`);const data=await r.json() as{choices?:Array<{message?:{content?:string}}>;model?:string};return{ok:true,modelId:entry.id,provider:provider.name,response:data.choices?.[0]?.message?.content||"",reportedModel:data.model||entry.model};}finally{clearTimeout(timer);}}
export type GenerationSettings={temperature:number;top_p:number;max_tokens:number;frequency_penalty:number;presence_penalty:number;autoTune:boolean;learningEnabled:boolean};
export function adaptGenerationSettings(base:GenerationSettings,messages:ChatMessage[]):GenerationSettings{
const userText=messages.filter(m=>m.role==="user").map(m=>m.content).join(" ");
if(!base.autoTune)return{...base};
const words=userText.trim().split(/\s+/).filter(Boolean).length;
const complex=/(why|how|explain|compare|analy[sz]e|reason|step.?by.?step|debug|architecture|ஏன்|எப்படி|விளக்கு|ஒப்பிடு|காரணம்)/i.test(userText);
const code=/(```|function |class |const |interface |SELECT |INSERT |API|code|கோடு)/i.test(userText);
const long=words>180;
return{...base,temperature:Math.max(0.1,Math.min(1.2,base.temperature-(complex||code?0.18:0)+(words<12?0.08:0))),top_p:Math.max(0.5,Math.min(1,base.top_p-(complex||code?0.05:0))),max_tokens:Math.max(128,Math.min(4096,Math.round(base.max_tokens*(code?1.8:complex||long?1.5:words<20?0.7:1))))};
}
export async function chat(messages:ChatMessage[],requestedModel?:string,settings?:GenerationSettings){
const{entry,provider}=resolveModel(requestedModel);
const active=settings?adaptGenerationSettings(settings,messages):{temperature:0.7,top_p:0.9,max_tokens:1024,frequency_penalty:0,presence_penalty:0,autoTune:false};
const payload={model:entry.model,messages,temperature:active.temperature,top_p:active.top_p,max_tokens:active.max_tokens,frequency_penalty:active.frequency_penalty,presence_penalty:active.presence_penalty,stream:false};
const r=await fetch(provider.baseUrl.replace(/\/$/,"")+"/chat/completions",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+provider.apiKey},body:JSON.stringify(payload)});
if(!r.ok)throw Error(provider.name+" returned "+r.status+": "+(await r.text()).slice(0,500));
const data=await r.json() as{choices?:Array<{message?:{content?:string}}>;model?:string};
const content=data.choices?.[0]?.message?.content;
if(!content)throw Error("AI provider returned an empty response.");
return{message:{role:"assistant" as const,content},model:data.model||entry.model,modelId:entry.id,provider:provider.name};
}
