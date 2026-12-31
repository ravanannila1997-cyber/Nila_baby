import {mkdir,readFile,rename,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import type {ChatMessage} from "./providers.js";
export type Conversation={id:string;title:string;createdAt:string;updatedAt:string;modelId?:string;messages:ChatMessage[]};
export type MemoryItem={id:string;content:string;tags:string[];createdAt:string;updatedAt:string};
type GenerationSettings={temperature:number;top_p:number;max_tokens:number;frequency_penalty:number;presence_penalty:number;autoTune:boolean};
type Database={conversations:Conversation[];defaultModel?:string;memories?:MemoryItem[];generationSettings?:GenerationSettings};
const directory=process.env.NILA_DATA_DIR||"./data";
const file=join(directory,"memory.json");
let writeQueue=Promise.resolve();
async function readDb():Promise<Database>{try{const db=JSON.parse(await readFile(file,"utf8")) as Database;db.conversations??=[];db.memories??=[];return db;}catch(error){if((error as NodeJS.ErrnoException).code==="ENOENT")return{conversations:[],memories:[]};throw error;}}
async function saveDb(db:Database){await mkdir(directory,{recursive:true});const temp=file+".tmp";await writeFile(temp,JSON.stringify(db,null,2),"utf8");await rename(temp,file);}
async function mutate<T>(fn:(db:Database)=>T):Promise<T>{let result!:T;const job=writeQueue.then(async()=>{const db=await readDb();result=fn(db);await saveDb(db);});writeQueue=job.catch(()=>{});await job;return result;}
export async function listConversations(){await writeQueue;const db=await readDb();return db.conversations.map(({messages,...item})=>({...item,messageCount:messages.length})).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));}
export async function getConversation(id:string){await writeQueue;const db=await readDb();return db.conversations.find(c=>c.id===id)||null;}
export async function createConversation(title="New chat"){const now=new Date().toISOString();const conversation:Conversation={id:randomUUID(),title:title.trim().slice(0,120)||"New chat",createdAt:now,updatedAt:now,messages:[]};await mutate(db=>{db.conversations.push(conversation);});return conversation;}
export async function appendMessages(id:string,messages:ChatMessage[],modelId?:string){return mutate(db=>{const c=db.conversations.find(x=>x.id===id);if(!c)throw Error("Conversation not found.");c.messages.push(...messages);c.updatedAt=new Date().toISOString();if(modelId)c.modelId=modelId;if(c.title==="New chat"){const first=messages.find(m=>m.role==="user");if(first)c.title=first.content.slice(0,70);}return c;});}
export async function setConversationModel(id:string,modelId:string){return mutate(db=>{const c=db.conversations.find(x=>x.id===id);if(!c)return null;c.modelId=modelId;c.updatedAt=new Date().toISOString();return c;});}
export async function deleteConversation(id:string){return mutate(db=>{const before=db.conversations.length;db.conversations=db.conversations.filter(c=>c.id!==id);return db.conversations.length!==before;});}
export async function getSavedDefaultModel(){await writeQueue;const db=await readDb();return db.defaultModel||null;}
export async function saveDefaultModel(modelId:string){await mutate(db=>{db.defaultModel=modelId;});}
export async function listMemories(){await writeQueue;const db=await readDb();return (db.memories||[]).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));}
export async function addMemory(content:string,tags:string[]=[]){const now=new Date().toISOString();const item:MemoryItem={id:randomUUID(),content:content.trim(),tags:tags.map(x=>x.trim().toLowerCase()).filter(Boolean).slice(0,12),createdAt:now,updatedAt:now};await mutate(db=>{db.memories??=[];db.memories.push(item);});return item;}
export async function updateMemory(id:string,content:string,tags?:string[]){return mutate(db=>{const item=(db.memories||[]).find(x=>x.id===id);if(!item)return null;item.content=content.trim();if(tags)item.tags=tags.map(x=>x.trim().toLowerCase()).filter(Boolean).slice(0,12);item.updatedAt=new Date().toISOString();return item;});}
export async function deleteMemory(id:string){return mutate(db=>{const before=(db.memories||[]).length;db.memories=(db.memories||[]).filter(x=>x.id!==id);return (db.memories||[]).length!==before;});}
export async function searchMemories(query:string,limit=8){const all=await listMemories();const terms=query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(x=>x.length>1);if(!terms.length)return all.slice(0,limit);return all.map(item=>({...item,score:terms.reduce((n,t)=>n+(item.content.toLowerCase().includes(t)?2:0)+(item.tags.some(tag=>tag.includes(t))?1:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.updatedAt.localeCompare(a.updatedAt)).slice(0,limit).map(({score,...item})=>item);}

export const defaultGenerationSettings:GenerationSettings={temperature:0.7,top_p:0.9,max_tokens:1024,frequency_penalty:0,presence_penalty:0,autoTune:true};
export async function getGenerationSettings():Promise<GenerationSettings>{await writeQueue;const db=await readDb();return{...defaultGenerationSettings,...db.generationSettings};}
export async function saveGenerationSettings(settings:GenerationSettings){await mutate(db=>{db.generationSettings=settings;});return settings;}
