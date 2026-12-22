(()=>{"use strict";
const VERSION_KEY="tarkovinfo-installed-version";
const CHECK_MS=60000;
let updateVersion=null;
function addNotice(){
 if(document.getElementById("tarkovinfo-app-update"))return;
 const header=document.querySelector("header .nav,header nav.nav");
 if(!header)return;
 const notice=document.createElement("div");
 notice.id="tarkovinfo-app-update";
 notice.className="tarkovinfo-app-update";
 notice.setAttribute("role","status");
 notice.setAttribute("aria-live","polite");
 notice.innerHTML='<span class="tarkovinfo-app-update-copy">TARKOVINFO UPDATED</span><button type="button" class="tarkovinfo-app-update-button">REFRESH APP ↻</button>';
 const style=document.createElement("style");
 style.textContent=`
 .tarkovinfo-app-update{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:10px;padding:5px 9px;border:1px solid #a85be8;border-radius:5px;background:linear-gradient(135deg,#35213f,#1c1423);box-shadow:0 0 18px #a85be833;color:#f1dcff;font:800 10px/1.2 Arial,sans-serif;letter-spacing:.7px;z-index:20;white-space:nowrap}
 .tarkovinfo-app-update-button{padding:6px 9px;border:1px solid #c56bff;border-radius:3px;background:#8b45c5;color:#fff;font:900 9px Arial,sans-serif;letter-spacing:.5px;cursor:pointer}
 .tarkovinfo-app-update-button:hover{background:#a65bdc}
 @media(max-width:760px){.tarkovinfo-app-update{position:static;transform:none;grid-column:1/-1;grid-row:2;justify-self:center;margin:2px 0}.tarkovinfo-app-update-copy{display:none}}
 `;
 document.head.appendChild(style);
 header.style.position="relative";
 const brand=header.querySelector(".brand");
 if(brand&&brand.nextSibling)header.insertBefore(notice,brand.nextSibling);else header.appendChild(notice);
 notice.querySelector("button").addEventListener("click",()=>{if(updateVersion){try{localStorage.setItem(VERSION_KEY,updateVersion);}catch{} }window.location.reload();});
}
async function checkVersion(){
 try{
  const response=await fetch("/api/app-version",{cache:"no-store",headers:{"Accept":"application/json"}});
  if(!response.ok)return;
  const data=await response.json();
  if(!data||!data.version)return;
  const current=String(data.version);
  let previous=null;
  try{previous=localStorage.getItem(VERSION_KEY);}catch{}
  if(!previous){try{localStorage.setItem(VERSION_KEY,current);}catch{}return;}
  if(previous!==current){updateVersion=current;addNotice();}
 }catch(error){console.debug("TarkovInfo update check unavailable",error);}
}
if("serviceWorker"in navigator){
 window.addEventListener("load",()=>{
  navigator.serviceWorker.register("/service-worker.js",{scope:"/"}).catch(error=>console.warn("TarkovInfo app setup unavailable:",error));
  checkVersion();
  window.setInterval(checkVersion,CHECK_MS);
 });
}
})();