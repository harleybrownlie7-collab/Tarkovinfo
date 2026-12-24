/* TarkovInfo navigation collapse control — shared across all pages. */
(() => {
  // One-time cleanup of retired Behind Enemy Lines local save data on next site visit.
  try {
    localStorage.removeItem('tarkovInfoBehindEnemyLines_v1');
    localStorage.removeItem('tarkovInfoBehindEnemyLines_v1::guest');
  } catch (_) {}

  const nav = document.querySelector('header nav.nav');
  const links = nav?.querySelector('.navlinks');
  if (!nav || !links) return;

  const mobileViewport = window.matchMedia('(max-width: 700px)').matches;
  const KEY = mobileViewport
    ? 'tarkovinfo-navigation-collapsed-mobile'
    : 'tarkovinfo-navigation-collapsed-desktop';
  let collapsed = mobileViewport;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved !== null) collapsed = saved === '1';
    else if (!mobileViewport) collapsed = localStorage.getItem('tarkovinfo-navigation-collapsed') === '1';
  } catch (_) {}

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'nav-toggle';
  toggle.setAttribute('aria-controls', 'site-navigation-links');
  links.id = 'site-navigation-links';

  const apply = (value) => {
    collapsed = Boolean(value);
    links.hidden = collapsed;
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.textContent = collapsed ? 'SHOW MENU +' : 'HIDE MENU −';
    toggle.setAttribute('aria-label', collapsed ? 'Show site navigation' : 'Collapse site navigation');
    try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch (_) {}
  };

  toggle.addEventListener('click', () => apply(!collapsed));
  const install = document.createElement('button');
  install.type = 'button';
  install.id = 'install-app-link';
  install.className = 'install-app-nav';
  install.textContent = 'INSTALL APP ↗';
  install.setAttribute('aria-label', 'Install TarkovInfo app');
  nav.appendChild(install);
  nav.appendChild(toggle);
  apply(collapsed);
})();
