'use strict';

(() => {
  const sidebar = document.getElementById('teacherSidebar');
  const workspace = document.getElementById('studentProfileWorkspace');
  const rolePanel = document.getElementById('adminViewPanel');
  const siteHeader = document.querySelector('.site-header');
  const language = document.getElementById('profileLanguage')?.closest('label');
  if (!sidebar || !workspace || !rolePanel || !siteHeader || !language || !document.getElementById('connectionsTitle')) return;

  const brand = document.createElement('button');
  brand.type = 'button';
  brand.className = 'teacher-sidebar-brand';
  brand.setAttribute('aria-label', 'TooWee Languages — strona główna');
  const logo = siteHeader.querySelector('.site-logo-button img').cloneNode();
  logo.alt = '';
  const brandText = siteHeader.querySelector('.site-brand-title').cloneNode(true);
  const title = document.createElement('strong');
  title.textContent = brandText.querySelector('h1').textContent;
  brandText.querySelector('h1').replaceWith(title);
  brand.append(logo, brandText);
  brand.onclick = () => window.openTooWeeHome?.();

  const roleSwitch = document.createElement('details');
  roleSwitch.className = 'teacher-role-switch';
  const roleSummary = document.createElement('summary');
  roleSummary.textContent = 'Nauczyciel';
  const arrow = document.createElement('span');
  arrow.textContent = '⌄';
  arrow.setAttribute('aria-hidden', 'true');
  roleSummary.append(arrow);
  const options = document.createElement('div');
  options.className = 'teacher-role-options';
  const signOut = document.createElement('button');
  signOut.type = 'button';
  signOut.className = 'alt';
  signOut.textContent = 'Wyloguj się';
  signOut.onclick = () => document.getElementById('logoutButton').click();
  options.append(signOut);
  options.addEventListener('click', event => {
    if (event.target.closest('button')) roleSwitch.open = false;
  });
  roleSwitch.append(roleSummary, options);
  sidebar.querySelector('h2').replaceWith(brand, roleSwitch);

  const rolePosition = document.createComment('Położenie przełącznika ról poza panelem nauczyciela');
  rolePanel.before(rolePosition);
  function syncRolePanel() {
    if (window.tooweeView === 'teacher') {
      if (rolePanel.parentNode !== options) options.prepend(rolePanel);
    } else {
      roleSwitch.open = false;
      if (rolePanel.parentNode === options) rolePosition.after(rolePanel);
    }
  }
  for (const event of ['toowee-profile', 'toowee-role', 'toowee-account']) {
    window.addEventListener(event, syncRolePanel);
  }
  syncRolePanel();

  const sectionTitle = document.getElementById('connectionsTitle');
  const banner = document.createElement('header');
  banner.className = 'teacher-profile-banner';
  const heading = document.createElement('h2');
  const profileTitle = document.getElementById('studentProfileTitle');
  const pupils = document.createElement('button');
  pupils.type = 'button';
  pupils.className = 'teacher-profile-breadcrumb';
  pupils.textContent = 'Moi uczniowie';
  pupils.onclick = () => document.getElementById('teacherListStudents').click();
  const separator = document.createElement('span');
  separator.textContent = ' · ';
  separator.setAttribute('aria-hidden', 'true');
  const pupilName = document.createElement('span');
  pupilName.setAttribute('aria-current', 'page');
  banner.append(heading, language);
  siteHeader.after(banner);

  function syncBanner() {
    const joining = document.body.dataset.gameJoin === 'open';
    const browsingLibrary = document.body.dataset.sharedLibrary === 'open';
    const home = document.body.dataset.portalHome === 'open';
    const profileOpen = !joining && !browsingLibrary && !home && !workspace.hidden;
    language.hidden = !profileOpen;
    const section = sectionTitle.textContent.trim().replace(/^Panel nauczyciela · /, '');
    const name = profileOpen ? (profileTitle?.textContent || '').replace(/^Profil ucznia\s*·\s*/, '').trim() : '';
    if (name) {
      if (pupilName.textContent !== name) pupilName.textContent = name;
      if (heading.firstChild !== pupils) heading.replaceChildren(pupils, separator, pupilName);
      return;
    }
    const title = browsingLibrary ? 'Biblioteka słówek' : joining ? 'Graj' : home ? 'Strona główna' : profileOpen ? 'Moi uczniowie' : section || 'Panel nauczyciela';
    if (heading.textContent !== title) heading.textContent = title;
  }
  const bannerObserver = new MutationObserver(syncBanner);
  bannerObserver.observe(workspace, {attributes:true, attributeFilter:['hidden']});
  bannerObserver.observe(sectionTitle, {childList:true, characterData:true, subtree:true});
  if (profileTitle) bannerObserver.observe(profileTitle, {childList:true, characterData:true, subtree:true});
  bannerObserver.observe(document.body, {attributes:true, attributeFilter:['data-portal-home','data-game-join','data-shared-library']});
  syncBanner();
  document.body.dataset.teacherLayout = 'compact';
})();
