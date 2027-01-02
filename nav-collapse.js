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

  // Robust mobile menu: use one delegated handler and the native hidden state.
  // Mobile starts collapsed on every page; desktop remains expanded.
  const mobileViewport = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  const KEY = mobileViewport ? 'tarkovinfo-navigation-collapsed-mobile' : 'tarkovinfo-navigation-collapsed-desktop';
  // Restore the user's last choice on both mobile and desktop. A first-time
  // mobile visit defaults to collapsed; later page loads reuse the saved state.
  let collapsed = mobileViewport;
  try {
    const savedState = localStorage.getItem(KEY);
    if (savedState !== null) collapsed = savedState === '1';
  } catch (_) {}

  let toggle = nav.querySelector('.nav-toggle');
  if (!toggle) {
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nav-toggle';
    nav.appendChild(toggle);
  }
  links.id = 'site-navigation-links';
  toggle.type = 'button';
  toggle.setAttribute('aria-controls', links.id);

  const applyMenuState = (isCollapsed) => {
    collapsed = Boolean(isCollapsed);
    links.hidden = collapsed;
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
    toggle.setAttribute('aria-label', collapsed ? 'Show site navigation' : 'Hide site navigation');
    toggle.textContent = collapsed ? 'SHOW MENU +' : 'HIDE MENU −';
    try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch (_) {}
  };

  // There must be exactly one owner of menu state. Older page headers
  // contain inline onclick handlers that mutate the DOM independently of
  // this script's `collapsed` variable. That split state caused the menu
  // to reopen/reclose unpredictably on pageshow and after navigation.
  // Remove legacy inline handlers, then bind one listener that always updates
  // the shared state, accessibility attributes, and persisted preference.
  toggle.removeAttribute('onclick');
  toggle.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    applyMenuState(!collapsed);
  });

  // Restore the tracked state, not links.hidden (CSS can force display:none
  // independently of the native hidden attribute).
  window.addEventListener('pageshow', () => {
    applyMenuState(collapsed);
  });

  applyMenuState(collapsed);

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

  // Shared Tarkov Trivia shortcut: available from every TarkovInfo page.
  if (!nav.querySelector('.tarkov-trivia-nav')) {
    const triviaLink = document.createElement('a');
    triviaLink.className = 'tarkov-trivia-nav';
    triviaLink.href = 'https://tarkov-trivia.onrender.com';
    triviaLink.target = '_blank';
    triviaLink.rel = 'noopener noreferrer';
    triviaLink.textContent = 'TARKOV TRIVIA ↗';
    triviaLink.setAttribute('aria-label', 'Open Tarkov Trivia in a new tab');
    Object.assign(triviaLink.style, {
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '31px', padding: '6px 10px', boxSizing: 'border-box',
      border: '1px solid #31532b', borderRadius: '4px',
      background: 'linear-gradient(180deg,#172016,#0d120c)',
      color: '#c9f4bf', font: '800 9px/1.2 Arial,sans-serif',
      letterSpacing: '.35px', textDecoration: 'none', whiteSpace: 'nowrap',
      cursor: 'pointer', marginLeft: '8px'
    });
    triviaLink.addEventListener('mouseenter', () => { triviaLink.style.borderColor = '#65ff35'; triviaLink.style.color = '#fff'; });
    triviaLink.addEventListener('mouseleave', () => { triviaLink.style.borderColor = '#31532b'; triviaLink.style.color = '#c9f4bf'; });
    const installControl = nav.querySelector('.install-app-nav');
    if (installControl) installControl.insertAdjacentElement('afterend', triviaLink);
    else nav.appendChild(triviaLink);
  }

  // Mobile uses the collapsible header navigation only; no fixed bottom tab dock.
  document.getElementById('ti-mobile-dock')?.remove();

})();
