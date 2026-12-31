import React,{useEffect,useState}from"react";
type Msg={role:"user"|"assistant";content:string};
type Chat={id:string;title:string};
type Memory={id:string;content:string};
const API=import.meta.env.VITE_API_URL||"http://localhost:8787";
async function api(path:string,body?:unknown){const r=await fetch(API+path,body===undefined?undefined:{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||"Request failed");return d;}
const box:React.CSSProperties={background:"#172033",color:"#eef2ff",border:"1px solid #334155",borderRadius:9,padding:"9px 12px"};
export default function Workspace(){
const[chats,setChats]=useState<Chat[]>([]),[id,setId]=useState<string>(),[msgs,setMsgs]=useState<Msg[]>([]),[models,setModels]=useState<{id:string}[]>([]),[model,setModel]=useState(""),[text,setText]=useState(""),[busy,setBusy]=useState(false),[note,setNote]=useState(""),[view,setView]=useState<"chat"|"memory">("chat"),[memories,setMemories]=useState<Memory[]>([]);
const run=async(f:()=>Promise<void>)=>{setNote("");try{await f();}catch(e){setNote(e instanceof Error?e.message:"Error");}};
const loadChats=async()=>setChats((await api("/v1/conversations")).conversations);
useEffect(()=>{void run(async()=>{await loadChats();setModels((await api("/v1/models")).models);setMemories((await api("/v1/memories")).memories);});},[]);
const open=(chatId:string)=>run(async()=>{const c=(await api("/v1/conversations/"+chatId)).conversation;setId(c.id);setMsgs(c.messages.filter((m:{role:string})=>m.role!=="system"));setModel(c.modelId||"");setView("chat");});
const send=()=>{const message=text.trim();if(!message||busy)return;setBusy(true);setText("");setMsgs(m=>[...m,{role:"user",content:message}]);void run(async()=>{const d=await api("/v1/chat",{message,conversationId:id,model:model||undefined});setId(d.conversationId);setMsgs(m=>[...m,d.message]);await loadChats();}).finally(()=>setBusy(false));};
const feedback=(signal:string)=>run(async()=>{await api("/v1/learning/feedback",{signal,conversationId:id});setNote("Feedback saved");});
const remember=()=>{const content=text.trim();if(!content)return;void run(async()=>{await api("/v1/memories",{content});setText("");setMemories((await api("/v1/memories")).memories);});};
return <div style={{display:"flex",flexWrap:"wrap",gap:16,padding:16,minHeight:"90vh",background:"#0b1020",color:"#eef2ff",fontFamily:"system-ui"}}>
<aside style={{flex:"1 1 200px",maxWidth:300,display:"flex",flexDirection:"column",gap:8}}>
<button style={box} disabled={busy} onClick={()=>{setId(undefined);setMsgs([]);setView("chat");}}>+ New chat</button>
<button style={box} onClick={()=>setView(view==="chat"?"memory":"chat")}>{view==="chat"?"Memories":"Back to chat"}</button>
{chats.map(c=><button key={c.id} disabled={busy} style={{...box,textAlign:"left",background:c.id===id?"#312e81":"#172033"}} onClick={()=>void open(c.id)}>{c.title}</button>)}
</aside>
<main style={{flex:"3 1 320px",display:"flex",flexDirection:"column",gap:10}}>
<select style={box} value={model} onChange={e=>setModel(e.target.value)}><option value="">Default model</option>{models.map(m=><option key={m.id} value={m.id}>{m.id}</option>)}</select>
<div style={{flex:1}}>{view==="memory"?memories.map(m=><p key={m.id} style={box}>{m.content}</p>):msgs.map((m,i)=><p key={i} style={{...box,whiteSpace:"pre-wrap"}}><b>{m.role==="user"?"You":"Nila"}: </b>{m.content}</p>)}{busy&&<p>Nila is thinking…</p>}</div>
{view==="chat"&&msgs.length>0&&<div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{["good","too_long","too_short","repetitive"].map(s=><button key={s} style={box} onClick={()=>void feedback(s)}>{s.replace("_"," ")}</button>)}</div>}
{note&&<p>{note}</p>}
<form style={{display:"flex",gap:8}} onSubmit={e=>{e.preventDefault();view==="chat"?send():remember();}}><input style={{...box,flex:1,minWidth:0}} value={text} onChange={e=>setText(e.target.value)} placeholder={view==="chat"?"Message Nila…":"Save a memory…"}/><button style={box} disabled={busy}>{view==="chat"?"Send":"Save"}</button></form>
</main>
</div>;}
