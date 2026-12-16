const {JSDOM}=require(process.env.TOOWEE_JSDOM_MODULE||'jsdom'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');const root=path.join(__dirname,'../'),html=fs.readFileSync(root+'index.html','utf8').replace(/<script[\s\S]*?<\/script>/g,'');const dom=new JSDOM(html,{url:'https://example.test/',runScripts:'outside-only'}),w=dom.window,d=w.document,el=id=>d.getElementById(id);const tick=()=>new Promise(r=>setTimeout(r,35));let prefs={},displayName='Lektor';let groups=[],calls=[],selectedSet,chosen,generated;const profiles=[{id:'p',first_name:'Uczeń',last_name:'Test',student_id:null}];const material={groups,folders:[{id:'mf',profile_id:'p',name:'Manga',lang:'Japanese'}],sets:[{id:'set',name:'Rozdział 1',profile_id:'p',folder_id:'mf',lang:'Japanese',words:1}],overview:{words:5,games:2}};const client={rpc:async(name,args)=>{calls.push({name,...args});if(name==='toowee_teacher'){if(args.p_action==='group_create')groups.push({id:'g',name:args.p_data.name,students:args.p_data.students,lang:args.p_data.lang});return{data:{...material,groups}};}if(name==='toowee_group_vocabulary')return{data:{folders:[{id:'group-folder'}]}};if(args.p_action==='settings_save'){prefs=args.p_data.preferences;displayName=args.p_data.display_name;return{data:{saved:true}};}if(args.p_action==='profile_load')return{data:{folder_id:args.p_data.set_id||'set',words:args.p_data.lang==='English'?[]:[{word:'猫',reading:'ねこ',translation:'kot'}]}};return{data:{account:{role:'teacher',display_name:displayName,preferences:prefs},profiles,students:[],teachers:[],sources:[]}};}};client.from=()=>{let ids=[],owner;const q={select(){return q},eq(k,v){if(k==='owner_id')owner=v;return q},in(k,v){ids=v;return q},order(){return q},range:async()=>({data:[{id:'word',owner_id:'t',folder_id:'set',lang:'Japanese',word:'猫',translation:'kot'},{id:'foreign',owner_id:'t',folder_id:'other-set',lang:'Japanese',word:'秘密',translation:'sekret'}].filter(x=>x.owner_id===owner&&(!ids.length||ids.includes(x.folder_id)))})};return q;};w.openSophieForStudentProfile=async ctx=>{generated=ctx};w.renderLibrary=()=>{};w.chooseLanguage=lang=>{chosen=lang};w.tab=()=>{};w.openProfileStatistics=async(id,lang)=>{selectedSet={id,lang}};w.eval(fs.readFileSync(root+'accounts.js','utf8'));w.eval(fs.readFileSync(root+'language-flags.js','utf8'));w.eval(fs.readFileSync(root+'teacher-panel.js','utf8'));w.eval(fs.readFileSync(root+'material-views.js','utf8'));
(async()=>{
 w.dispatchEvent(new w.CustomEvent('toowee-account',{detail:{userId:'t',client}}));await tick();
 el('teacherEntry-Japanese').click();await tick();
 const area=el('studentMaterialFolders');
 const cards=(root)=>[...root.querySelectorAll('.material-set-open')].map(n=>n.textContent);
 const headings=(root)=>[...root.querySelectorAll(':scope > h4')].map(n=>n.textContent);
 const folderCards=(root,id)=>cards(root.querySelector('[data-navigation-folder="'+id+'"]'));
 const rootCards=(root)=>[...root.querySelectorAll(':scope > .material-set-card > .material-set-open')].map(n=>n.textContent);
 const profile={id:'p',lang:'Japanese',set_id:'all',default_set_id:'default',total:3};
 // Same names but different IDs: both must remain accessible, each exactly once.
 material.folders.push({id:'mf2',profile_id:'p',name:'Christmas',lang:'Japanese'});
 material.sets.push({id:'set2',name:'Rozdział 1',profile_id:'p',folder_id:'mf2',lang:'Japanese',words:1});
 await w.renderStudentMaterialFolders(profile);await tick();
 assert.deepEqual(headings(area),['Foldery']);
 assert.deepEqual(folderCards(area,'mf'),['Rozdział 1 · 1 słówek']);
 assert.deepEqual(folderCards(area,'mf2'),['Rozdział 1 · 1 słówek']);
 assert.equal(cards(area).length,2);
 // A hidden auto-folder's default list and a genuinely unassigned list stay accessible at the root.
 material.folders.push({id:'auto-folder',profile_id:'p',name:'Słówka bez zestawu',lang:'Japanese'});
 material.sets.push({id:'default',profile_id:'p',folder_id:'auto-folder',name:'Uczeń · Materiały',lang:'Japanese',words:2},{id:'loose',name:'Bez folderu',profile_id:'p',folder_id:null,lang:'Japanese',words:3});
 const shared={folders:[{id:'sf',name:'Shared folder',lang:'Japanese',shared:true}],
 sets:[{id:'shared-folder-list',name:'Shared in folder',folder_id:'sf',lang:'Japanese',shared:true,words:4},
 {id:'shared-target-list',name:'Shared in own folder',folder_id:'mf',lang:'Japanese',shared:true,direct:true,words:5},
 {id:'shared-loose',name:'Shared root',folder_id:null,lang:'Japanese',shared:true,direct:true,words:6}]};
 await w.renderStudentMaterialFolders({...profile,shared});await tick();
 assert.deepEqual(headings(area),['Foldery','Listy słówek']);
 assert.equal(area.querySelectorAll(':scope > details').length,3);
 assert.deepEqual(folderCards(area,'mf'),['Rozdział 1 · 1 słówek','Shared in own folder · 5 słówek']);
 assert.deepEqual(folderCards(area,'sf'),['Shared in folder · 4 słówek']);
 assert.deepEqual(rootCards(area),['Uczeń · Materiały · 2 słówek','Bez folderu · 3 słówek','Shared root · 6 słówek']);
 assert.equal(cards(area).length,7);
 area.previousElementSibling.querySelector('[data-mode="list"]').click();await tick();
 assert.equal(area.dataset.materialView,'list');assert.equal(cards(area).length,7);
 // Moving a single list into a folder changes its location, not the number of cards.
 material.sets.find(s=>s.id==='loose').folder_id='mf2';
 await w.renderStudentMaterialFolders({...profile,shared});await tick();
 assert(!rootCards(area).some(n=>n.startsWith('Bez folderu')));
 assert(folderCards(area,'mf2').includes('Bez folderu · 3 słówek'));assert.equal(cards(area).length,7);
 // Global vocabulary catalog uses the same folder/root partition.
 el('teacherEntry-all-vocabulary').click();await tick();
 el('teacherVocabularyContent').querySelector('[data-catalog-language="Japanese"]').click();await tick();
 const catalog=el('teacherVocabularyContent');
 assert.deepEqual(headings(catalog),['Wszystkie słówka · Japoński','Foldery']);
 assert.deepEqual(rootCards(catalog),[]);
 assert.equal(cards(catalog).length,4);
 material.sets.find(s=>s.id==='loose').folder_id=null;
 el('teacherEntry-all-vocabulary').click();await tick();
 catalog.querySelector('[data-catalog-language="Japanese"]').click();await tick();
 assert.deepEqual(rootCards(catalog),['Bez folderu · 3 słówek']);
 assert.equal(cards(catalog).length,4);
 console.log('PASS material organization: no duplicate own/shared cards, same-name IDs preserved, hidden auto-folder fallback, move and global view');
 w.dispatchEvent(new w.Event('pagehide'));await tick();w.close();
})().catch(e=>{console.error(e);w.close();process.exitCode=1});
