'use strict';
// Physical keys are local preferences. The simulator, replays and online peers
// still use the same logical controls, regardless of the driver's layout.
const keyGroups=[
 ['Drive',[
  ['w','Forward','KeyW','ArrowUp'],['s','Backward','KeyS','ArrowDown'],
  ['a','Left','KeyA','ArrowLeft'],['d','Right','KeyD','ArrowRight'],
  ['v','Reverse straight','KeyV'],['shift','Precision','Shift']
 ]],
 ['Match',[
  ['x','Score','KeyX','Space'],['b','Drop','KeyB'],['l','Match load','KeyL'],
  ['c','Camera','KeyC'],['pause','Pause','Escape']
 ]],
 ['Lift & intake',[
  ['i','Lift up','KeyI'],['k','Lift down','KeyK'],['o','Open claw','KeyO'],
  ['p','Close claw','KeyP'],['e','Intake / grip','KeyE'],['eject','Eject','KeyH'],
  ['g','Rear feed / reverse','KeyG']
 ]],
 ['Mechanisms',[
  ['f','Flip pin','KeyF'],['r','Flip cup','KeyR'],['q','Pulse toggle','KeyQ'],
  ['rev','Toggle left','KeyZ'],['fwd','Toggle right','KeyT']
 ]]
];
const keyRows=keyGroups.flatMap(([,rows])=>rows);
const defaultKeys=Object.fromEntries(keyRows.flatMap(([id,,a,b])=>b?[[id,a],[id+'Alt',b]]:[[id,a]]));
const keyNames={ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Escape:'Esc',Space:'Space',Shift:'Shift',
 BracketLeft:'[',BracketRight:']',Minus:'-',Equal:'=',Comma:',',Period:'.',Slash:'/',Backslash:'\\',Backquote:'`',
 Semicolon:';',Quote:"'",Enter:'Enter',Home:'Home',End:'End',PageDown:'PgDn',PageUp:'PgUp',Insert:'Ins',Delete:'Del',Backspace:'Bksp'};
