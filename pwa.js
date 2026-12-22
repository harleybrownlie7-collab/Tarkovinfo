(()=>{"use strict";
const VERSION_KEY="tarkovinfo-installed-version";
const CHECK_MS=12000;
let updateVersion=null;
let checking=false;
function addNotice(){
 if(document.getElementById("tarkovinfo-app-update"))return;
 const notice=document.createElement("div");
 notice.id="tarkovinfo-app-update";
 notice.className="tarkovinfo-app-update";
 notice.setAttribute("role","alert");
 notice.setAttribute("aria-live","assertive");
 notice.innerHTML='<span class="tarkovinfo-app-update-copy"><strong>TARKOVINFO UPDATED</strong><small>A new version is ready.</small></span><button type="button" class="tarkovinfo-app-update-button">REFRESH APP ↻</button>';
 const style=document.createElement("style");
 style.textContent=`
 .tarkovinfo-app-update{position:fixed;top:14px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:16px;max-width:calc(100vw - 24px);padding:11px 14px;border:1px solid #c56bff;border-radius:7px;background:linear-gradient(135deg,#35213f,#17101e);box-shadow:0 10px 38px #000b,0 0 22px #a85be855;color:#f6eaff;font:800 11px/1.25 Arial,sans-serif;letter-spacing:.65px;z-index:2147483647;white-space:nowrap;animation:tarkovinfo-update-in .22s ease-out}
 .tarkovinfo-app-update-copy{display:flex;flex-direction:column;gap:4px}.tarkovinfo-app-update-copy small{font-size:10px;font-weight:500;letter-spacing:.1px;color:#d5c1e2}
 .tarkovinfo-app-update-button{padding:9px 12px;border:1px solid #d5a3ff;border-radius:4px;background:#8b45c5;color:#fff;font:900 10px Arial,sans-serif;letter-spacing:.5px;cursor:pointer}
 .tarkovinfo-app-update-button:hover{background:#a65bdc}
 @keyframes tarkovinfo-update-in{from{opacity:0;transform:translate(-50%,-10px)}to{opacity:1;transform:translate(-50%,0)}}
 @media(prefers-reduced-motion:reduce){.tarkovinfo-app-update{animation:none}}
 @media(max-width:420px){.tarkovinfo-app-update{gap:8px;padding:9px}.tarkovinfo-app-update-button{padding:8px;font-size:9px}.tarkovinfo-app-update-copy strong{font-size:10px}}
 `;
 document.head.appendChild(style);
 document.body.appendChild(notice);
 notice.querySelector("button").addEventListener("click",()=>{if(updateVersion){try{localStorage.setItem(VERSION_KEY,updateVersion);}catch{} }window.location.reload();});
}
async function checkVersion(){
 if(checking||document.visibilityState==="hidden")return;
 checking=true;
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
 finally{checking=false;}
}
if("serviceWorker"in navigator){
 window.addEventListener("load",()=>{
  navigator.serviceWorker.register("/service-worker.js",{scope:"/",updateViaCache:"none"}).then(registration=>{registration.update().catch(()=>{});window.setInterval(()=>registration.update().catch(()=>{}),60000);}).catch(error=>console.warn("TarkovInfo app setup unavailable:",error));
  checkVersion();
  window.setInterval(checkVersion,CHECK_MS);
  window.addEventListener("focus",checkVersion);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkVersion();});
 });
}

let deferredInstallPrompt=null;
window.addEventListener("beforeinstallprompt",event=>{
 event.preventDefault();
 deferredInstallPrompt=event;
});
function setupInstallButton(){
 const button=document.getElementById("install-app-link");
 if(!button)return;
 const isStandalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
 if(isStandalone){button.hidden=true;return;}
 button.addEventListener("click",async()=>{
  if(deferredInstallPrompt){
   deferredInstallPrompt.prompt();
   await deferredInstallPrompt.userChoice;
   deferredInstallPrompt=null;
   return;
  }
  const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
  if(isIOS){
   alert("To install TarkovInfo: tap the Share button in Safari, then choose 'Add to Home Screen'.");
  }else{
   alert("To install TarkovInfo, use the Install icon in your browser's address bar, or open the browser menu and choose 'Install TarkovInfo' or 'Add to Home Screen'.");
  }
 });
}
window.addEventListener("appinstalled",()=>{
 const button=document.getElementById("install-app-link");
 if(button)button.hidden=true;
});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setupInstallButton,{once:true});
else setupInstallButton();
})();