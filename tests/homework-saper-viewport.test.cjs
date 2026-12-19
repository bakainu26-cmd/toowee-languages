const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TOOWEE_CHROMIUM?{executablePath:process.env.TOOWEE_CHROMIUM,args:['--no-sandbox']}:{})});try{
 for(const [width,height] of [[1440,900],[390,740]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  await page.route('https://toowee.test/**',async route=>{
   const name=new URL(route.request().url()).pathname;
   if(name.startsWith('/assets/')){const file=path.join(root,name.slice(1));if(fs.existsSync(file))return route.fulfill({path:file});return route.fulfill({status:404});}
   return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'});
  });
  await page.goto('https://toowee.test/');
  for(const file of ['homework.css','game-ui.css','saper-homework.css'])await page.addStyleTag({path:path.join(root,file)});
  for(const file of ['game-ui.js','dialog-close.js','homework.js'])await page.addScriptTag({path:path.join(root,file)});
  await page.evaluate(async()=>{
   let pos=0;
   const state=()=>({id:'saper-test',kind:'saper',nickname:'Ala',position:pos,correct:pos,active_seconds:0,question:{prompt:'猫'},feedback:{correct:true,solution:'kot'},saper:{count:20,student_tiles:pos?[0]:[],computer_tiles:pos?[1]:[],revealed_bombs:pos?[1]:[],student_bombs:0,computer_bombs:pos?1:0}});
   window.dispatchEvent(new CustomEvent('toowee-account',{detail:{client:{rpc:async(_,x)=>({data:x.p_action==='info'?{kind:'saper',title:'Japoński',goal:'game'}:x.p_action==='answer'?(pos++,state()):state()})}}}));
   await window.joinHomeworkByCode('a'.repeat(64),'Ala');
  });
  const board=page.locator('.saper-hw-board'),icon=page.locator('.hw-game-play>header img');
  await board.waitFor();await page.waitForFunction(()=>document.querySelector('.hw-game-play>header img')?.naturalWidth>0);
  assert((await icon.getAttribute('src')).endsWith('sbh-bomb-watercolor.png'));
  assert.equal(await page.locator('.hw-game-play>.tw-dialog-x').count(),0);
  const initial=await board.boundingBox();
  await page.locator('.saper-hw-tile').first().click();
  const question=page.locator('dialog.saper-hw-question[open]');
  await question.waitFor();assert(await question.evaluate(e=>e.matches(':modal')));
  await page.getByRole('textbox',{name:'Wpisz odpowiedź'}).fill('kot');
  await page.getByRole('button',{name:'Sprawdź odpowiedź'}).click();
  await page.getByRole('heading',{name:'Bez bomby!',exact:true}).waitFor();
  const q=await question.boundingBox(),b=await board.boundingBox();
  assert(q.width<=620.5&&q.width<=width-23&&q.height<height-20,'compact modal fits viewport');
  assert(Math.abs(q.x+q.width/2-width/2)<3&&Math.abs(q.y+q.height/2-height/2)<3,'modal centered');
  assert(Math.abs(b.width-initial.width)<2&&Math.abs(b.height-initial.height)<2,'board stays visible at original size: '+JSON.stringify({width,height,initial,b}));
  assert(await page.locator('.saper-hw-board .saper-hw-tile.open').count()===1);
  assert(await question.locator('.saper-hw-sparkles').count()===1);
  await page.getByRole('button',{name:'Dalej',exact:true}).click();
  await page.getByRole('heading',{name:'Bomba!',exact:true}).waitFor();
  await question.waitFor({state:'detached'});
  assert.equal(await page.locator('.saper-hw-board .saper-hw-tile.open').count(),2);
  assert.equal(await page.locator('.saper-hw-player.active strong').textContent(),'Ala');
  await page.close();
 }
 console.log('PASS Saper Homework classroom-style icon, centered modal, persistent board and computer reveal at desktop/mobile sizes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