function keyName(code){return keyNames[code]||code.replace(/^(Key|Digit)/,'').replace('Numpad','Num ')}
function supportedKey(code){
 return typeof code==='string'&&(Object.hasOwn(keyNames,code)||/^(Key[A-Z]|Digit[0-9]|Numpad([0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter))$/.test(code));
}
function validKeys(value){
 if(!value||typeof value!=='object')return {...defaultKeys};
 const layout={...defaultKeys};
 for(const id of Object.keys(layout))if(Object.hasOwn(value,id))layout[id]=value[id];
 if(!Object.values(layout).every(supportedKey)||new Set(Object.values(layout)).size!==Object.keys(layout).length
    ||Object.entries(layout).some(([id,code])=>code==='Escape'&&id!=='pause'))return {...defaultKeys};
 return layout;
}
function keyText(id){return keyName(cfg.bindings[id])}
function keyPair(a,b){return keyText(a)+' / '+keyText(b)}
function driveLabel(alt=''){
 const labels=['w','a','s','d'].map(id=>keyText(id+alt));
 return labels.join(labels.every(k=>k.length===1)?'':' ');
}
function keyboardHints(model,inGame){
 const bot={model},nov=model==='tpsmo',through=hasThroughIntake(bot);
 return [[driveLabel(),'Drive'],[keyText('v'),'Reverse'],
  [keyPair('e',through?'g':'eject'),through?'Rear intake / reverse':jawOnly(bot)?'Grip / release':'Intake / eject'],
  ...(nov?[[keyText('g'),'Rear intake']]:[]),
  ...(hasFixedRollers(bot)?[]:[[keyPair('o','p'),'Claw']]),[keyPair('i','k'),'Lift'],[keyText('x'),'Score'],
  [keyPair('f','r'),'Flip pin / cup'],...(nov?[]:[[keyText('q'),hasFlaps(bot)?'Flaps':'Toggle']]),
  ...(inGame?[[keyText('l'),'Load','load']]:[]),[keyText('b'),'Drop']];
}
function physicalKey(e){
 if(e.code&&e.code!=='Unidentified')return /^Shift(Left|Right)$/.test(e.code)?'Shift':e.code;
 const key=e.key||'';
 if(/^[a-z]$/i.test(key))return 'Key'+key.toUpperCase();
 if(/^[0-9]$/.test(key))return 'Digit'+key;
 return key===' '?'Space':Object.keys(keyNames).find(k=>keyNames[k]===key)||key;
}
let keyDraft=null,waitingForKey='',heldCodes=new Map();
function resetKeys(){keys={};heldCodes.clear();waitingForKey=''}
function releaseKey(e){
 const token=e.code||physicalKey(e),id=heldCodes.get(token);
 heldCodes.delete(token);
 if(id&&![...heldCodes.values()].includes(id))delete keys[id];
}
function boundAction(e){
 const code=physicalKey(e);
 const slot=Object.keys(cfg.bindings).find(k=>cfg.bindings[k]===code);
 if(!slot)return '';
 return slot.replace(/Alt$/,'');
}
function keyboardEditor(){
 keyDraft={...cfg.bindings};
 const row=([id,label,,alternate])=>{
  const cap=(slot,alt='')=>'<button type="button" id="bind-'+slot+'" data-act="bind-'+slot+'" aria-label="'+label+alt+'">'+safe(keyName(keyDraft[slot]))+'</button>';
  return '<div class="binding"><span>'+label+'</span>'+cap(id)+(alternate?cap(id+'Alt',' alternate'):'')+'</div>';
 };
 const sections=keyGroups.map(([heading,rows])=>'<section><h3>'+heading+'</h3>'+rows.map(row).join('')+'</section>');
 show('keyboard','Keyboard controls',
  '<p id="keyGuide" role="status">Select a key, then press its replacement. Assigned keys swap places.</p>'+
  '<div id="bindingGrid"><div>'+sections.slice(0,2).join('')+'</div><div>'+sections.slice(2).join('')+'</div></div>'+
  '<p class="keyCombo" id="keyCombo"></p>'+
  '<div class="bindingBar"><button data-act="resetKeys">Restore defaults</button><button class="primary" data-act="applyKeys">Apply keys</button></div>');
 refreshBindings();
}
function refreshBindings(){
 for(const [slot,code] of Object.entries(keyDraft)){
  const b=$('bind-'+slot);
  b.textContent=waitingForKey===slot?'Press…':keyName(code);
  b.setAttribute('aria-pressed',String(waitingForKey===slot));
  b.title='Change '+keyName(code);
 }
 $('keyCombo').textContent='Hold '+keyName(keyDraft.i)+' + '+keyName(keyDraft.k)+' to release and lower. Esc always pauses or goes back.';
}
function editKeys(act){
 if(act==='resetKeys'){
  waitingForKey='';keyDraft={...defaultKeys};refreshBindings();
  $('keyGuide').textContent='Defaults restored. Apply keys to keep them.';return;
 }
 if(act==='applyKeys'){
  cfg.bindings={...keyDraft};syncControls();
  try{localStorage.setItem('v5override',JSON.stringify(cfg))}
  catch{error('Controls applied for this tab. Your browser blocked saving.');return}
  return closePanel();
 }
 if(act.startsWith('bind-')){
  const slot=act.slice(5);
  waitingForKey=waitingForKey===slot?'':slot;
  refreshBindings();
  $('keyGuide').textContent=waitingForKey?'Press a new key for '+$('bind-'+slot).getAttribute('aria-label')+'. Esc cancels.':'Select a key to change it.';
  $('bind-'+slot).focus?.({preventScroll:true});
 }
}
function captureKey(e){
 if(activePanel!=='keyboard'||!waitingForKey)return false;
 e.preventDefault();e.stopPropagation?.();
 if(e.repeat)return true;
 const code=physicalKey(e),slot=waitingForKey;
 if(code==='Escape'||code==='Tab'){
  waitingForKey='';refreshBindings();$('keyGuide').textContent='Change canceled.';return true;
 }
 if(e.metaKey||e.altKey||e.ctrlKey||!supportedKey(code)){
  $('keyGuide').textContent='Choose a letter, number, arrow, punctuation, Shift or Space. Esc cancels.';return true;
 }
 const other=Object.keys(keyDraft).find(id=>keyDraft[id]===code);
 if(other&&keyDraft[slot]==='Escape'){
  $('keyGuide').textContent='Esc stays available to pause. Choose an unused key or press Esc to cancel.';return true;
 }
 const before=keyName(keyDraft[slot]);
 if(other)keyDraft[other]=keyDraft[slot];
 keyDraft[slot]=code;waitingForKey='';refreshBindings();
 $('keyGuide').textContent=other&&other!==slot?'Swapped '+before+' and '+keyName(code)+'.':'Set '+$('bind-'+slot).getAttribute('aria-label')+' to '+keyName(code)+'.';
 return true;
}
function keyboardIntake(r){return keys.eject||keys.g&&hasThroughIntake(r)?-1:keys.e?1:0}
function keyboardToggle(){return useNovControls()?0:+!!keys.fwd-+!!keys.rev}
function controlHint(key,pad,v5=pad){return wantsPadHints()?(usingV5()?v5:pad):keyText(key)}
function loadHint(l,r){
 return chuteHint(l,r).replace('RT or E',controlHint('e','RT','R2')).replace('LB + LT',wantsPadHints()?(usingV5()?'L1 + L2':'LB + LT'):keyText('i')+' + '+keyText('k'));
}
