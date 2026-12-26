'use strict';
(()=>{let frame=0;const fitted=new WeakSet();function fit(d){if(!d.open||d.dataset.dialogLayout==='viewport')return;d.style.zoom='1';d.style.maxHeight='none';d.style.height='fit-content';d.style.overflow='visible';const h=Math.max(d.scrollHeight,d.getBoundingClientRect().height),w=Math.max(d.scrollWidth,d.getBoundingClientRect().width),scale=Math.min(1,(innerHeight-28)/Math.max(1,h),(innerWidth-24)/Math.max(1,w));d.style.zoom=String(scale);d.style.maxWidth=(innerWidth-24)/scale+'px';}
let scrollLock=null;
function syncScrollLock(){const open=[...document.querySelectorAll('dialog[open]:not([data-game-page])')];if(open.length&&!scrollLock){scrollLock={x:scrollX,y:scrollY,body:document.body.style.cssText,html:document.documentElement.style.overflow};Object.assign(document.body.style,{position:'fixed',top:-scrollLock.y+'px',left:-scrollLock.x+'px',width:'100%',overflow:'hidden'});document.documentElement.style.overflow='hidden';}else if(!open.length&&scrollLock){const old=scrollLock;scrollLock=null;document.body.style.cssText=old.body;document.documentElement.style.overflow=old.html;window.scrollTo(old.x,old.y);}}
document.addEventListener('wheel',e=>{const top=[...document.querySelectorAll('dialog[open]')].at(-1);if(top&&!top.contains(e.target))e.preventDefault();},{capture:true,passive:false});
document.addEventListener('close',syncScrollLock,true);
function markCloseIcons(dialog) {
  for (const button of dialog.querySelectorAll('button')) {
    if (button.closest('dialog') !== dialog || !/^[×✕✖]$/.test(button.textContent.trim())) continue;
    const label = button.getAttribute('aria-label') || button.title;
    if (label && !/^(Zamknij|Wyjdź)(\s|$)/i.test(label)) continue;
    button.classList.add('tw-close-icon');
    if (!button.hasAttribute('aria-label')) button.setAttribute('aria-label', label || 'Zamknij okno');
  }
}
function update(){frame=0;syncScrollLock();for(const d of document.querySelectorAll('dialog[open]')){markCloseIcons(d);if(d.dataset.dismissible!=='false'&&!d.querySelector(':scope>.tw-dialog-x,:scope>.dialog-close,:scope>.sbh-close,[data-dialog-close]')&&!d.querySelector('.tw-close-icon,.tw-game-exit')){const x=document.createElement('button');x.type='button';x.textContent='×';x.className='tw-dialog-x';x.setAttribute('aria-label','Zamknij okno');x.onclick=()=>{const e=new Event('cancel',{cancelable:true});if(d.dispatchEvent(e))d.close();};d.prepend(x);}if(!fitted.has(d)){fitted.add(d);d.addEventListener('load',schedule,true);d.addEventListener('input',schedule);}fit(d);}}
function schedule(){if(!frame)frame=requestAnimationFrame(update);}new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['open','hidden']});window.addEventListener('resize',schedule);schedule();window.fitTooWeeDialogs=schedule;
})();
