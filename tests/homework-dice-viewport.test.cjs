const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({headless:true});try{
 for(const [width,height] of [[1440,900],[1024,650],[390,740]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  await page.route('https://toowee.test/**',async route=>{const name=new URL(route.request().url()).pathname;if(name.startsWith('/assets/')){const file=path.join(root,name.slice(1));return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404});}return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body><main><div id="gameResult"></div></main></body></html>'});});
  await page.goto('https://toowee.test/');
  for(const file of ['homework.css','magic-dice.css','game-ui.css'])await page.addStyleTag({path:path.join(root,file)});
  for(const file of ['game-ui.js','dialog-close.js','magic-dice.js','homework.js'])await page.addScriptTag({path:path.join(root,file)});
  const geometry=async(size)=>{const boxes=await page.locator('#magicDiceGame .magic-board').evaluate(board=>({board:board.getBoundingClientRect().toJSON(),cells:[...board.children].map(c=>c.getBoundingClientRect().toJSON())}));assert.equal(boxes.cells.length,size*size);assert(Math.abs(boxes.board.width-boxes.board.height)<2,'square board');for(let i=0;i<boxes.cells.length;i++){const c=boxes.cells[i];assert(Math.abs(c.width-c.height)<2,'square cell');assert(c.right<=boxes.board.right&&c.bottom<=boxes.board.bottom);if(i%size)assert(c.left-boxes.cells[i-1].right>=3,'horizontal gap');if(i>=size)assert(c.top-boxes.cells[i-size].bottom>=3,'vertical gap');}};
  for(const size of [3,4,5]){
   await page.evaluate(size=>window.TooweeMagicDice.start([{word:'cat',translation:'kot'},{word:'dog',translation:'pies'}],{size,quota:1,isActive:()=>true,direction:'toPolish',language:'English',classroomPlayers:['A','B'],onFinish:()=>{}}),size);
   await geometry(size);await page.evaluate(()=>window.TooweeMagicDice.finish());await geometry(size);await page.evaluate(()=>window.TooweeMagicDice.reset());
  }
  await page.evaluate(async()=>{const code='a'.repeat(64),state={id:'dice-1',kind:'dice',nickname:'Ala',position:0,correct:0,dice:{size:4,quota:1,lang:'English',questions:[{prompt:'cat',answer:'kot'},{prompt:'dog',answer:'pies'}],stats:{},revision:0}};window.saved=null;window.dispatchEvent(new CustomEvent('toowee-account',{detail:{client:{rpc:async(_,x)=>{if(x.p_action==='info')return{data:{kind:'dice',title:'Animals',goal:'game'}};if(x.p_action==='dice_sync'){window.saved=x.p_data.stats;state.dice.stats=window.saved;state.dice.revision=x.p_data.revision;}return{data:state};}}}}));await window.joinHomeworkByCode(code,'Ala');});
  await page.locator('.hw-game-play #magicDiceGame .magic-board').waitFor();await geometry(4);assert.equal(await page.locator('.hw-game-play .magic-classroom-preview').count(),0);
  await page.waitForFunction(()=>window.saved?.resume?.board?.length===16);
  await page.evaluate(()=>{const prompt=document.querySelector('.magic-prompt').textContent;[...document.querySelectorAll('.magic-answers button')].find(b=>b.textContent.includes(prompt==='cat'?'kot':'pies')).click();});
  await page.locator('.magic-offers').waitFor();await page.waitForFunction(()=>window.saved?.resume?.phase==='place');
  await geometry(4);await page.close();
 }
 console.log('PASS Magic Dice square boards, equal gaps, classroom/finished sizes and shared solo Homework engine');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
