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
  ['i','Lift up','KeyI'],['k','Lift down','KeyK'],['release','Release & lower',''],['o','Open claw','KeyO'],
  ['p','Close claw','KeyP'],['e','Intake / grip','KeyE'],['eject','Eject','KeyH'],
  ['g','Rear feed / reverse','KeyG']
 ]],
 ['Mechanisms',[
  ['f','Flip pin','KeyF'],['r','Flip cup','KeyR'],['q','Pulse toggle','KeyQ'],
  ['rev','Toggle left','KeyZ'],['fwd','Toggle right','KeyT']
 ]]
];
const keyRows=keyGroups.flatMap(([,rows])=>rows);
// Old layouts only stored secondary keys for movement and scoring.
const defaultKeys=Object.fromEntries(keyRows.flatMap(([id,,a,b=''])=>[[id,a],[id+'Alt',b]]));
const keyLabels=Object.fromEntries(keyRows.flatMap(([id,label])=>[[id,label+' primary'],[id+'Alt',label+' alternate']]));
const keyNames={ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Escape:'Esc',Space:'Space',Shift:'Shift',
 BracketLeft:'[',BracketRight:']',Minus:'-',Equal:'=',Comma:',',Period:'.',Slash:'/',Backslash:'\\',Backquote:'`',
 Semicolon:';',Quote:"'",Enter:'Enter',Home:'Home',End:'End',PageDown:'PgDn',PageUp:'PgUp',Insert:'Ins',Delete:'Del',Backspace:'Bksp'};
