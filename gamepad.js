'use strict';
// Poll a standard Xbox-layout gamepad once per frame. Keep buttons that fire
// a single action separate from continuous commands sent with each drive packet.
let padId=null,padButtons=[],padInput={},padFocused=true,padState='',padChoice=null,padNavigates=false;
const padOnline=()=>padId!==null;
let padV5=false,keyboardLast=false,sticksMoved=false;
function usingV5(){return padOnline()&&padV5}
function wantsPadHints(){return padOnline()&&!keyboardLast}
function noteKeyboardInput(){
 padNavigates=false;
 clearChoice();
 if(!keyboardLast){keyboardLast=true;if(padOnline())syncControls()}
}
// The V5 exposes a USB HID joystick, often without a browser standard mapping.
function isV5Pad(p){
 return /vex.*v5|v5\s*(game\s*pad|controller)|2888.*0?503/i.test(p.id)
  &&p.axes.length>=4&&p.buttons.length>=8;
}
const v5PrefKey='override.v5Input.v2';
const v5Options={faces:'Swap A / B and X / Y',sticks:'Swap left and right sticks',
 drive:'Invert forward and back',turn:'Invert left and right'};
const v5Prefs={};
try{
 const current=JSON.parse(localStorage.getItem(v5PrefKey));
 const saved=current??JSON.parse(localStorage.getItem('override.v5Input.v1'));
 for(const k in v5Options)v5Prefs[k]=saved?.[k]===true;
 // In v1, inverting drive was the workaround for a positive-forward V5.
 if(!current)v5Prefs.drive=false;
}catch{}
document.addEventListener('change',e=>{
 const k=e.target.dataset?.v5;
 if(!Object.prototype.hasOwnProperty.call(v5Options,k))return;
 if(k!=='faces'&&!!v5Prefs[k]!==e.target.checked){
  changePadAxis(padLayouts.v5,{sticks:'swap-sticks',drive:'invert-drive',turn:'invert-turn'}[k]);
  try{localStorage.setItem(padStorage('v5'),JSON.stringify(padLayouts.v5))}catch{}
  syncControls();
 }
 v5Prefs[k]=e.target.checked;
 try{localStorage.setItem(v5PrefKey,JSON.stringify(v5Prefs))}catch{}
});
function v5Buttons(pad,raw){
 // The physical V5 labels clockwise from the bottom are B, Y, X, A.
 // Convert their positions to the simulator's logical A, B, X, Y actions.
 const down=v5Prefs.faces?raw.slice(0,8):[raw[1],raw[0],raw[3],raw[2],...raw.slice(4,8)];
 // There are no stick clicks or menu buttons. Never treat Power as View.
 down.push(false,false,false,false);
 for(let i=12;i<16;i++)down[i]=!!raw[i];
 if(pad.mapping==='standard')return down;
 const a=pad.axes;
 // Windows and macOS Chromium report the HID hat as one axis. Its eight
 // directions run clockwise, starting at -1 for up. Zero and >1 are idle.
 if(a.length===10||a.length===5){
  const h=a[a.length-1];
  if(h!==0&&Math.abs(h)<=1){
   const n=Math.round((h+1)*3.5);
   down[12]||=n===7||n<=1;
   down[13]||=n>=3&&n<=5;
   down[14]||=n>=5;
   down[15]||=n>=1&&n<=3;
  }
 }else if(a.length>=6){
  // Compact joystick layouts report the hat as a horizontal/vertical pair.
  const i=a.length>=18?16:a.length>=8?6:4;
  down[12]||=a[i+1]<-.5;down[13]||=a[i+1]>.5;
  down[14]||=a[i]<-.5;down[15]||=a[i]>.5;
 }
 // Some browsers append hat buttons after the 16 HID button slots.
 for(let i=12;i<16;i++)down[i]||=!!raw[i+4];
 return down;
}
function stickAxis(value,dead=.15){
 if(!Number.isFinite(value))return 0;
 const abs=Math.abs(value);
 return abs<=dead?0:Math.sign(value)*Math.min(1,(abs-dead)/(1-dead));
}
// The assigned seat controls the bindings in an online match.
function driverModel(){
 const id=playing?s.bots[player]?.model:selectedRobot();
 return isSelectorModel(id)?id:'classic';
}
function useNovControls(){return driverModel()==='tpsmo'}
function useAirJaws(id){return pneumatic({model:id})}
function clawGuide(id,d=currentPad()){
 const release=padReleaseText(d);
 const eject=padText('eject',d,id),intake=padText('e',d,id);
 const tip=release==='—'?'Assign release and lower in Controls.':'Hold <b>'+release+'</b> to release the load and lower the lift.';
 if(hasFixedRollers({model:id}))return tip+' The roller spacing stays fixed. Use <b>'+intake+' / '+eject+'</b> to run the intake in either direction.';
 return tip+' With the lift down, keep holding to open the claw. Release to close it.'+
  (jawOnly({model:id})?'':' <b>'+intake+' / '+eject+'</b> still control the rollers at the bottom.');
}
function padPickupGuide(id,d=currentPad()){
 const name=k=>padText(k,d,id);
 const intake=name('e'),back=name('s');
 switch(id){
  case 'tpsmo':return 'Press '+name('f')+' to flip the preload. For a tipped cup, lower the empty front claw around it and hold '+intake+' with '+back+'. For a tipped pin, hold '+name('g')+' with the pin behind the robot. When staged, press '+name('f')+'.';
  case 'clawscade':return 'Center a piece between the open jaws. Use '+name('p')+' to close or '+intake+' to grip automatically. Back up to the bar and press '+name('q')+' to pulse the flaps.';
  case 'banshee':case 'dr4b-air':return 'Back up to a piece with the lift down. Hold '+intake+' to feed from the rear. Release to pause or hold '+name('eject')+' to reverse.';
  case 'dr4b-roller':return 'Face the piece, lower the roller claw and hold '+intake+'. Stop the rollers between pickups.';
  default:return 'To collect a cup, center it between the front rollers and hold '+intake+' while reversing with '+back+'.';
 }
}
function padLegend(){
 const id=driverModel(),nov=id==='tpsmo',bot={model:id},d=padOnline()?currentPad():'v5';
 const k=key=>padText(key,d,id),pair=(a,b)=>k(a)+' / '+k(b);
 const items=[
  [pair('w','s'),'Drive forward / backward'],[pair('a','d'),'Turn left / right'],
  [pair('i','k'),'Lift up / down'],[padReleaseText(d),'Release and lower'],
  [pair('e','eject'),hasThroughIntake(bot)?'Rear intake / reverse':jawOnly(bot)?'Grip / release':'Intake / eject'],
  ...(!hasFixedRollers(bot)?[[pair('o','p'),'Open / close claw']]:[]),
  [pair('x','b'),'Score / drop'],[pair('f','r'),'Flip pin / cup'],[k('l'),'Match load'],
  ...(nov?[[k('g'),'Rear intake'],[k('s'),'Ram the bar at a lift height of 3 in or less']]:
    [[k('q'),hasFlaps(bot)?'Pulse flaps':'Pulse toggle'],[pair('rev','fwd'),'Toggle left / right']]),
  [k('shift'),'Precision'],[k('v'),'Reverse straight'],[k('c'),'Camera'],[k('pause'),'Pause']
 ];
 return '<p><b>'+padNames[d]+' · '+robotName(id)+'</b> '+padPickupGuide(id,d)+'</p><p>'+clawGuide(id,d)+'</p>'+
  '<div class="padMap">'+items.filter(([v])=>v!=='—'&&v!=='— / —').map(([v,label])=>'<kbd>'+v+'</kbd><span>'+label+'</span>').join('')+
  '</div><p>Menu controls stay the same. Move with the D-pad, select with A and go back with B. You can also use the on-screen camera and pause buttons.</p>';
}
function padGuide(editable=true){
 return `<div class="padGuide">
 <div class="padLine${padOnline()?' connected':''}"><i data-icon="controller"></i><strong id="padInfo">${safe(padState||'V5 or Xbox · Press a button')}</strong></div>
 ${editable?controlButtons(false):''}
 <p>For <b>VEX V5</b>, turn the controller off and connect a micro-USB data cable. Stay on the charging screen. With this page active, press any button except Power.</p>
 <p>For <b>Xbox</b>, connect and press a button. Both start with split arcade. Customize either layout before connecting.</p>
 <div id="padLive" hidden>
  <div class="padMeters">
   <div>Drive <b id="padDrive"></b></div><div>Turn <b id="padTurn"></b></div><div>Lift <b id="padLift"></b></div>
  </div>
  <div id="padPress"></div>
  <details id="v5Tune" hidden>
   <summary>Test and adjust V5 controls</summary>
   <p>Menu shortcuts are off while testing. Press A and X to check the labels above. Pushing forward and turning right should give positive readings.</p>
   ${Object.entries(v5Options).filter(([k])=>k==='faces').map(([k,label])=>`<label>${label}<input type="checkbox" data-v5="${k}"${v5Prefs[k]?' checked':''}></label>`).join('')}
   <p>Changes apply immediately. Close this section to resume menu controls.</p>
  </details>
 </div>
 <div id="padLegend">${padLegend()}</div></div>`;
}
function previewPad(input,buttons){
 const panel=$('padLive');
 if(!panel)return;
 panel.hidden=!padOnline();
 if(panel.hidden)return;
 const v5=usingV5(),tune=$('v5Tune');
 if(tune)tune.hidden=!v5;
 const write=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
 const percent=value=>Math.round(100*value)+'%';
 write('padDrive',percent(-input.z));
 write('padTurn',percent(input.x));
 write('padLift',input.lift>0?'Up':input.lift<0?'Down':'Hold');
 const labels=['A','B','X','Y',...(v5?['L1','R1','L2','R2','','','','']:['LB','RB','LT','RT','View','Menu','LS','RS']),'↑','↓','←','→'];
 write('padPress',labels.filter((_,i)=>buttons[i]).join(' + ')||'Move a stick or press a button to test');
 // Suppress menu clicks while testing, including A or B. An enclosing
 // settings disclosure may itself be collapsed.
 return v5&&tune?.open&&tune.getClientRects().length;
}
function setPadState(state){
 if(padState===state)return;
 padState=state;
 for(const id of ['padInfo','padStatus','testPad']){
  const label=$(id);if(!label)continue;
  label.textContent=id==='testPad'&&!padOnline()?'Controller':state;
  label.parentElement?.classList.toggle('connected',padOnline());
 }
 const legend=$('padLegend');
 if(legend)legend.innerHTML=padLegend();
 syncControls();
 dirty=true;
}
function syncControls(){
 const model=driverModel(),nov=model==='tpsmo',bands=hasFixedRollers({model}),flaps=hasFlaps({model});
 const intake=hasThroughIntake({model})?'Rear intake':jawOnly({model})?'Grip / release':bands?'Bands':hasFloorFeed({model})?'Intake':'Rollers';
 const d=currentPad(),k=key=>padText(key,d,model),pair=(a,b)=>k(a)+' / '+k(b);
 const drivePair=(a,b)=>{
  const codes=padLayouts[d].map;
  const axis=codes[a].slice(0,2);
  if(Object.hasOwn(stickNames,codes[a])&&codes[b]===axis+'+'&&codes[a]===axis+'-')
   return (axis[0]==='L'?'LS':'RS')+(axis[1]==='Y'?' ↕':' ↔');
  return pair(a,b);
 };
 const controller=[[drivePair('w','s'),'Drive'],[drivePair('a','d'),'Turn'],[pair('i','k'),'Lift'],
  [pair('e','eject'),intake],...(nov?[[k('g'),'Rear intake'],[k('f'),'Flip pin']]:bands?[]:[[pair('o','p'),'Claw']]),
  [k('x'),'Score'],...(nov?[]:[[k('q'),flaps?'Flaps':'Toggle']])];
 for(const id of ['keys','testKeys']){
  const el=$(id);
  if(!el)continue;
  const inGame=id==='keys';
  const hints=wantsPadHints()?controller.slice():keyboardHints(model,inGame);
  if(wantsPadHints()&&inGame)hints.push([k('l'),'Load','load']);
  el.innerHTML=hints.map(([key,title,tag])=>
   '<span><kbd'+(tag==='load'?' class="loadKey"':'')+'>'+safe(key)+'</kbd> '+safe(title)+'</span>').join('');
 }
 dirty=true;
}
function clearChoice(){
 padChoice?.classList.remove('padFocus');padChoice=null;
}
function moveChoice(node){
 clearChoice();
 if(!node)return;
 padChoice=node;node.classList.add('padFocus');node.focus({preventScroll:true});node.scrollIntoView({block:'nearest'});
}
function padNavigate(tap,mappedPause=false){
 if(tap(1)){
  if(modal.open)closePanel();else if(previewing)menu();
  return;
 }
 if((tap(9)||mappedPause)&&activePanel==='pause'){closePanel();return}
 const selector=modal.open?'#modal button:not(.plain), #modal select, #modal input[type=checkbox], #modal input[type=range], #modal summary':
  previewing?'#preview [data-act="play"],#preview [data-act="chooseRobot"],#preview [data-act="robots"],#preview [data-act="cam"],#preview [data-act="exit"]':
  '#home nav button,#home header button,#home footer [data-act="controller"]';
 const choices=Array.from(document.querySelectorAll(selector)).filter(n=>!n.disabled&&n.getClientRects().length);
 if(!choices.length)return;
 if(!choices.includes(padChoice)){
  const first=choices.find(n=>n.classList.contains('primary'))||choices[0];
  moveChoice(first);
 }
 const horizontal=+tap(15)-tap(14);
 if(horizontal&&padChoice.type==='range'){
  const step=Number(padChoice.dataset?.increment)||5;
  padChoice.value=clamp(+padChoice.value+horizontal*step,Number(padChoice.min||0),Number(padChoice.max||100));
  padChoice.oninput?.({target:padChoice});
  return;
 }
 if(horizontal&&padChoice.tagName==='SELECT'){
  padChoice.selectedIndex=clamp(padChoice.selectedIndex+horizontal,0,padChoice.options.length-1);
  padChoice.onchange?.();
  return;
 }
 const vertical=+tap(13)-tap(12),step=vertical||horizontal;
 if(step){
  let next=activePanel==='selector'&&adjacentModel(padChoice,horizontal,vertical);
  if(vertical&&padChoice.closest('.loadRow')){
   const [,verb,index]=padChoice.dataset.act.split('-'),row=Number(index)+vertical;
   next=modal.querySelector(`[data-act="plan-${verb}-${row}"]:enabled`)||
    $('loadList').children[row]?.querySelector('button:enabled');
  }
  moveChoice(next||choices[(choices.indexOf(padChoice)+step+choices.length)%choices.length]);
 }
 if(tap(0))padChoice.click();
}
function pollPad(){
 padInput={};
 if(!padFocused||document.hidden)return;
 let pads=[],error='';
 try{
  if(typeof navigator!=='undefined'&&typeof navigator.getGamepads==='function')
   pads=Array.from(navigator.getGamepads()||[]).filter(p=>p&&p.connected!==false);
  else error='Controller input unavailable';
 }catch{error='Controller input blocked'}
 const compatible=p=>p.mapping==='standard'||(/xbox|xinput/i.test(p.id)&&p.axes.length>=4&&p.buttons.length>=16);
 const editing=activePanel==='padBindings'&&padDraft;
 const target=editing&&pads.find(p=>editing.device==='v5'?isV5Pad(p):!isV5Pad(p)&&compatible(p));
 const pad=target||pads.find(isV5Pad)||pads.find(p=>p.index===padId&&compatible(p))||pads.find(compatible);
 if(!pad){
  if(editing)listenForPad(null);
  const lost=padOnline();
  padId=null;padButtons=[];padV5=false;sticksMoved=false;clearChoice();
  if($('padLive'))$('padLive').hidden=true;
  setPadState(error||(pads.length?'Connect a V5 or standard gamepad':'V5 or Xbox · Press a button'));
  if(lost&&playing&&!link&&!modal.open&&s.phase!=='done')pause();
  return;
 }
 const v5=isV5Pad(pad),connected=padId!==pad.index||padV5!==v5;
 padId=pad.index;padV5=v5;
 if(connected)keyboardLast=false;
 setPadState(v5?'VEX V5 connected':'Xbox connected');
 const raw=Array.from(pad.buttons,b=>!!(b&&(b.pressed||b.value>.25)));
 const down=v5?v5Buttons(pad,raw):raw;
 const tap=i=>!!down[i]&&!padButtons[i]&&!connected;
 const pressed=down.some((held,i)=>held&&!padButtons[i]);
 if(pressed)sound.unlock();
 const device=currentPad(),layout=padLayouts[device];
 const values=padValues(pad,down,device,layout.dead);
 const {sample,buttons}=mappedPad(layout,values,driverModel());
 const before=previousPadActions;
 const triggered=k=>buttons[k]&&!before[k]&&!connected;
 previousPadActions=buttons;
 const moving=!!(sample.x||sample.z||sample.jaw||sample.intake||sample.lift||sample.toggle||sample.feed||
  sample.release||sample.reverse||sample.slow||Object.values(buttons).some(Boolean));
 if(keyboardLast&&(pressed||(moving&&!sticksMoved))){keyboardLast=false;syncControls()}
 sticksMoved=moving;
 if(activePanel==='padBindings'){
  const listening=!!padDraft.waiting;
  listenForPad(pad,v5,down);
  if(listening){
   padNavigates=false;clearChoice();padButtons=down;return;
  }
 }
 if(skillsReview){
  reviewPad(tap);
 }else if(!playing||modal.open){
  if(modal.open&&previewPad(sample,down)){
   padNavigates=false;clearChoice();padButtons=down;return;
  }
  const mappedPause=activePanel==='pause'&&triggered('pause');
  const navigation=mappedPause||[0,1,9,12,13,14,15].some(tap);
  if(connected||navigation)padNavigates=true;
  if(padNavigates&&(!padChoice?.isConnected||navigation))padNavigate(tap,mappedPause);
 }else{
  clearChoice();
  if(triggered('pause'))pause();
  else{
   if(triggered('c'))changeCamera();
   if(s.phase==='drive'&&!s.paused&&!s.countdownMs){
    padInput=sample;
    for(const [key,command] of Object.entries(padCommands)){
     if(triggered(key))dispatchAction(command);
    }
   }
  }
 }
 padButtons=down;
}
function stopPad(){
 padFocused=false;padInput={};padButtons=[];padId=null;clearChoice();
}
addEventListener('focus',()=>{padFocused=true});
document.addEventListener('pointerdown',()=>{sound.unlock();padNavigates=false;clearChoice()});

