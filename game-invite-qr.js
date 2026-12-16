'use strict';

window.appendGameInviteQr = (target, link) => {
  if (!link || typeof qrcode !== 'function') return;
  const code = qrcode(0, 'M');
  code.addData(link);
  code.make();

  const figure = document.createElement('figure');
  figure.className = 'game-invite-qr';
  const image = document.createElement('img');
  image.alt = 'Kod QR do dołączenia do gry';
  image.src = code.createDataURL(6);
  image.width = image.height = 192;
  const caption = document.createElement('figcaption');
  caption.textContent = 'Zeskanuj aparatem, aby dołączyć.';
  figure.append(image, caption);
  target.append(figure);
};
