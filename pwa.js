(()=>{"use strict";
const VERSION_KEY="tarkovinfo-installed-version";
function setTarkovInfoIcons(){const icon="/favicon.svg";document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]').forEach(link=>{link.href=icon;});if(!document.querySelector('link[rel="icon"]')){const link=document.createElement("link");link.rel="icon";link.type="image/svg+xml";link.href=icon;document.head.appendChild(link);}if(!document.querySelector('link[rel="apple-touch-icon"]')){const link=document.createElement("link");link.rel="apple-touch-icon";link.href=icon;document.head.appendChild(link);}}
setTarkovInfoIcons();
let updateVersion=null;
let checking=false;
let noticeShown=false;
function addNotice(){
 if(document.getElementById("tarkovinfo-app-update"))return;
 const notice=document.createElement("div");
 notice.id="tarkovinfo-app-update";
 notice.className="tarkovinfo-app-update";
 notice.setAttribute("role","alert");
 notice.setAttribute("aria-live","assertive");
 notice.innerHTML='<span class="tarkovinfo-app-update-copy"><strong>TARKOVINFO UPDATED</strong><small>A new release is ready.</small></span><button type="button" class="tarkovinfo-app-update-button">REFRESH ↻</button><button type="button" class="tarkovinfo-app-update-dismiss" aria-label="Dismiss update notice">×</button>';
 const style=document.createElement("style");
 style.textContent=`
 .tarkovinfo-app-update{position:fixed;top:14px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:16px;max-width:calc(100vw - 24px);padding:11px 14px;border:1px solid #39f000;border-radius:7px;background:linear-gradient(135deg,#172315,#080d08);box-shadow:0 10px 38px #000b,0 0 22px #39f00033;color:#f5f7f4;font:800 11px/1.25 Arial,sans-serif;letter-spacing:.65px;z-index:2147483647;white-space:nowrap;animation:tarkovinfo-update-in .22s ease-out}
 .tarkovinfo-app-update-copy{display:flex;flex-direction:column;gap:4px}.tarkovinfo-app-update-copy small{font-size:10px;font-weight:500;letter-spacing:.1px;color:#c3c9c1}
 .tarkovinfo-app-update-button{padding:9px 12px;border:1px solid #65ff35;border-radius:4px;background:#28651c;color:#fff;font:900 10px Arial,sans-serif;letter-spacing:.5px;cursor:pointer}
 .tarkovinfo-app-update-button:hover{background:#347d24}
 @keyframes tarkovinfo-update-in{from{opacity:0;transform:translate(-50%,-10px)}to{opacity:1;transform:translate(-50%,0)}}
 @media(prefers-reduced-motion:reduce){.tarkovinfo-app-update{animation:none}}
 @media(max-width:420px){.tarkovinfo-app-update{gap:8px;padding:9px}.tarkovinfo-app-update-button{padding:8px;font-size:9px}.tarkovinfo-app-update-copy strong{font-size:10px}}
 `;
 document.head.appendChild(style);
 document.body.appendChild(notice);
 notice.querySelector("button").addEventListener("click",()=>{
  try{if(updateVersion)localStorage.setItem(VERSION_KEY,updateVersion);}catch{}
  window.location.reload();
 });
}
async function checkVersion(){
 if(checking||document.visibilityState==="hidden")return;
 checking=true;
 try{
  const response=await fetch("/api/app-version?check="+Date.now(),{cache:"no-store",headers:{"Accept":"application/json","Cache-Control":"no-cache"}});
  if(!response.ok)return;
  const data=await response.json();
  if(!data||!data.version)return;
  const current=String(data.version);
  let previous=null;
  try{previous=localStorage.getItem(VERSION_KEY);}catch{}
  if(!previous){try{localStorage.setItem(VERSION_KEY,current);}catch{}return;}
  if(previous!==current){\n   updateVersion=current;\n   // Mark this release as seen immediately so the same deployment never nags again.\n   try{localStorage.setItem(VERSION_KEY,current);}catch{}\n   if(!noticeShown){noticeShown=true;addNotice();}\n  }
 }catch(error){console.debug("TarkovInfo update check unavailable",error);}
 finally{checking=false;}
}
function startUpdateChecks(){checkVersion();window.setInterval(checkVersion,600000);window.addEventListener("focus",checkVersion);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkVersion();});}
if("serviceWorker"in navigator){window.addEventListener("load",()=>{navigator.serviceWorker.register("/service-worker.js",{scope:"/",updateViaCache:"none"}).then(registration=>{registration.update().catch(()=>{});window.setInterval(()=>registration.update().catch(()=>{}),900000);}).catch(error=>console.warn("TarkovInfo app setup unavailable:",error));});}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",startUpdateChecks,{once:true});else startUpdateChecks();

let deferredInstallPrompt=null;
let installHelpOpen=false;
window.addEventListener("beforeinstallprompt",event=>{
 event.preventDefault();
 deferredInstallPrompt=event;
 document.querySelectorAll(".install-app-nav,#install-app-link").forEach(button=>button.removeAttribute("aria-disabled"));
});
function showInstallHelp(){
 if(installHelpOpen||document.getElementById("tarkovinfo-install-help"))return;
 installHelpOpen=true;
 const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 const isAndroid=/android/i.test(navigator.userAgent);
 const title=isIOS?"Add TarkovInfo to your Home Screen":isAndroid?"Install TarkovInfo on Android":"Install TarkovInfo";
 const steps=isIOS
  ? "<ol><li>Open this page in <strong>Safari</strong>.</li><li>Tap the <strong>Share</strong> button.</li><li>Scroll down and choose <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong>.</li></ol>"
  : isAndroid
   ? "<ol><li>Open TarkovInfo in <strong>Chrome</strong>.</li><li>Tap the <strong>three-dot menu</strong> in the top corner.</li><li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li><li>Confirm the installation.</li></ol>"
   : "<ol><li>Open your browser menu.</li><li>Choose <strong>Install TarkovInfo</strong> or <strong>Install app</strong>.</li></ol>";
 const overlay=document.createElement("div");
 overlay.id="tarkovinfo-install-help";
 overlay.setAttribute("role","dialog");
 overlay.setAttribute("aria-modal","true");
 overlay.setAttribute("aria-labelledby","tarkovinfo-install-title");
 overlay.innerHTML='<div class="tarkovinfo-install-card"><button class="tarkovinfo-install-close" type="button" aria-label="Close">×</button><div class="tarkovinfo-install-kicker">TARKOVINFO APP</div><h2 id="tarkovinfo-install-title">'+title+'</h2>'+steps+'<p class="tarkovinfo-install-note">Once installed, TarkovInfo opens like an app and keeps using the same live website and data.</p><button class="tarkovinfo-install-done" type="button">GOT IT</button></div>';
 const style=document.createElement("style");
 style.id="tarkovinfo-install-style";
 style.textContent='#tarkovinfo-install-help{position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;padding:18px;background:#050805c9;backdrop-filter:blur(5px)}.tarkovinfo-install-card{position:relative;width:min(100%,390px);padding:24px 22px 20px;border:1px solid #39f000;border-radius:9px;background:linear-gradient(145deg,#172315,#080d08);box-shadow:0 18px 60px #000c;color:#f5f7f4;font:14px/1.55 Arial,sans-serif}.tarkovinfo-install-card h2{margin:6px 25px 15px 0;color:#d9ffd0;font-size:20px;line-height:1.2}.tarkovinfo-install-kicker{color:#39f000;font-size:10px;font-weight:900;letter-spacing:2px}.tarkovinfo-install-card ol{padding-left:22px;margin:0}.tarkovinfo-install-card li{margin:9px 0;color:#d9ffd0}.tarkovinfo-install-card strong{color:#fff}.tarkovinfo-install-note{margin:16px 0;color:#c3c9c1;font-size:12px}.tarkovinfo-install-close{position:absolute;top:9px;right:11px;border:0;background:transparent;color:#d9ffd0;font-size:25px;cursor:pointer}.tarkovinfo-install-done{width:100%;padding:11px;border:1px solid #65ff35;border-radius:5px;background:#28651c;color:white;font-size:11px;font-weight:900;letter-spacing:1px;cursor:pointer}';
 document.head.appendChild(style);
 document.body.appendChild(overlay);
 const close=()=>{overlay.remove();style.remove();installHelpOpen=false;};
 overlay.querySelectorAll(".tarkovinfo-install-close,.tarkovinfo-install-done").forEach(button=>button.addEventListener("click",close));
 overlay.addEventListener("click",event=>{if(event.target===overlay)close();});
}
async function handleInstallClick(event){
 event.preventDefault();
 if(deferredInstallPrompt){
  try{
   deferredInstallPrompt.prompt();
   const choice=await deferredInstallPrompt.userChoice;
   if(choice&&choice.outcome==="accepted")deferredInstallPrompt=null;
   return;
  }catch(error){console.warn("TarkovInfo install prompt unavailable:",error);}
 }
 showInstallHelp();
}
function setupInstallButtons(){
 const standalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
 document.querySelectorAll(".install-app-nav,#install-app-link").forEach(button=>{
  if(standalone){button.hidden=true;return;}
  if(button.dataset.installBound==="1")return;
  button.dataset.installBound="1";
  button.addEventListener("click",handleInstallClick);
 });
}
window.addEventListener("appinstalled",()=>{
 document.querySelectorAll(".install-app-nav,#install-app-link").forEach(button=>button.hidden=true);
 deferredInstallPrompt=null;
});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setupInstallButtons,{once:true});
else setupInstallButtons();

})();
