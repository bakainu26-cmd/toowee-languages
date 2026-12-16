const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const dom=new JSDOM('<button id="openSophieJoin">Dołącz do gry</button>',{url:'https://example.test/app/',runScripts:'outside-only'}),w=dom.window,d=w.document,tick=()=>new Promise(r=>setTimeout(r,0));w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};for(const file of ['cat-avatars.js','game-join.js'])w.eval(fs.readFileSync(__dirname+'/../'+file,'utf8'));const dialog=d.getElementById('gameJoinScreen'),form=dialog.querySelector('form'),calls=[];let kind='collections',failure=null;w.joinCollectionsByCode=async(code,name)=>{calls.push(['collections',code,name]);if(failure)throw Error(failure);if(kind!=='collections')throw Error('Nie znaleziono pokoju.');};w.joinSophieByCode=async(code,name,avatar)=>{calls.push(['sophie',code,name,avatar]);if(kind!=='sophie')throw Error('Nie znaleziono pokoju. Sprawdź kod.');};
const advance=async()=>{form.dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();};
async function submit(code){
 d.getElementById('openSophieJoin').click();
 assert(!form.querySelector('[data-step="0"]').hidden);
 assert(form.querySelector('[data-step="1"]').hidden);
 form.elements.code.value=code;
 await advance();
 if(form.querySelector('[data-step="1"]').hidden)return;
 form.elements.nickname.value=' Magda ';
 await advance();
 assert(!form.querySelector('[data-step="2"]').hidden);
 assert.equal(form.querySelector('[data-action]').textContent,'Graj');
 form.querySelectorAll('.tw-cat-picker button')[4].click();
 await advance();
}

(async()=>{d.getElementById('openSophieJoin').click();assert(!dialog.hidden);assert(!/Saszetki|Kolekcje|Magic Dice/.test(dialog.textContent));await submit('abcdef12');assert.deepEqual(calls.pop(),['collections','ABCDEF12','Magda']);assert(dialog.hidden);kind='sophie';await submit('https://example.test/app/?pokoj=abcdef12');assert.equal(calls.at(-1)[0],'sophie');assert(dialog.hidden);calls.length=0;w.tooweeAccount={client:{rpc:async()=>({data:{kind:'sophie',code:'ABCDEF12'}})}};await submit('482761');assert.deepEqual(calls.splice(0),[['sophie','ABCDEF12','Magda',5]]);assert(dialog.hidden);failure='Pokój jest pełny.';await submit('ABCDEF12');assert.equal(calls.length,1);assert(dialog.textContent.includes('Pokój jest pełny.'));failure=null;kind='none';await submit('abcdef12');assert(dialog.textContent.includes('Nie znaleziono pokoju'));calls.length=0;await submit('wrong');assert.equal(calls.length,0);await submit('https://foreign.example/?pokoj=abcdef12');assert.equal(calls.length,0);w.dispatchEvent(new w.Event('toowee-account'));assert(dialog.hidden);w.close();console.log('PASS neutral join: shared entry, code/link normalization, game routing, full-room/unknown/invalid errors, account cleanup');})().catch(e=>{console.error(e);process.exit(1)});
