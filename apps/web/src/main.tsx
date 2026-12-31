import React,{useState}from"react";import{createRoot}from"react-dom/client";import App from"./App";import Workspace from"./Workspace";
function Root(){const[tools,setTools]=useState(false);return <><button onClick={()=>setTools(!tools)} style={{margin:8,padding:"8px 14px"}}>{tools?"← Workspace":"Connected Tools"}</button>{tools?<App/>:<Workspace/>}</>;}
createRoot(document.getElementById("root")!).render(<React.StrictMode><Root/></React.StrictMode>);
