'use strict';

window.appendGameInviteQr = (target, link) => {
  if (!link || typeof qrcode !== 'function') return;
  const code = qrcode(0, 'M');
  code.addData(link);
  code.make();

  const figure = document.createElement('figure');
  figure.className = 'game-invite-qr';
  const heading = document.createElement('figcaption');
  heading.textContent = 'Zeskanuj kod QR';
  const image = document.createElement('img');
  image.alt = 'Kod QR do dołączenia do gry';
  image.src = code.createDataURL(6);
  image.width = image.height = 192;
  figure.append(heading, image);
  target.append(figure);
};

window.appendGameInvitation = (target, {kind, code, link}) => {
  const panel = document.createElement('section');
  panel.className = 'game-invitation';
  const row = document.createElement('div');
  row.className = 'game-invitation-options';
  try { window.appendGameInviteQr(row, link); } catch { /* The direct room link is still available. */ }
  const pin = document.createElement('div');
  pin.className = 'game-invitation-pin';
  const heading = document.createElement('span');
  heading.textContent = 'Kod gry';
  const value = document.createElement('strong');
  value.textContent = '…';
  value.setAttribute('aria-live', 'polite');

  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.className = 'game-invitation-status';
  const copyButton = (label, getValue) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = async () => {
      const text = getValue();
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = 'Skopiowano.';
      } catch {
        const input = document.createElement('input');
        input.readOnly = true;
        input.value = text;
        input.setAttribute('aria-label', label);
        status.replaceChildren(input);
        input.focus();
        input.select();
      }
    };
    return button;
  };
  const copyCode = copyButton('Kopiuj kod', () => value.textContent);
  copyCode.disabled = true;
  pin.append(heading, value, copyCode);
  row.append(pin);

  const linkRow = document.createElement('div');
  linkRow.className = 'game-invitation-link';
  const label = document.createElement('label');
  label.textContent = 'Link do pokoju';
  const input = document.createElement('input');
  input.readOnly = true;
  input.value = link;
  input.setAttribute('aria-label', 'Link do pokoju');
  input.onclick = () => input.select();
  label.append(input);
  linkRow.append(label, copyButton('Kopiuj link', () => link));
  panel.append(row, linkRow, status);
  target.append(panel);

  const client = window.tooweeAccount?.client;
  (async () => {
    const result = await client?.rpc('toowee_game_invite_create', {p_kind: kind, p_room: code});
    if (result?.error || !/^\d{6}$/.test(result?.data || '')) throw Error('Brak kodu gry.');
    value.textContent = result.data;
    copyCode.disabled = false;
  })().catch(() => {
    value.textContent = 'Niedostępny';
    status.textContent = 'Dołącz przez QR lub link.';
  });
};