function keyName(code){
 if(!code)return '—';
 const num={NumpadAdd:'Num +',NumpadSubtract:'Num −',NumpadMultiply:'Num ×',NumpadDivide:'Num /',NumpadDecimal:'Num .',NumpadEnter:'Num ↵'};
 return keyNames[code]||num[code]||code.replace(/^(Key|Digit)/,'').replace('Numpad','Num ');
}
function supportedKey(code){
 return typeof code==='string'&&(Object.hasOwn(keyNames,code)||/^(Key[A-Z]|Digit[0-9]|Numpad([0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter))$/.test(code));
}
function validKeys(value){
 if(!value||typeof value!=='object')return {...defaultKeys};
 const layout={...defaultKeys};
 for(const id of Object.keys(layout))if(Object.hasOwn(value,id))layout[id]=value[id];
 const assigned=Object.values(layout).filter(code=>code!=='');
 if(!assigned.every(supportedKey)||new Set(assigned).size!==assigned.length
    ||Object.entries(layout).some(([id,code])=>code==='Escape'&&id!=='pause'))return {...defaultKeys};
 return layout;
}
function firstKey(layout,id){return layout[id]||layout[id+'Alt']||(id==='pause'?'Escape':'')}
function keyText(id){return keyName(firstKey(cfg.bindings,id))}
function keyPair(a,b){return keyText(a)+' / '+keyText(b)}
function driveLabel(alt=''){
 const labels=['w','a','s','d'].map(id=>keyName(cfg.bindings[id+alt]||firstKey(cfg.bindings,id)));
 return labels.join(labels.every(k=>k.length===1)?'':' ');
}
function keyboardDriveHelp(){
 const primary=driveLabel(),alternate=driveLabel('Alt');
 return primary===alternate?primary:primary+' or '+alternate;
}
function keyboardRelease(layout=cfg.bindings){
 const up=firstKey(layout,'i'),down=firstKey(layout,'k'),single=firstKey(layout,'release');
 return [single&&keyName(single),up&&down&&keyName(up)+' + '+keyName(down)].filter(Boolean).join(' or ');
}
function keyboardHints(model,inGame){
 const bot={model},nov=model==='tpsmo',through=hasThroughIntake(bot);
 return [[driveLabel(),'Drive'],[keyText('v'),'Reverse'],
  [keyPair('e',through?'g':'eject'),through?'Rear intake / reverse':jawOnly(bot)?'Grip / release':'Intake / eject'],
  ...(nov?[[keyText('g'),'Rear intake']]:[]),
  ...(hasFixedRollers(bot)?[]:[[keyPair('o','p'),'Claw']]),[keyPair('i','k'),'Lift'],
  ...(firstKey(cfg.bindings,'release')?[[keyText('release'),'Release']]:[]),[keyText('x'),'Score'],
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
 if(!code)return '';
 const slot=Object.keys(cfg.bindings).find(k=>cfg.bindings[k]===code);
 if(!slot)return '';
 return slot.replace(/Alt$/,'');
}
function keyboardEditor(){
 keyDraft={...cfg.bindings};
 const row=([id,label])=>{
  const cap=slot=>'<button type="button" id="bind-'+slot+'" data-act="bind-'+slot+'">'+safe(keyName(keyDraft[slot]))+'</button>';
  return '<div class="binding"><span>'+safe(label)+'</span>'+cap(id)+cap(id+'Alt')+'</div>';
 };
 const sections=keyGroups.map(([heading,rows])=>'<section><h3>'+heading+'</h3>'+rows.map(row).join('')+'</section>');
 show('keyboard','Keyboard controls',
  '<div class="keyTools"><p id="keyGuide" role="status">Select a primary or alternate key, then press a replacement. Assigned keys swap places.</p>'+
  '<button type="button" id="clearKey" data-act="clearKey" disabled>Clear key</button></div>'+
  '<div id="bindingGrid"><div>'+sections.slice(0,2).join('')+'</div><div>'+sections.slice(2).join('')+'</div></div>'+
  '<p class="keyCombo" id="keyCombo"></p>'+
  '<div class="bindingBar"><button data-act="resetKeys">Restore defaults</button><button class="primary" data-act="applyKeys">Apply keys</button></div>');
 refreshBindings();
}
function refreshBindings(){
 $('clearKey').disabled=!waitingForKey||!keyDraft[waitingForKey];
 for(const [slot,code] of Object.entries(keyDraft)){
  const b=$('bind-'+slot);
  b.textContent=waitingForKey===slot?'Press…':keyName(code);
  b.setAttribute('aria-pressed',String(waitingForKey===slot));
  b.setAttribute('data-empty',String(!code));
  b.title=keyLabels[slot]+(code?' · '+keyName(code):' · Unassigned');
  b.setAttribute('aria-label',b.title);
 }
 const combo=keyboardRelease(keyDraft);
 $('keyCombo').textContent=(combo?'Hold '+combo+' to release and lower.':'Assign Release & lower or both lift directions to enable release.')+' Esc always pauses or goes back.';
}
function editKeys(act){
 if(act==='clearKey'&&waitingForKey){
  const slot=waitingForKey;
  keyDraft[slot]='';waitingForKey='';refreshBindings();
  $('keyGuide').textContent=keyLabels[slot]+' cleared. Apply keys to keep this change.';
  $('bind-'+slot).focus?.({preventScroll:true});
  return;
 }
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
  if(!Object.hasOwn(keyDraft,slot))return;
  waitingForKey=waitingForKey===slot?'':slot;
  refreshBindings();
  $('keyGuide').textContent=waitingForKey?'Press a key for '+keyLabels[slot]+'. Esc cancels.'+(keyDraft[slot]?' Ctrl + Backspace clears.':''):'Select a key to change it.';
  $('bind-'+slot).focus?.({preventScroll:true});
 }
}
function captureKey(e){
 if(activePanel!=='keyboard'||!waitingForKey)return false;
 e.preventDefault();e.stopPropagation?.();
 if(e.repeat)return true;
 const code=physicalKey(e),slot=waitingForKey;
 if(e.ctrlKey&&code==='Backspace'){editKeys('clearKey');return true}
 if(code==='Escape'||code==='Tab'){
  waitingForKey='';refreshBindings();$('keyGuide').textContent='Change canceled.';return true;
 }
 if(e.metaKey||e.altKey||e.ctrlKey||!supportedKey(code)){
  $('keyGuide').textContent='Choose a letter, number, arrow, punctuation, Shift or Space. Esc cancels.';return true;
 }
 const other=Object.keys(keyDraft).find(id=>keyDraft[id]===code);
 // Escape always pauses, even after the pause slot has been reassigned.
 // Moving a key to a blank slot clears the old slot instead of duplicating it.
 const before=keyDraft[slot]==='Escape'?'':keyDraft[slot];
 if(other)keyDraft[other]=before;
 keyDraft[slot]=code;waitingForKey='';refreshBindings();
 $('keyGuide').textContent=other&&other!==slot?
  (before?'Swapped '+keyName(before)+' and '+keyName(code)+'.':'Moved '+keyName(code)+' from '+keyLabels[other]+' to '+keyLabels[slot]+'.'):
  'Set '+keyLabels[slot]+' to '+keyName(code)+'.';
 return true;
}
function keyboardIntake(r){return keys.eject||keys.g&&hasThroughIntake(r)?-1:keys.e?1:0}
function keyboardToggle(){return useNovControls()?0:+!!keys.fwd-+!!keys.rev}
function controlHint(key){
 if(!wantsPadHints())return keyText(key);
 const name=padText(key);
 if(name!=='—')return name;
 return key==='v'?padText('s'):keyText(key);
}
function loadHint(l,r){
 return chuteHint(l,r).replace('RT or E',controlHint('e')).replace('LB + LT',wantsPadHints()?padReleaseText():keyboardRelease()||'—');
}
