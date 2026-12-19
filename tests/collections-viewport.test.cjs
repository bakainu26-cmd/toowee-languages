const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});try{
 for(const [width,height,host] of [[1440,900,false],[1280,720,true],[1024,650,false],[390,740,false]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'});
  await page.route('https://toowee.test/**',async route=>{const name=new URL(route.request().url()).pathname;if(name.startsWith('/assets/')){const file=path.join(root,name.slice(1));return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404});}return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><main></main></body></html>'});});
  await page.goto('https://toowee.test/');
  for(const file of ['collections.css','online-lobby.css','classroom-tools.css','game-ui.css'])await page.addStyleTag({path:path.join(root,file)});
  for(const file of ['game-ui.js','dialog-close.js','collections.js'])await page.addScriptTag({path:path.join(root,file)});
  await page.evaluate(async host=>{const cards=[{id:'a',title:'Mała kolekcja myszek',points:2,need:[2,0,0,0,0],sequence:[0,0]},{id:'b',title:'Zabawki na zmianę',points:5,need:[1,1,1,0,0],sequence:[0,1,2]},{id:'c',title:'Ulubione zabawki Sophisi',points:8,need:[1,1,1,1,0],sequence:[0,1,2,3]}];const player={id:'p',name:'Magda',score:4,completed:0,cards,board:Array(25).fill(-1),stash:[1,1,1,1,1]};window.testRoom={protocol:4,host,me:host?null:'p',code:'91AB2EA9',status:'playing',phase:'questions',turn_no:1,rounds:6,revision:1,server_now:new Date().toISOString(),deadline:new Date(Date.now()+60000).toISOString(),players:[{id:'p',name:'Magda'}],state:{layout:'live-v4',players:[player],baskets:[[3,0,2,2,0],[3,0,0,4,4],[4,0,4,4,0],[0,0,2,3,2],[0,0,3,2,4]],turn_order:['p'],draw_index:0},question:host?null:{id:'q',prompt:'learn about stars',options:['anioł','adwokat','uczyć się o gwiazdach','atakować']},q_no:1,questions_per_turn:3,my_quiz:{cycle:1,question_id:'q'},quiz_progress:[]};
   const client={rpc:async(_,x)=>{if(x.p_action==='answer'){window.testRoom.phase='draw';window.testRoom.revision++;window.testRoom.question=null;window.testRoom.correct_count=1;window.testRoom.draw_correct=1;}if(x.p_action==='put'){const p=window.testRoom.state.players[0];p.board[x.p_data.cell]=x.p_data.toy;p.stash[x.p_data.toy]--;window.testRoom.phase='place';window.testRoom.revision++;if(x.p_data.cell===2)p.cards[0]={id:'replacement',title:'Po trochu wszystkiego',points:11,need:[1,1,1,1,1],sequence:[0,1,2,3,4]};}return{data:structuredClone(window.testRoom)};}};
   window.dispatchEvent(new CustomEvent('toowee-account',{detail:{client,userId:host?'host':'p'}}));await window.joinCollectionsByCode('91AB2EA9','Magda');},host);
  await page.waitForFunction(()=>document.querySelector('.collection-board-grid')?.getBoundingClientRect().width>0);
  const check=async()=>{const g=await page.evaluate(()=>{const sel=['#collectionsDialog','#collectionsContent','.collection-layout','.collection-main','.collection-goals','.collection-baskets','.collection-board-grid','.collection-stash','.collection-side','.collection-side-body'];return Object.fromEntries(sel.map(s=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return[s,{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,scrollH:e.scrollHeight,clientH:e.clientHeight,scrollW:e.scrollWidth,clientW:e.clientWidth}]}));});console.log('Collections geometry',width,height,host,JSON.stringify(g));const shell=g['#collectionsDialog'],grid=g['.collection-board-grid'],main=g['.collection-main'];
   assert(Math.abs(shell.w-width)<2&&Math.abs(shell.h-height)<2,'full viewport');
   for(const name of Object.keys(g)){const a=g[name];assert(a.x>=-1&&a.y>=-1&&a.right<=width+1&&a.bottom<=height+1,name+' contained in viewport '+JSON.stringify(a));assert(a.scrollH<=a.clientH+2,name+' no vertical scroll '+JSON.stringify(a));assert(a.scrollW<=a.clientW+2,name+' no horizontal scroll '+JSON.stringify(a));}
   assert(Math.abs(grid.w-grid.h)<2,'square board');assert(grid.w>=(width>=1200?width===1280?340:440:width>=1000?300:140),'board large enough '+JSON.stringify(grid));assert(grid.bottom<=main.bottom+1);assert.equal(await page.locator('.collection-board-cell').count(),25);
   const goals=g['.collection-goals'],baskets=g['.collection-baskets'],stash=g['.collection-stash'];assert(goals.bottom<=grid.y+1,'goals above board');assert(baskets.x>=grid.right-1,'baskets beside board');assert(stash.y>=grid.bottom-1,'stash visible below board');
   const cells=await page.locator('.collection-board-cell').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().toJSON()));for(const c of cells)assert(Math.abs(c.width-c.height)<1.5,'square cell');return grid.w;
  };
  await check();
  if(!host){await page.locator('.collection-answer').first().click();await page.waitForFunction(()=>document.querySelector('.collection-layout')?.dataset.phase==='draw');await check();
    const geometry=()=>page.locator('.collection-board-grid, .collection-board-cell, .collection-stash, .collection-goals').evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}));
    await page.mouse.move(0,0);const initial=await geometry();
    for(let i=0;i<5;i++){
      const cell=page.locator('[data-board-cell="'+i+'"]');
      await cell.hover();await page.waitForTimeout(150);
      assert.deepEqual(await geometry(),initial,'no shift when hovering over the board');
      await cell.click();await page.waitForFunction(i=>document.querySelector('[data-board-cell="'+i+'"]').classList.contains('occupied'),i);
      await page.mouse.move(0,0);await page.waitForTimeout(150);
      assert.deepEqual(await geometry(),initial,'no shift after placing toy '+i);
    }
    await check();await page.locator('[data-board-cell="5"]').click();await page.waitForFunction(()=>document.querySelector('.collection-active-status')?.textContent.includes('Najpierw wybierz'));await page.mouse.move(0,0);assert.deepEqual(await geometry(),initial,'status message does not shift board');assert(await page.locator('.collection-board-tools').isVisible());assert(await page.getByRole('button',{name:'Zakończ turę',exact:true}).isVisible());}
  await page.close();
 }
 console.log('PASS Collections full viewport, large square board, compact baskets, goals and stash visible across pupil/host and mobile');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});

