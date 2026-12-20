'use strict';
(() => {
  function mountGamePlayerNames(count, host, {required = false, maxLength} = {}){
    const fields = [];
    count.classList.add('game-player-count');
    host.classList.add('game-player-names');
    function sync(){
      const min = Number(count.min);
      const max = Number(count.max);
      const total = Math.max(min, Math.min(max, Math.trunc(Number(count.value) || min)));
      while (host.children.length > total) host.lastElementChild.remove();
      for (let i = host.children.length; i < total; i++){
        if (!fields[i]){
          const input = document.createElement('input');
          input.type = 'text';
          input.placeholder = 'Imię gracza ' + (i + 1);
          input.setAttribute('aria-label', input.placeholder);
          input.required = required;
          if (maxLength) input.maxLength = maxLength;
          fields[i] = input;
        }
        host.append(fields[i]);
      }
    }
    count.addEventListener('input', sync);
    count.addEventListener('change', sync);
    sync();
    return host;
  }
  window.mountGamePlayerNames = mountGamePlayerNames;
})();
