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

  // Add the Recipes destination to every shared navigation without editing every page.
  if (!links.querySelector('a[href="recipes.html"]')) {
    const recipesLink = document.createElement('a');
    recipesLink.href = 'recipes.html';
    recipesLink.textContent = 'Recipes';
    links.appendChild(recipesLink);
  }
  const currentPage = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const recipesNavLink = links.querySelector('a[href="recipes.html"]');
  if (recipesNavLink && currentPage === 'recipes.html') {
    recipesNavLink.classList.add('active');
    recipesNavLink.setAttribute('aria-current', 'page');
  }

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
    links.hidden = collapsed;
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.textContent = collapsed ? 'SHOW MENU +' : 'HIDE MENU −';
    toggle.setAttribute('aria-label', collapsed ? 'Show site navigation' : 'Collapse site navigation');
    try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch (_) {}
  };

  toggle.addEventListener('click', () => apply(!collapsed));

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

  // Compact five-destination dock for thumb-friendly mobile navigation.
  if (mobileViewport && !document.getElementById('ti-mobile-dock')) {
    const dock = document.createElement('nav');
    dock.id = 'ti-mobile-dock';
    dock.setAttribute('aria-label', 'Quick navigation');
    const destinations = [
      ['index.html', 'HOME'],
      ['maps.html', 'MAPS'],
      ['quests.html', 'QUESTS'],
      ['flea.html', 'FLEA'],
      ['recipes.html', 'RECIPES']
    ];
    const current = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    destinations.forEach(([href, label]) => {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      if (current === href) {
        link.setAttribute('aria-current', 'page');
        link.classList.add('active');
      }
      dock.appendChild(link);
    });
    const more = document.createElement('button');
    more.type = 'button';
    more.textContent = 'MORE';
    more.setAttribute('aria-label', 'Open full site navigation');
    more.addEventListener('click', () => {
      apply(true);
      apply(false);
      nav.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    dock.appendChild(more);
    document.body.appendChild(dock);
  }

  apply(collapsed);
})();
