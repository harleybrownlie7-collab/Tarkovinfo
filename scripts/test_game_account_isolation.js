#!/usr/bin/env node
const fs = require("node:fs");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");
const source = fs.readFileSync("functions/api/game/[[path]].js", "utf8")
  .replace("export async function onRequest", "async function onRequest")
  + "\nonRequest;";
const users = new Map(), sessions = new Map(), saves = new Map();
class Statement {
  constructor(sql) { this.sql=sql; this.args=[]; }
  bind(...args) { this.args=args; return this; }
  async first() {
    const a=this.args, q=this.sql;
    if(q.includes("FROM game_auth_limits")) return null;
    if(q.includes("SELECT id FROM game_users")) return [...users.values()].find(u=>u.username.toLowerCase()===String(a[0]).toLowerCase())||null;
    if(q.includes("SELECT id,username,password_hash,password_salt")) return [...users.values()].find(u=>u.username.toLowerCase()===String(a[0]).toLowerCase())||null;
    if(q.includes("JOIN game_users")) {
      const session=sessions.get(a[0]);
      if(!session||session.expires_at<=a[1]) return null;
      const user=users.get(session.user_id);
      return user?{id:user.id,username:user.username}:null;
    }
    if(q.includes("SELECT state_json,updated_at")) return saves.get(a[0])||null;
    return null;
  }
  async run() {
    const a=this.args,q=this.sql;
    if(q.includes("INSERT INTO game_users")) { users.set(a[0],{id:a[0],username:a[1],password_hash:a[2],password_salt:a[3],created_at:a[4]}); }
    else if(q.includes("INSERT INTO game_sessions")) sessions.set(a[0],{user_id:a[1],expires_at:a[2],created_at:a[3]});
    else if(q.includes("DELETE FROM game_sessions")) sessions.delete(a[0]);
    else if(q.includes("INSERT INTO game_saves")) saves.set(a[0],{state_json:a[1],updated_at:a[2]});
    else if(q.includes("DELETE FROM game_saves")) saves.delete(a[0]);
    return {success:true};
  }
}
const env={GAME_DB:{prepare(sql){return new Statement(sql);}}};
const context=vm.createContext({crypto:webcrypto,TextEncoder,Uint8Array,Headers,Request,Response,URL,Date,Math,JSON,console});
const onRequest=vm.runInContext(source,context);
async function call(path,method="GET",bodyValue=null,cookie=null) {
  const headers=new Headers({Origin:"https://game.test"});
  if(bodyValue!==null) headers.set("Content-Type","application/json");
  if(cookie) headers.set("Cookie",cookie);
  const req=new Request("https://game.test/api/game/"+path,{method,headers,body:bodyValue===null?undefined:JSON.stringify(bodyValue)});
  const res=await onRequest({request:req,env});
  const data=await res.json();
  return {status:res.status,data,cookie:res.headers.get("set-cookie")};
}
(async()=>{
  const oversizedBody = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("x".repeat(140001)));
      controller.close();
    }
  });
  const oversizedRequest = new Request("https://game.test/api/game/register", {
    method:"POST",
    headers:{Origin:"https://game.test","Content-Type":"application/json"},
    body:oversizedBody,
    duplex:"half"
  });
  const oversizedResponse = await onRequest({request:oversizedRequest,env});
  if (oversizedResponse.status !== 413) throw new Error("chunked request without Content-Length bypassed the API body limit");

  const a=await call("register","POST",{username:"PlayerOne",password:"a-long-test-password-123"});
  const b=await call("register","POST",{username:"PlayerTwo",password:"another-long-password-456"});
  if(a.status!==201||b.status!==201) throw new Error("test account registration failed: "+JSON.stringify([a,b]));
  const ca=a.cookie.split(";")[0], cb=b.cookie.split(";")[0];
  if(ca===cb) throw new Error("accounts received the same session token");
  const stateA={scene:"wake",chapter:1,inventory:[{id:"a_item"}],stash:[{id:"a_stash"}],quests:[],reputation:{}};
  const stateB={scene:"dorms",chapter:2,inventory:[{id:"b_item"}],stash:[{id:"b_stash"}],quests:[],reputation:{}};
  if((await call("state","PUT",{state:stateA},ca)).status!==200) throw new Error("PlayerOne save failed");
  if((await call("state","PUT",{state:stateB},cb)).status!==200) throw new Error("PlayerTwo save failed");
  const readA=await call("state","GET",null,ca), readB=await call("state","GET",null,cb);
  if(readA.data.state?.scene!=="wake"||readA.data.state?.stash?.[0]?.id!=="a_stash") throw new Error("PlayerOne loaded another or invalid save");
  if(readB.data.state?.scene!=="dorms"||readB.data.state?.stash?.[0]?.id!=="b_stash") throw new Error("PlayerTwo loaded another or invalid save");
  await call("logout","POST",{},ca);
  if((await call("state","GET",null,ca)).status!==401) throw new Error("logged-out session still accesses saves");
  if((await call("state","GET",null,cb)).data.state?.scene!=="dorms") throw new Error("logging out PlayerOne affected PlayerTwo");
  console.log("PASS: oversized chunked requests are rejected without Content-Length");
  console.log("PASS: two independent accounts register and receive distinct sessions");
  console.log("PASS: each account saves and reloads its own campaign and stash");
  console.log("PASS: logout revokes only that account's session");
})().catch(error=>{console.error(error.stack||error);process.exit(1);});
