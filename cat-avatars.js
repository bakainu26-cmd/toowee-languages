'use strict';
(()=>{
 const names=['Rudy kotek','Szary kotek','Czarno-biały kotek','Syjamski kotek','Trójkolorowy kotek','Brązowy kotek'];
 const valid=value=>Number.isInteger(Number(value))&&Number(value)>=1&&Number(value)<=6?Number(value):1;
 function icon(value){const e=document.createElement('span');e.className='tw-cat-avatar';e.dataset.cat=valid(value);e.setAttribute('aria-hidden','true');return e;}
 function picker(host){const field=document.createElement('fieldset');field.className='tw-cat-picker';const legend=document.createElement('legend');legend.textContent='Wybierz swojego kotka';field.append(legend);let value=1;
 const buttons=names.map((name,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',name);b.append(icon(i+1));b.onclick=()=>set(i+1);field.append(b);return b;});
 function set(next){value=valid(next);buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===value)));}
 set(1);host.append(field);return{get value(){return value;},set,disable(disabled){buttons.forEach(b=>b.disabled=disabled);}};
 }
 window.TooWeeCatAvatars={icon,picker,valid};
})();
