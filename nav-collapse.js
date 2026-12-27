/* TarkovInfo navigation collapse control — shared across all pages. */
(() => {
  // Enforce the single TarkovInfo green-T favicon across every section.
  const applyTarkovInfoFavicon = () => {
    const iconUrl = new URL('/favicon.svg?v=green-t-20261225', location.origin).href;
    document.querySelectorAll('link[rel~="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]').forEach(link => {
      link.href = iconUrl;
      if (link.rel.toLowerCase().includes('icon')) link.type = 'image/svg+xml';
    });
    if (!document.querySelector('link[rel~="icon"]')) {
      const icon = document.createElement('link');
      icon.rel = 'icon'; icon.type = 'image/svg+xml'; icon.href = iconUrl;
      document.head.appendChild(icon);
    }
    if (!document.querySelector('link[rel="apple-touch-icon"]')) {
      const icon = document.createElement('link');
      icon.rel = 'apple-touch-icon'; icon.href = iconUrl;
      document.head.appendChild(icon);
    }
  };
  applyTarkovInfoFavicon();
  // One-time cleanup of retired Behind Enemy Lines local save data on next site visit.
  try {
    localStorage.removeItem('tarkovInfoBehindEnemyLines_v1');
    localStorage.removeItem('tarkovInfoBehindEnemyLines_v1::guest');
  } catch (_) {}

  // Keep the floating Twitch panel genuinely closed on mobile, even if site CSS
  // overrides the browser's default [hidden] display behaviour.
  if (!document.getElementById('ti-twitch-hidden-style')) {
    const style = document.createElement('style');
    style.id = 'ti-twitch-hidden-style';
    style.textContent = '#ti-twitch-panel[hidden],#ti-twitch-dock .ti-twitch-chat[hidden]{display:none!important}';
    document.head.appendChild(style);
  }

  // Site-wide floating ClownPrince Twitch player (available on every section).
  if (!document.getElementById('ti-twitch-dock')) {
    const dock = document.createElement('aside');
    dock.id = 'ti-twitch-dock';
    dock.className = 'ti-twitch-dock';
    dock.innerHTML = '<button class="ti-twitch-launch" type="button" aria-expanded="false" aria-controls="ti-twitch-panel"><span class="ti-twitch-live-dot"></span><span>WATCH CLOWNPRINCE LIVE</span><span class="ti-twitch-chevron">▲</span></button><section class="ti-twitch-panel" id="ti-twitch-panel" hidden aria-label="ClownPrince Twitch stream"><div class="ti-twitch-panel-head"><strong><span class="ti-twitch-live-dot"></span> CLOWNPRINCE</strong><div><button class="ti-twitch-chat-toggle" type="button" aria-pressed="false">CHAT</button><a href="https://www.twitch.tv/clownprince" target="_blank" rel="noopener noreferrer">OPEN ↗</a><button class="ti-twitch-close" type="button" aria-label="Minimise Twitch player">−</button></div></div><div class="ti-twitch-video"><iframe title="ClownPrince Twitch livestream" allowfullscreen="true" scrolling="no" allow="autoplay; fullscreen"></iframe></div><div class="ti-twitch-chat" hidden><iframe title="ClownPrince Twitch chat" scrolling="no"></iframe></div></section>';
    document.body.appendChild(dock);
    const launch = dock.querySelector('.ti-twitch-launch');
    const panel = dock.querySelector('.ti-twitch-panel');
    const video = dock.querySelector('.ti-twitch-video iframe');
    const chatWrap = dock.querySelector('.ti-twitch-chat');
    const chatFrame = chatWrap.querySelector('iframe');
    const chatToggle = dock.querySelector('.ti-twitch-chat-toggle');
    const parent = encodeURIComponent(location.hostname);
    video.src = 'https://player.twitch.tv/?channel=clownprince&parent=' + parent + '&autoplay=false&muted=true';
    chatFrame.src = 'https://www.twitch.tv/embed/clownprince/chat?parent=' + parent + '&darkpopout';
    const setOpen = open => {
      const isOpen = Boolean(open);
      panel.hidden = !isOpen;
      panel.style.setProperty('display', isOpen ? 'block' : 'none', 'important');
      launch.setAttribute('aria-expanded', String(isOpen));
      launch.querySelector('.ti-twitch-chevron').textContent = isOpen ? '▼' : '▲';
    };
    // Start minimised on every device. The user can open it manually.
    // Explicit inline display prevents any page stylesheet or app viewport from overriding this.
    setOpen(false);
    launch.addEventListener('click', () => setOpen(panel.hidden));
    dock.querySelector('.ti-twitch-close').addEventListener('click', () => setOpen(false));
    chatToggle.addEventListener('click', () => { const show = chatWrap.hidden; chatWrap.hidden = !show; chatToggle.setAttribute('aria-pressed', String(show)); chatToggle.textContent = show ? 'HIDE CHAT' : 'CHAT'; });
  }

  const nav = document.querySelector('header nav.nav');
  const links = nav?.querySelector('.navlinks');
  if (!nav || !links) return;

  // Add the Recipes destination to every shared navigation without editing every page.
  const recipesNavLink = [...links.querySelectorAll('a')].find(a => (a.getAttribute('href') || '').split('?')[0].replace(/^\\//, '').endsWith('recipes.html')) || null;
  if (!recipesNavLink) {
    const recipesLink = document.createElement('a');
    recipesLink.href = '/recipes.html';
    recipesLink.textContent = 'Recipes';
    links.appendChild(recipesLink);
  }
  const currentPage = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const activeRecipesLink = [...links.querySelectorAll('a')].find(a => (a.getAttribute('href') || '').split('?')[0].replace(/^\\//, '').endsWith('recipes.html'));
  if (activeRecipesLink && currentPage === 'recipes.html') {
    activeRecipesLink.classList.add('active');
    activeRecipesLink.setAttribute('aria-current', 'page');
  }

  const mobileViewport = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  const KEY = mobileViewport
    ? 'tarkovinfo-navigation-collapsed-mobile'
    : 'tarkovinfo-navigation-collapsed-desktop';
  let collapsed = mobileViewport;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved !== null) collapsed = saved === '1';
    else if (!mobileViewport) collapsed = localStorage.getItem('tarkovinfo-navigation-collapsed') === '1';
  } catch (_) {}

  let toggle = nav.querySelector('.nav-toggle');
  if (!toggle) {
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nav-toggle';
    nav.appendChild(toggle);
  }
  toggle.setAttribute('aria-controls', 'site-navigation-links');
  links.id = 'site-navigation-links';

  const apply = (value) => {
    collapsed = Boolean(value);
    // Set both the native hidden state and an important inline display value.
    // This prevents mobile grid rules or cached page styles from forcing the
    // navigation links to remain visible after HIDE MENU is tapped.
    if (collapsed) {
      links.setAttribute('hidden', '');
      links.style.setProperty('display', 'none', 'important');
      links.setAttribute('aria-hidden', 'true');
      links.setAttribute('inert', '');
    } else {
      links.removeAttribute('hidden');
      links.style.setProperty('display', 'grid', 'important');
      links.setAttribute('aria-hidden', 'false');
      links.removeAttribute('inert');
    }
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.textContent = collapsed ? 'SHOW MENU +' : 'HIDE MENU −';
    toggle.setAttribute('aria-label', collapsed ? 'Show site navigation' : 'Hide site navigation');
    try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch (_) {}
  };

  // Capture the tap at document level. Some mobile webviews and page-level
  // scripts interfere with button bubbling; capture ensures the menu control
  // always receives the interaction before those handlers can cancel it.
  // Use the current hidden attribute as the source of truth on every tap.
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('header nav.nav .nav-toggle') : null;
    if (target !== toggle) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    apply(!links.hasAttribute('hidden'));
  }, true);

  // Keep the menu state coherent when the device rotates or the browser
  // restores the page from its back-forward cache.
  window.addEventListener('pageshow', () => apply(links.hasAttribute('hidden')));


  // Reuse the install control already present in the shared header.
  let install = nav.querySelector('.install-app-nav');
  if (!install) {
    install = document.createElement('button');
    install.type = 'button';
    install.id = 'install-app-link';
    install.className = 'install-app-nav';
    install.textContent = 'INSTALL APP ↗';
    install.setAttribute('aria-label', 'Install TarkovInfo app');
    nav.appendChild(install);
  }

  // Mobile uses the collapsible header navigation only; no fixed bottom tab dock.
  document.getElementById('ti-mobile-dock')?.remove();

  apply(collapsed);
})();
