(() => {
  if (document.getElementById("tarkov-greeting-widget")) return;

  const style = document.createElement("style");
  style.textContent = `
    #tarkov-greeting-widget{position:absolute;right:clamp(28px,3vw,48px);bottom:clamp(28px,3vh,48px);z-index:99999;font-family:Arial,Helvetica,sans-serif;color:#f3f6f1;transform:scale(.8);transform-origin:bottom right}
    #tgw-toggle{border:1px solid #45e51b;background:#101810;color:#eaffdf;padding:12px 16px;border-radius:7px;font-weight:800;letter-spacing:.3px;box-shadow:0 5px 24px #0009;cursor:pointer}
    #tgw-toggle:hover{background:#1a2b16}
    #tgw-panel{display:none;width:min(320px,calc(100vw - 32px));max-height:min(440px,calc(100vh - 100px));overflow:hidden;margin-bottom:10px;border:1px solid #3c9b2a;border-radius:8px;background:#0b100b;box-shadow:0 12px 38px #000b}
    #tgw-panel.tgw-open{display:flex;flex-direction:column}
    /* Open/closed state is controlled by the widget class on both layouts. */
    @media(min-width:701px){
      #tgw-panel.tgw-open{display:flex!important;flex-direction:column!important}
      #tgw-toggle{display:inline-block}
      #tgw-panel.tgw-open + #tgw-toggle{display:none}
    }
    @media(max-width:700px){
      #tgw-panel{display:none!important}
      #tgw-panel.tgw-open{display:flex!important}
      #tgw-toggle{display:inline-block}
      #tgw-panel.tgw-open + #tgw-toggle{display:none}
    }
    #tgw-head{display:flex;align-items:center;justify-content:space-between;padding:13px 14px;border-bottom:1px solid #263a22;background:#111a10}
    #tgw-head strong{font-size:12px;letter-spacing:1.2px;color:#a7ff8b}
    #tgw-close{border:0;background:transparent;color:#b8c5b3;font-size:20px;cursor:pointer}
    #tgw-form{display:grid;grid-template-columns:minmax(0,1fr) 43px;gap:7px;padding:12px;border-bottom:1px solid #263a22}
    #tgw-name{min-width:0;flex:1;border:1px solid #354a31;border-radius:4px;background:#070b07;color:#fff;padding:10px;font-size:13px}
    #tgw-name:focus{outline:1px solid #54ed2c;border-color:#54ed2c}
    #tgw-send{border:1px solid #45e51b;border-radius:4px;background:#193014;color:#eaffdf;padding:0 11px;font-size:11px;font-weight:800;cursor:pointer}
    #tgw-send:disabled{opacity:.55;cursor:wait}
    #tgw-emoji{width:43px;flex:0 0 43px;border:1px solid #354a31;border-radius:4px;background:#101810;color:#fff;font-size:19px;cursor:pointer}#tgw-emoji:focus{outline:1px solid #54ed2c}#tgw-emoji option{background:#0b100b;color:#fff}
    #tgw-phrase{grid-column:1/-1;width:100%;min-width:0;border:1px solid #354a31;border-radius:4px;background:#101810;color:#eaffdf;padding:9px 10px;font-size:12px}#tgw-phrase:focus{outline:1px solid #54ed2c}#tgw-phrase option{background:#0b100b;color:#fff}
    #tgw-send{grid-column:1/-1;min-height:36px}
    #tgw-status{min-height:16px;padding:0 12px;color:#ffbd8e;font-size:11px}
    #tgw-list{flex:0 1 190px;max-height:190px;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#3c9b2a #0b100b;padding:4px 12px 12px}
    .tgw-greeting{padding:9px 8px;border-bottom:1px solid #1c291a;font-size:13px;overflow-wrap:anywhere}
    .tgw-greeting:last-child{border-bottom:0}
    .tgw-greeting b{color:#a7ff8b}
    .tgw-empty{padding:16px 8px;color:#9ca99a;font-size:12px}
    @media(max-width:700px){
      /* Keep the launcher in the homepage row, but open the greeting panel as a
         viewport-anchored sheet so it never gets clipped below the action row. */
      #tarkov-greeting-widget{position:static;right:auto;bottom:auto;align-self:auto;margin:0;z-index:100000;transform:none;transform-origin:center}
      #tgw-toggle{padding:10px 12px}
      #tgw-panel{position:fixed;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));width:auto;max-width:440px;margin:0 auto;max-height:min(72dvh,calc(100dvh - 24px));overflow:hidden}
      #tgw-panel.tgw-open{display:flex!important;flex-direction:column!important}
      #tgw-head{flex:0 0 auto}
      #tgw-form{flex:0 0 auto}
      #tgw-status{flex:0 0 auto}
      #tgw-list{flex:1 1 auto;min-height:64px;max-height:none}
    }
    /* Mobile-only shared row for the four links plus Say Hello. */
    @media(max-width:700px){
      .home>.home-top-actions{display:flex;flex-wrap:nowrap;align-items:center;justify-content:space-between;gap:4px;left:10px;right:10px;top:68svh;width:auto;}
      .home>.home-top-actions>.twitch-link-home,.home>.home-top-actions>.donation-credit-home,.home>.home-top-actions>.install-app-home,.home>.home-top-actions>.discord-link-home,.home>.home-top-actions>#tarkov-greeting-widget{flex:1 1 0;min-width:0;width:auto;max-width:none;}
      .home>.home-top-actions>*:not(#tarkov-greeting-widget){min-height:34px;padding:5px 2px;font-size:clamp(6px,1.8vw,8px);letter-spacing:0;text-align:center;white-space:nowrap;}
      .home>.home-top-actions>#tarkov-greeting-widget{display:flex;justify-content:center;}
      .home>.home-top-actions>#tarkov-greeting-widget #tgw-toggle{width:100%;min-height:34px;padding:5px 2px;font-size:clamp(6px,1.8vw,8px);letter-spacing:0;white-space:nowrap;}
    }
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "tarkov-greeting-widget";
  const toggle = document.createElement("button");
  toggle.id = "tgw-toggle";
  toggle.type = "button";
  toggle.textContent = "Say Hello 👋";
  const panel = document.createElement("section");
  panel.id = "tgw-panel";
  panel.setAttribute("aria-label", "Visitor greetings");
  const head = document.createElement("div");
  head.id = "tgw-head";
  const heading = document.createElement("strong");
  heading.textContent = "VISITOR GREETINGS";
  const close = document.createElement("button");
  close.id = "tgw-close";
  close.type = "button";
  close.setAttribute("aria-label", "Close greetings");
  close.textContent = "×";
  head.append(heading, close);

  const form = document.createElement("form");
  form.id = "tgw-form";
  const input = document.createElement("input");
  input.id = "tgw-name";
  input.type = "text";
  input.maxLength = 24;
  input.placeholder = "Enter username";
  input.autocomplete = "nickname";
  input.required = true;
  const emoji = document.createElement("select");
  emoji.id = "tgw-emoji";
  emoji.setAttribute("aria-label", "Choose a Tarkov greeting emoji");
  [["😊","Smile"],["🫡","Salute"],["🎯","Bullseye"],["💀","Skull"],["🔥","Fire"],["🪖","Helmet"],["🔫","Weapon"],["🛡️","Shield"],["☢️","Radiation"],["🚁","Helicopter"],["💚","Green heart"],["😂","Laugh"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=value+" "+label;emoji.appendChild(option);});
  const phrase = document.createElement("select");
  phrase.id = "tgw-phrase";
  phrase.setAttribute("aria-label", "Choose your Tarkov greeting phrase");
  ["Say hello!","Salute!","Cheeki Breeki!","Hold your fire!","Friendly PMC here!","Another day, another raid!","Loot goblin reporting in!","Where is my Salewa?","Scav run time!","Kappa secured!","Rat attack!","Still alive!","Welcome to Tarkov!"].forEach(label=>{const option=document.createElement("option");option.value=label;option.textContent=label;phrase.appendChild(option);});
  const send = document.createElement("button");
  send.id = "tgw-send";
  send.type = "submit";
  send.textContent = "Say hello";
  form.append(input, emoji, phrase, send);
  const status = document.createElement("div");
  status.id = "tgw-status";
  status.setAttribute("role", "status");
  const list = document.createElement("div");
  list.id = "tgw-list";
  panel.append(head, form, status, list);
  root.append(panel, toggle);
  const homeFrame = document.querySelector(".home");
  (homeFrame || document.body).appendChild(root);

  function render(greetings) {
    list.replaceChildren();
    if (!greetings.length) {
      const empty = document.createElement("div");
      empty.className = "tgw-empty";
      empty.textContent = "Be the first to say hello!";
      list.appendChild(empty);
      return;
    }
    greetings.slice(0, 20).forEach(item => {
      const line = document.createElement("div");
      line.className = "tgw-greeting";
      const name = document.createElement("b");
      name.textContent = item.username;
      line.append(name, document.createTextNode(" " + (item.phrase || "says hello") + " " + (item.emoji || "😊")));
      list.appendChild(line);
    });
  }

  let refreshTimer = null;
  let loadingGreetings = false;
  async function load() {
    if (loadingGreetings) return;
    loadingGreetings = true;
    try {
      const response = await fetch("/api/greetings", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load greetings.");
      render(Array.isArray(data.greetings) ? data.greetings : []);
    } catch (error) {
      status.textContent = error.message || "Greetings are temporarily unavailable.";
    } finally {
      loadingGreetings = false;
    }
  }

  function openGreetingPanel() {
    panel.classList.add("tgw-open");
    panel.style.setProperty("display", "flex", "important");
    panel.style.setProperty("flex-direction", "column", "important");
    toggle.style.setProperty("display", "none", "important");
    status.textContent = "";
    load();
    if (refreshTimer === null) refreshTimer = setInterval(load, 60000);
  }

  function closeGreetingPanel() {
    panel.classList.remove("tgw-open");
    panel.style.setProperty("display", "none", "important");
    toggle.style.setProperty("display", "inline-block", "important");
    if (refreshTimer !== null) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }

  toggle.addEventListener("click", openGreetingPanel);
  close.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    closeGreetingPanel();
  });
  const visitorStorageKey = "tarkovinfo_greeting_visitor_id";
  let visitorId = "";
  try {
    visitorId = localStorage.getItem(visitorStorageKey) || "";
    if (!/^[a-f0-9-]{36}$/i.test(visitorId)) {
      visitorId = crypto.randomUUID();
      localStorage.setItem(visitorStorageKey, visitorId);
    }
  } catch {
    visitorId = crypto.randomUUID();
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const username = input.value.trim();
    if (!username) {
      status.textContent = "Enter your username first.";
      input.focus();
      return;
    }
    send.disabled = true;
    status.textContent = "";
    try {
      const response = await fetch("/api/greetings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Greeting-Visitor": visitorId },
        body: JSON.stringify({ username, emoji: emoji.value, phrase: phrase.value })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not send greeting.");
      render(Array.isArray(data.greetings) ? data.greetings : []);
      input.value = "";
      status.textContent = "Hello sent! 👋 You can say hello again in 12 hours.";
    } catch (error) {
      status.textContent = error.message || "Could not send greeting.";
    } finally {
      send.disabled = false;
    }
  });

  // On phones, place all five homepage actions in one shared action row.
  // Return the greeting control to its original floating position on desktop.
  const homeActions = document.querySelector(".home-top-actions");
  function syncGreetingLayout() {
    const isMobile = window.matchMedia("(max-width: 700px)").matches;
    if (isMobile) {
      closeGreetingPanel();
      if (homeActions && root.parentElement !== homeActions) homeActions.appendChild(root);
    } else {
      if (homeFrame && root.parentElement !== homeFrame) homeFrame.appendChild(root);
      openGreetingPanel();
    }
  }
  syncGreetingLayout();
  window.addEventListener("resize", syncGreetingLayout);
})();
