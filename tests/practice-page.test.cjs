const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require(process.env.TOOWEE_JSDOM_MODULE||'jsdom');
const dom=new JSDOM('<main><div id="teacherPanel-resources"></div></main>',{url:'https://test.local',runScripts:'outside-only'});
const w=dom.window,d=w.document;
const scheduled=[];
w.setTimeout=(run,delay)=>{scheduled.push({run,delay});};
w.HTMLDialogElement.prototype.show=function(){this.setAttribute('open','');};
w.HTMLDialogElement.prototype.showModal=function(){assert.fail('practice must open as a page');};
w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
for(const file of ['game-ui.js','material-study.js','exercise-sets-core.js','exercise-sets.js']){
 w.eval(fs.readFileSync(__dirname+'/../'+file,'utf8'));
}
const button=(root,label)=>[...root.querySelectorAll('button')].find(b=>b.textContent===label);
function answerAndAdvance(page,automatic=false){
 const field=page.querySelector('form input');
 assert.equal(d.activeElement,field);
 field.value='kot';
 // requestSubmit performs the form action used for implicit Enter submission.
 field.form.requestSubmit();
 assert.match(page.textContent,/Dobrze/);
 assert.equal(d.activeElement,field);
 assert(field.readOnly);
 assert.equal(field.form.dataset.writeResult,'correct');
 const timer=scheduled.shift();
 assert.equal(timer.delay,1000);
 if(automatic)timer.run();else{field.form.requestSubmit();timer.run();}
 assert.match(page.textContent,/dog/);
 assert.equal(d.activeElement,page.querySelector('form input'));
 assert.equal(page.querySelector('form input').value,'');
}
(async()=>{
 const words=[{word:'cat',translation:'kot'},{word:'dog',translation:'pies'}];
 await w.openMaterialStudy('set','words',async()=>({name:'Words',lang:'English',words}));
 const material=d.querySelector('#materialStudyDialog[data-game-page][open]');
 assert(material);
 assert.equal(material.querySelector('.tw-study-stack'),null);
 button(material,'Wpisz słowo').click();
 assert(material.querySelector('.tw-study-stack'));
 answerAndAdvance(material,true);
 material.querySelector('.tw-study-star').click();
 assert.equal(material.querySelector('.tw-study-star').getAttribute('aria-pressed'),'true');
 button(material,'Tylko trudne (1)').click();
 assert.match(material.textContent,/dog/);
 assert(!material.textContent.includes('cat'));
 material.querySelector('[role=switch]').click();
 assert.equal(material.dataset.studyImages,'true');
 await w.openMaterialStudy('set','words',async()=>({name:'Words',lang:'English',words}));
 assert.equal(material.querySelector('.tw-study-stack'),null);
 button(material,'Wpisz słowo').click();
 assert.equal(material.dataset.studyImages,'true');
 button(material,'Tylko trudne (1)').click();
 assert.match(material.textContent,/dog/);
 material.querySelector('.tw-study-star').click();
 assert.match(material.textContent,/Nie masz tu jeszcze/);
 button(material,'Quiz').click();
 assert.equal(material.querySelector('.tw-study-stack'),null);
 assert(material.querySelector('.material-study-answers button'));
 material.dispatchEvent(new w.Event('cancel',{cancelable:true}));
 assert(!material.open);

 w.tooweeView='teacher';
 w.TooweeGameCards={config:{},decorate:(item,kind)=>{item.dataset.kind=kind;}};
 w.TooweeQuestions={check:(card,value)=>card.answer===value};
 const set={id:'animals',title:'Animals',lang:'English',mine:true,format:'write',cards:words.map((word,index)=>({id:String(index),type:'question',prompt:word.word,answer:word.translation,wrong:[]}))};
 w.dispatchEvent(new w.CustomEvent('toowee-account',{detail:{userId:'teacher',client:{rpc:async()=>({data:set})}}}));
 await w.restoreExerciseSetsNavigation({view:'detail',id:set.id});
 await button(d,'Zagraj').onclick();
 const picker=d.querySelector('[data-game-page][open]');
 assert(picker);
 const write=picker.querySelector('[data-kind="write"] button');
 assert(write,picker.textContent);
 await write.onclick();
 const practice=d.querySelector('#exercisePracticeDialog[data-game-page][open]');
 assert(practice);
 await button(practice,'Rozpocznij grę →').onclick();
 answerAndAdvance(practice);
 const lastAnswer=practice.querySelector('form input');
 lastAnswer.value='wrong';
 lastAnswer.form.requestSubmit();
 assert.match(practice.textContent,/Poprawna odpowiedź: pies/);
 assert.equal(lastAnswer.form.dataset.writeResult,'incorrect');
 assert.equal(lastAnswer.getAttribute('aria-invalid'),'true');
 const timer=scheduled.shift();
 assert.equal(timer.delay,3000);
 timer.run();
 assert.match(practice.textContent,/Koniec ćwiczenia/);
 console.log('PASS full-page material and exercise practice, with two-stage submission and focus');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>w.close());
