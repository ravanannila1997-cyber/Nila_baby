import {mkdir,readFile,rename,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import type {ChatMessage} from "./providers.js";
export type Conversation={id:string;title:string;createdAt:string;updatedAt:string;modelId?:string;messages:ChatMessage[]};
type Database={conversations:Conversation[];defaultModel?:string};
const directory=process.env.NILA_DATA_DIR||"./data";
const file=join(directory,"memory.json");
let writeQueue=Promise.resolve();
async function readDb():Promise<Database>{try{return JSON.parse(await readFile(file,"utf8")) as Database;}catch(error){if((error as NodeJS.ErrnoException).code==="ENOENT")return{conversations:[]};throw error;}}
async function saveDb(db:Database){await mkdir(directory,{recursive:true});const temp=file+".tmp";await writeFile(temp,JSON.stringify(db,null,2),"utf8");await rename(temp,file);}
async function mutate<T>(fn:(db:Database)=>T):Promise<T>{let result!:T;const job=writeQueue.then(async()=>{const db=await readDb();result=fn(db);await saveDb(db);});writeQueue=job.catch(()=>{});await job;return result;}
export async function listConversations(){await writeQueue;const db=await readDb();return db.conversations.map(({messages,...item})=>({...item,messageCount:messages.length})).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));}
export async function getConversation(id:string){await writeQueue;const db=await readDb();return db.conversations.find(c=>c.id===id)||null;}
export async function createConversation(title="New chat"){const now=new Date().toISOString();const conversation:Conversation={id:randomUUID(),title:title.trim().slice(0,120)||"New chat",createdAt:now,updatedAt:now,messages:[]};await mutate(db=>{db.conversations.push(conversation);});return conversation;}
export async function appendMessages(id:string,messages:ChatMessage[],modelId?:string){return mutate(db=>{const c=db.conversations.find(x=>x.id===id);if(!c)throw Error("Conversation not found.");c.messages.push(...messages);c.updatedAt=new Date().toISOString();if(modelId)c.modelId=modelId;if(c.title==="New chat"){const first=messages.find(m=>m.role==="user");if(first)c.title=first.content.slice(0,70);}return c;});}
export async function deleteConversation(id:string){return mutate(db=>{const before=db.conversations.length;db.conversations=db.conversations.filter(c=>c.id!==id);return db.conversations.length!==before;});}

export async function getSavedDefaultModel(){await writeQueue;const db=await readDb();return db.defaultModel||null;}
export async function saveDefaultModel(modelId:string){await mutate(db=>{db.defaultModel=modelId;});}
