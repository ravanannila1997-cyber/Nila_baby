import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import {appendMessages,createConversation,deleteConversation,getConversation,getSavedDefaultModel,listConversations,saveDefaultModel} from "./memory.js";
import {chat,defaultModel,listModels,resolveModel,setDefaultModel,type ChatMessage} from "./providers.js";
const app=Fastify({logger:true,bodyLimit:1024*1024});
const origins=(process.env.CORS_ORIGIN||"http://localhost:5173").split(",").map(x=>x.trim());
await app.register(cors,{origin:(o,cb)=>cb(null,!o||origins.includes(o))});
const savedDefault=await getSavedDefaultModel();
if(savedDefault){try{resolveModel(savedDefault);setDefaultModel(savedDefault);}catch{app.log.warn({savedDefault},"Saved default model is no longer configured; using environment default.");}}
app.get("/health",async()=>({ok:true,service:"nila-api"}));
app.get("/v1/models",async()=>({models:listModels(),defaultModel:defaultModel()}));
app.put<{Body:{modelId?:string}}>("/v1/models/default",async(req,reply)=>{const id=req.body?.modelId;if(!id)return reply.code(400).send({error:"modelId is required"});try{resolveModel(id);await saveDefaultModel(id);setDefaultModel(id);return{ok:true,defaultModel:id};}catch(err){return reply.code(400).send({error:err instanceof Error?err.message:"Invalid model"});}});
app.get("/v1/conversations",async()=>({conversations:await listConversations()}));
app.post<{Body:{title?:string}}>("/v1/conversations",async(req)=>({conversation:await createConversation(req.body?.title)}));
app.get<{Params:{id:string}}>("/v1/conversations/:id",async(req,reply)=>{const conversation=await getConversation(req.params.id);if(!conversation)return reply.code(404).send({error:"Conversation not found"});return{conversation};});
app.delete<{Params:{id:string}}>("/v1/conversations/:id",async(req,reply)=>{const deleted=await deleteConversation(req.params.id);if(!deleted)return reply.code(404).send({error:"Conversation not found"});return{ok:true};});
type ChatBody={messages?:ChatMessage[];message?:string;conversationId?:string;model?:string};
app.post<{Body:ChatBody}>("/v1/chat",async(req,reply)=>{const body=req.body||{};let incoming:ChatMessage[]=[];
if(typeof body.message==="string"&&body.message.trim())incoming=[{role:"user",content:body.message.trim()}];
else if(Array.isArray(body.messages)&&body.messages.length)incoming=body.messages;
else return reply.code(400).send({error:"Provide message or a non-empty messages array."});
if(incoming.length>50||incoming.some(m=>!m||!["system","user","assistant"].includes(m.role)||typeof m.content!=="string"||m.content.length>20000))return reply.code(400).send({error:"Invalid messages; maximum 50 messages and 20,000 characters each."});
const selected=body.model||defaultModel()||undefined;
try{resolveModel(selected);}catch(err){return reply.code(400).send({error:err instanceof Error?err.message:"Unknown model"});}
try{
let conversationId=body.conversationId;let history:ChatMessage[]=[];let userMessages:ChatMessage[]=[];
if(conversationId){const existing=await getConversation(conversationId);if(!existing)return reply.code(404).send({error:"Conversation not found"});history=existing.messages;const lastUser=[...incoming].reverse().find(m=>m.role==="user");if(!lastUser)return reply.code(400).send({error:"A new user message is required when continuing a conversation."});userMessages=[lastUser];}
else{const created=await createConversation();conversationId=created.id;userMessages=incoming.filter(m=>m.role!=="assistant");history=incoming.filter(m=>m.role!=="assistant"||m.role==="system");}
if(userMessages.length)await appendMessages(conversationId,userMessages,selected);
const prompt=[...history,...(body.conversationId?userMessages:[])];
const result=await chat(prompt,selected);
await appendMessages(conversationId,[result.message],result.modelId);
return{...result,conversationId};
}catch(err){req.log.error(err);return reply.code(502).send({error:err instanceof Error?err.message:"AI provider request failed"});}
});
await app.listen({port:Number(process.env.PORT||8787),host:process.env.HOST||"0.0.0.0"});
