(()=>{"use strict";
const VERSION_KEY="tarkovinfo-installed-version";
function setTarkovInfoIcons(){const icon="/favicon.svg";document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]').forEach(link=>{link.href=icon;});if(!document.querySelector('link[rel="icon"]')){const link=document.createElement("link");link.rel="icon";link.type="image/svg+xml";link.href=icon;document.head.appendChild(link);}if(!document.querySelector('link[rel="apple-touch-icon"]')){const link=document.createElement("link");link.rel="apple-touch-icon";link.href=icon;document.head.appendChild(link);}}
setTarkovInfoIcons();

// Site-wide floating Twitch player. Injected here so it loads on every page
// without relying on each page's separately cached navigation script.
function installClownPrinceTwitchDock(){
 if(document.getElementById("ti-twitch-dock"))return;
 const style=document.createElement("style");
 style.textContent=`.ti-twitch-dock{position:fixed;left:16px;bottom:16px;z-index:2147483000;display:flex;flex-direction:column;align-items:flex-start;gap:8px;font-family:Arial,Helvetica,sans-serif;pointer-events:none}.ti-twitch-launch{pointer-events:auto;display:flex;align-items:center;gap:9px;padding:10px 13px;border:1px solid #347d24;border-radius:6px;background:rgba(8,13,8,.97);box-shadow:0 5px 22px #0009;color:#d9ffd0;font-size:10px;font-weight:900;letter-spacing:.7px;cursor:pointer;backdrop-filter:blur(10px)}.ti-twitch-launch:hover{border-color:#65ff35;background:#14220f;color:#fff}.ti-twitch-live-dot{display:inline-block;width:8px;height:8px;flex:0 0 auto;border-radius:50%;background:#ef3434;box-shadow:0 0 9px #ef3434}.ti-twitch-chevron{font-size:9px;color:#8cff65}.ti-twitch-panel{pointer-events:auto;width:min(360px,calc(100vw - 28px));overflow:hidden;border:1px solid #347d24;border-radius:7px;background:#080d08;box-shadow:0 12px 38px #000b}.ti-twitch-panel[hidden],.ti-twitch-chat[hidden]{display:none!important}.ti-twitch-panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;border-bottom:1px solid #1c3516;color:#d9ffd0;font-size:10px;letter-spacing:.7px}.ti-twitch-panel-head>strong{display:flex;align-items:center;gap:7px;white-space:nowrap}.ti-twitch-panel-head>div{display:flex;align-items:center;gap:6px}.ti-twitch-panel-head button,.ti-twitch-panel-head a{padding:5px 7px;border:1px solid #28651c;border-radius:3px;background:#101810;color:#d9ffd0;text-decoration:none;font-size:9px;font-weight:800;cursor:pointer}.ti-twitch-panel-head button:hover,.ti-twitch-panel-head a:hover{border-color:#65ff35;color:#fff}.ti-twitch-video{width:100%;aspect-ratio:16/9;background:#000}.ti-twitch-video iframe,.ti-twitch-chat iframe{display:block;width:100%;height:100%;border:0}.ti-twitch-chat{height:300px;background:#0e0e0e}@media(max-width:600px){.ti-twitch-dock{left:10px;bottom:10px}.ti-twitch-panel{width:min(340px,calc(100vw - 20px))}.ti-twitch-chat{height:240px}.ti-twitch-launch{padding:9px 11px;font-size:9px}}`;
 document.head.appendChild(style);
 const dock=document.createElement("aside");dock.id="ti-twitch-dock";dock.className="ti-twitch-dock";
 dock.innerHTML='<button class="ti-twitch-launch" type="button" aria-expanded="false" aria-controls="ti-twitch-panel"><span class="ti-twitch-live-dot"></span><span>WATCH CLOWNPRINCE LIVE</span><span class="ti-twitch-chevron">▲</span></button><section class="ti-twitch-panel" id="ti-twitch-panel" hidden aria-label="ClownPrince Twitch stream"><div class="ti-twitch-panel-head"><strong><span class="ti-twitch-live-dot"></span> CLOWNPRINCE</strong><div><button class="ti-twitch-chat-toggle" type="button" aria-pressed="false">CHAT</button><a href="https://www.twitch.tv/clownprince" target="_blank" rel="noopener noreferrer">OPEN ↗</a><button class="ti-twitch-close" type="button" aria-label="Minimise Twitch player">−</button></div></div><div class="ti-twitch-video"><iframe title="ClownPrince Twitch livestream" allowfullscreen="true" scrolling="no" allow="autoplay; fullscreen"></iframe></div><div class="ti-twitch-chat" hidden><iframe title="ClownPrince Twitch chat" scrolling="no"></iframe></div></section>';
 document.body.appendChild(dock);
 const launch=dock.querySelector(".ti-twitch-launch"),panel=dock.querySelector(".ti-twitch-panel"),video=dock.querySelector(".ti-twitch-video iframe"),chatWrap=dock.querySelector(".ti-twitch-chat"),chatFrame=chatWrap.querySelector("iframe"),chatToggle=dock.querySelector(".ti-twitch-chat-toggle");
 const parent=encodeURIComponent(location.hostname);
 video.src="https://player.twitch.tv/?channel=clownprince&parent="+parent+"&autoplay=false&muted=true";
 chatFrame.src="https://www.twitch.tv/embed/clownprince/chat?parent="+parent+"&darkpopout";
 const CLOSED_KEY="ti-twitch-dock-closed";
 // A full refresh counts as reopening the website: clear the dismissal.
 // Ordinary page-to-page navigation keeps the player minimised for this tab.
 const wasReload=()=>{
  try{
   const entry=performance.getEntriesByType("navigation")[0];
   return entry ? entry.type==="reload" : performance.navigation?.type===1;
  }catch{return false;}
 };
 if(wasReload()){try{sessionStorage.removeItem(CLOSED_KEY);}catch{}}
 // Also clear a stale dismissal when this tab has no active site-session marker.
 try{
  if(sessionStorage.getItem("ti-twitch-tab-session")!=="active"){
   sessionStorage.removeItem(CLOSED_KEY);
   sessionStorage.setItem("ti-twitch-tab-session","active");
  }
 }catch{}
 const wasClosed=()=>{try{return sessionStorage.getItem(CLOSED_KEY)==="1";}catch{return false;}};
 const setOpen=open=>{
  const isOpen=Boolean(open);
  panel.hidden=!isOpen;
  panel.style.setProperty("display",isOpen?"block":"none","important");
  launch.setAttribute("aria-expanded",String(isOpen));
  launch.querySelector(".ti-twitch-chevron").textContent=isOpen?"▼":"▲";
  try{if(isOpen)sessionStorage.removeItem(CLOSED_KEY);else sessionStorage.setItem(CLOSED_KEY,"1");}catch{}
 };
 launch.addEventListener("click",()=>setOpen(panel.hidden));
 dock.querySelector(".ti-twitch-close").addEventListener("click",()=>setOpen(false));
 chatToggle.addEventListener("click",()=>{const show=chatWrap.hidden;chatWrap.hidden=!show;chatToggle.setAttribute("aria-pressed",String(show));chatToggle.textContent=show?"HIDE CHAT":"CHAT";});
 // Always start minimised, including installed PWA launches and fresh sessions.
 setOpen(false);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",installClownPrinceTwitchDock,{once:true});else installClownPrinceTwitchDock();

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
 notice.querySelector(".tarkovinfo-app-update-button").addEventListener("click",()=>{
  try{if(updateVersion)localStorage.setItem(VERSION_KEY,updateVersion);}catch{}
  window.location.reload();
 });
 notice.querySelector(".tarkovinfo-app-update-dismiss").addEventListener("click",()=>{
  // Dismissing the banner must not mark the release as installed.
  // It can appear again on the next check until the user refreshes.
  notice.remove();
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
  if(previous!==current){
   updateVersion=current;
   // Keep the old installed version until the user actually refreshes.
   if(!noticeShown){noticeShown=true;addNotice();}
  }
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


/* Site-wide image lightbox: click any content image to view it larger. */
function installImageLightbox(){
 if(document.getElementById("ti-image-lightbox"))return;
 const style=document.createElement("style");
 style.textContent=`
 #ti-image-lightbox{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;padding:64px 24px 28px;background:rgba(2,5,3,.94);backdrop-filter:blur(7px)}
 #ti-image-lightbox.is-open{display:flex}
 #ti-image-lightbox .ti-lightbox-image{display:block;max-width:min(96vw,1800px);max-height:calc(100vh - 105px);width:auto;height:auto;object-fit:contain;border:1px solid #397c2c;background:#080b08;box-shadow:0 18px 70px #000c;cursor:zoom-out}
 #ti-image-lightbox .ti-lightbox-close{position:absolute;top:14px;right:20px;width:44px;height:44px;border:1px solid #4a8d39;border-radius:5px;background:#101a0e;color:#eaffdf;font-size:30px;line-height:1;cursor:pointer}
 #ti-image-lightbox .ti-lightbox-caption{position:absolute;left:20px;right:76px;top:22px;color:#d9ffd0;font:700 12px/1.4 Arial,sans-serif;letter-spacing:.06em;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 #ti-image-lightbox .ti-lightbox-hint{position:absolute;bottom:12px;left:0;right:0;color:#aab7a5;font:10px Arial,sans-serif;text-align:center;letter-spacing:.08em}
 @media(max-width:600px){#ti-image-lightbox{padding:58px 8px 30px}#ti-image-lightbox .ti-lightbox-image{max-width:98vw;max-height:calc(100vh - 100px)}#ti-image-lightbox .ti-lightbox-close{top:8px;right:9px;width:38px;height:38px}#ti-image-lightbox .ti-lightbox-caption{top:18px;left:10px;right:55px;font-size:10px}}
 @media(prefers-reduced-motion:no-preference){#ti-image-lightbox .ti-lightbox-image{animation:ti-lightbox-in .16s ease-out}@keyframes ti-lightbox-in{from{opacity:.65;transform:scale(.985)}to{opacity:1;transform:scale(1)}}}
 `;
 document.head.appendChild(style);
 const overlay=document.createElement("div");
 overlay.id="ti-image-lightbox";
 overlay.setAttribute("role","dialog");
 overlay.setAttribute("aria-modal","true");
 overlay.setAttribute("aria-label","Enlarged image viewer");
 overlay.innerHTML='<div class="ti-lightbox-caption"></div><button class="ti-lightbox-close" type="button" aria-label="Close enlarged image">×</button><img class="ti-lightbox-image" alt=""><div class="ti-lightbox-hint">CLICK IMAGE OR PRESS ESC TO CLOSE</div>';
 document.body.appendChild(overlay);
 const enlarged=overlay.querySelector(".ti-lightbox-image"),caption=overlay.querySelector(".ti-lightbox-caption"),closeButton=overlay.querySelector(".ti-lightbox-close");
 let previousFocus=null;
 function close(){overlay.classList.remove("is-open");enlarged.removeAttribute("src");document.body.style.overflow="";if(previousFocus&&previousFocus.focus)previousFocus.focus();}
 document.addEventListener("click",event=>{
  const img=event.target.closest&&event.target.closest("img");
  if(!img||overlay.contains(img)||img.closest("[data-no-lightbox],.no-lightbox")||img.naturalWidth<2)return;
  event.preventDefault();previousFocus=document.activeElement;enlarged.src=img.currentSrc||img.src;enlarged.alt=img.alt||"Enlarged TarkovInfo image";caption.textContent=img.alt||img.title||"";overlay.classList.add("is-open");document.body.style.overflow="hidden";closeButton.focus();
 });
 closeButton.addEventListener("click",close);enlarged.addEventListener("click",close);
 overlay.addEventListener("click",event=>{if(event.target===overlay)close();});
 document.addEventListener("keydown",event=>{if(overlay.classList.contains("is-open")&&event.key==="Escape"){event.preventDefault();close();}});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",installImageLightbox,{once:true});else installImageLightbox();

})();