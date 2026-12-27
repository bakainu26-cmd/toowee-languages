'use strict';

(() => {
  const screen = document.createElement('section');
  screen.className = 'tw-game-join';
  screen.id = 'gameJoinScreen';
  screen.hidden = true;
  screen.setAttribute('aria-labelledby', 'gameJoinTitle');
  screen.innerHTML = `
    <div class="tw-join-header"><h2 id="gameJoinTitle">Dołącz do gry</h2><button type="button">Wróć do poprzedniego widoku</button></div>
    <p class="tw-join-progress"></p>
    <form>
      <section data-step="0"><label>Kod gry<input name="code" autocomplete="off" spellcheck="false" placeholder="Kod lub link do gry"></label></section>
      <section data-step="1" hidden><label>Nazwa gracza<input name="nickname" maxlength="32" autocomplete="nickname" placeholder="Jak mamy Cię nazwać?"></label><p class="toowee-legal-note">Możesz użyć pseudonimu. Prowadzący, a w grach z rankingiem także inni gracze, mogą zobaczyć Twoją nazwę i wynik. <a href="prywatnosc.html#gry" target="_blank" rel="noopener">Prywatność w grach</a></p></section>
      <section data-step="2" hidden></section>
      <div class="tw-join-actions">
        <button type="button" data-back>Wróć</button>
        <button type="submit"><span aria-hidden="true">🐾</span> <span data-action>Dalej</span></button>
      </div>
    </form>
    <p role="status" aria-live="polite"></p>`;
  (document.querySelector('main') || document.body).append(screen);

  const form = screen.querySelector('form');
  const codeInput = form.elements.code;
  const nameInput = form.elements.nickname;
  const sections = [...form.querySelectorAll('[data-step]')];
  const submit = form.querySelector('[type=submit]');
  const back = form.querySelector('[data-back]');
  const status = screen.querySelector('[role=status]');
  const avatarPicker = window.TooWeeCatAvatars?.picker(sections[2]);
  let step = 0;
  let generation = 0;
  let busy = false;
  let room;

  function showStep(next) {
    step = next;
    sections.forEach((section, index) => { section.hidden = index !== step; });
    back.hidden = step === 0;
    screen.querySelector('.tw-join-progress').textContent =
      `Krok ${step + 1} z 3 · ${['Kod gry', 'Nazwa gracza', 'Awatar'][step]}`;
    submit.querySelector('[data-action]').textContent = step === 2 ? 'Graj' : 'Dalej';
    status.textContent = '';
    sections[step].querySelector('input,button[aria-pressed=true],button')?.focus();
  }

  function close() {
    generation++;
    busy = false;
    submit.disabled = back.disabled = false;
    avatarPicker?.disable(false);
    screen.hidden = true;
    delete document.body.dataset.gameJoin;
  }

  screen.querySelector('.tw-join-header button').onclick = () => {
    close();
    opener?.focus();
  };
  document.addEventListener('click', event => {
    if (screen.hidden) return;
    const nav = event.target.closest('#teacherSidebar button, #studentSidebar button, .site-logo-button');
    if (nav && !nav.matches('#teacherPlayEntry, #studentJoinGame')) close();
  }, true);
  let opener;

  back.onclick = () => showStep(step - 1);

  window.openTooWeeGameJoin = () => {
    generation++;
    busy = false;
    room = null;
    form.reset();
    submit.disabled = back.disabled = false;
    avatarPicker?.disable(false);
    try { avatarPicker?.set(localStorage.getItem('toowee-game-avatar') || 1); } catch {}
    opener = document.activeElement;
    document.body.dataset.gameJoin = 'open';
    screen.hidden = false;
    screen.scrollIntoView?.({block:'start'});
    showStep(0);
  };

  async function resolveRoom(value) {
    value = value.trim();
    let kind, online;
    if (/^https?:\/\//i.test(value)) {
      let url;
      try { url = new URL(value); } catch { throw Error('Nieprawidłowy link do gry.'); }
      if (url.origin !== location.origin) throw Error('Wklej link do gry z TooWee Languages.');
      const routes = {pictionary:'pictionary',room:'dice',kolekcje:'collections',pokoj:'sophie',homework:'homework'};
      const key = Object.keys(routes).find(key => url.searchParams.has(key));
      kind = routes[key];
      online = kind==='homework'&&url.searchParams.get('tryb')==='online';
      value = url.searchParams.get(key) || '';
    }
    if (/^\d{6}$/.test(value)) {
      const result = await window.tooweeAccount?.client.rpc('toowee_game_invite_resolve', {p_pin:value});
      if (result?.error) throw Error('Nie udało się sprawdzić kodu. Spróbuj ponownie.');
      if (!result?.data) throw Error('Nie znaleziono aktywnej gry z tym kodem.');
      return result.data;
    }
    if (/^P[a-f0-9]{8}$/i.test(value)) return {kind:'pictionary',code:value.toUpperCase()};
    if (/^[a-f0-9]{32}$/i.test(value)) return {kind:'dice',code:value.toLowerCase()};
    if (/^[a-f0-9]{64}$/i.test(value)) return {kind:'homework',code:value.toLowerCase(),...(online?{online}:{})};
    if (/^[a-f0-9]{8}$/i.test(value)) return {kind,code:value.toUpperCase()};
    throw Error('Sprawdź kod gry lub wklej pełny link do gry.');
  }

  async function join(room, nickname, avatar, current) {
    const {kind, code} = room;
    if (kind === 'pictionary' && window.TooWeePictionary) {
      await window.TooWeePictionary.join(code, nickname);
      return;
    }
    if (kind === 'homework' && window.joinHomeworkByCode) {
      await window.joinHomeworkByCode(code, nickname, room.online);
      return;
    }
    if (kind === 'dice') {
      try { sessionStorage.setItem('toowee-join-dice', JSON.stringify({code, nickname})); } catch {}
      const url = new URL('magic-dice-player.html', location.href);
      url.searchParams.set('room', code);
      location.assign(url.href);
      return;
    }
    const handlers = {collections:window.joinCollectionsByCode, sophie:window.joinSophieByCode};
    for (const handler of kind ? [handlers[kind]] : Object.values(handlers)) {
      if (generation !== current) return;
      if (typeof handler !== 'function') continue;
      try {
        await handler(code, nickname, avatar);
        return;
      } catch (error) {
        if (kind || !/Nie znaleziono pokoju|jednorazowej konfiguracji bazy/.test(error.message)) throw error;
      }
    }
    throw Error('Nie znaleziono pokoju. Sprawdź kod od nauczyciela.');
  }

  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    const nickname = nameInput.value.trim();
    if (step === 1) {
      if (nickname) showStep(2);
      else status.textContent = 'Wpisz nazwę gracza.';
      return;
    }
    const current = generation;
    busy = submit.disabled = back.disabled = true;
    avatarPicker?.disable(true);
    status.textContent = step === 0 ? 'Sprawdzam kod…' : 'Łączenie z grą…';
    try {
      if (step === 0) {
        const resolved = await resolveRoom(codeInput.value);
        if (current !== generation) return;
        room = resolved;
        showStep(1);
      } else {
        const avatar = avatarPicker?.value || 1;
        try { localStorage.setItem('toowee-game-avatar', String(avatar)); } catch {}
        await join(room, nickname, avatar, current);
        if (current === generation) close();
      }
    } catch (error) {
      if (current === generation) status.textContent = error.message;
    } finally {
      if (current === generation) {
        busy = submit.disabled = back.disabled = false;
        avatarPicker?.disable(false);
        if (step === 1 && !status.textContent) nameInput.focus();
      }
    }
  };

  const entry = document.getElementById('openSophieJoin');
  if (entry) entry.onclick = () => window.openTooWeeGameJoin();
  for (const event of ['toowee-account', 'toowee-role', 'toowee-tab']) {
    window.addEventListener(event, () => { if (!screen.hidden) close(); });
  }
})();
