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
function stickAxis(value){
 if(!Number.isFinite(value))return 0;
 const abs=Math.abs(value);
 return abs<=.15?0:Math.sign(value)*Math.min(1,(abs-.15)/.85);
}
// The assigned seat controls the bindings in an online match.
function driverModel(){
 const id=playing?s.bots[player]?.model:selectedRobot();
 return isSelectorModel(id)?id:'classic';
}
function useNovControls(){return driverModel()==='tpsmo'}
function useAirJaws(id){return pneumatic({model:id})}
function clawGuide(id){
 const release='Press <b>LB + LT</b> together to release the load and lower the lift.';
 if(hasFixedRollers({model:id}))return release+' The roller spacing stays fixed. Use <b>RT / RB</b> to run the intake in either direction.';
 return release+' With the lift fully down, hold both to keep the claw open. Let go of either to close it.'+
  (jawOnly({model:id})?'':' <b>RT / RB</b> still control the rollers at the bottom.');
}
function padPickupGuide(id){
 switch(id){
  case 'tpsmo':return 'Press Y to flip the preload yellow end up. The flipper returns automatically. To right a tipped cup, lower the empty front claw around it, hold RT and pull the left stick back. For a tipped pin, hold A with the pin behind the robot. Wait for the pin to reach the flipper, then press Y.';
  case 'clawscade':return 'Center an upright pin, cup or stack between the open jaws. Press D-pad down to close the pneumatic claw or RT to grip automatically. Back up to the wall bar and press A to pulse the flaps.';
  case 'banshee':return 'Back the robot up to a piece with the lift down. Hold RT to feed from the rear into the front bands. Let go to pause, or hold RB to reverse.';
  case 'dr4b-air':return 'Lower the lift and back up to the piece. Hold RT to feed from the rear into the front pneumatic claw. Let go to pause, or hold RB to reverse.';
  case 'dr4b-roller':return 'Lower the roller claw, face an upright pin, cup or stack and hold RT. Stop the rollers between pickups.';
  default:return 'To collect a cup, center it between the front rollers, pull the left stick back and hold RT.';
 }
}
function padLegend(){
 const id=driverModel(),nov=id==='tpsmo',bands=hasFixedRollers({model:id}),flaps=hasFlaps({model:id});
 const v5=usingV5()||!padOnline();
 const lift=v5?'L1 / L2':'LB / LT',rollers=v5?'R2 / R1':'RT / RB';
 const aliases={LT:'L2',LB:'L1',RT:'R2',RB:'R1'};
 const format=msg=>v5?msg.replace(/\b(LT|LB|RT|RB)\b/g,k=>aliases[k]):msg;
 return `<p><b>${robotName(id)}</b> · ${format(padPickupGuide(id))}</p>
 <p>${format(clawGuide(id))}</p>
 <div class="padMap">
 <kbd>Left stick ↕</kbd><span>Drive forward / backward</span>
 <kbd>Right stick ↔</kbd><span>Turn left / right</span>
 <kbd>${lift}</kbd><span>Lift up / down</span>
 <kbd>${lift.replace('/','+')}</kbd><span>Release and lower${bands?'':' / hold open at bottom'}</span>
 <kbd>${rollers}</kbd><span>${hasThroughIntake({model:id})?'Rear intake / reverse':jawOnly({model:id})?'Auto-grip / release':bands?'Rollers in / out':'Front intake / eject'}</span>
 ${nov?'<kbd>'+format('RT')+' + LS ↓</kbd><span>Pull a tipped cup upright</span>':''}
 ${bands?'':'<kbd>D-pad ↑ ↓</kbd><span>'+(useAirJaws(id)?'Fully open / close pneumatic claw':'Open / close claw')+'</span>'}
 <kbd>X / B</kbd><span>Score / drop load</span>
 ${nov?'<kbd>A / Y</kbd><span>Hold rear intake / flip staged pin</span>':'<kbd>A / Y</kbd><span>Pulse '+(flaps?'flaps':'toggle')+' / load</span>'}
 ${nov?'<kbd>Left stick ↓</kbd><span>Ram the bar with the rear to reverse the toggle</span>':v5?'':'<kbd>D-pad ← →</kbd><span>Reverse / forward '+(flaps?'flaps':'toggle')+'</span>'}
 <kbd>${v5?'D-pad ← →':'LS / RS click'}</kbd><span>${nov?'Load / flip cup':'Flip pin / cup'}</span>
 ${v5?'':'<kbd>View / Menu</kbd><span>Camera / pause</span>'}
 </div><p>Use the D-pad to move through menus, A to select and B to go back.${v5?' Use the on-screen buttons for camera and pause.':''}</p>`;
}
function padGuide(){
 return `<div class="padGuide">
 <div class="padLine${padOnline()?' connected':''}"><i data-icon="controller"></i><strong id="padInfo">${safe(padState||'V5 or Xbox · Press a button')}</strong></div>
 <p>For <b>VEX V5</b>, turn the controller off and connect a micro-USB data cable. Stay on the charging screen. With this page active, press any button except Power.</p>
 <p>For <b>Xbox</b>, connect and press a button. Both use split arcade in every camera view.</p>
 <div id="padLive" hidden>
  <div class="padMeters">
   <div>Drive <b id="padDrive"></b></div><div>Turn <b id="padTurn"></b></div><div>Lift <b id="padLift"></b></div>
  </div>
  <div id="padPress"></div>
  <details id="v5Tune" hidden>
   <summary>Test and adjust V5 controls</summary>
   <p>Menu shortcuts are off while testing. Press A and X to check the labels above. Pushing forward and turning right should give positive readings.</p>
   ${Object.entries(v5Options).map(([k,label])=>`<label>${label}<input type="checkbox" data-v5="${k}"${v5Prefs[k]?' checked':''}></label>`).join('')}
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
 const v5=usingV5(),lift=v5?'L1 / L2':'LB / LT',rollers=v5?'R2 / R1':'RT / RB';
 const controller=nov?
  [['LS / RS','Drive / turn'],['A','Rear intake'],['Y','Flip pin'],[rollers,'Claw rollers'],[lift,'Lift'],['X','Score']]:
  [['LS ↕','Drive'],['RS ↔','Turn'],[lift,'Lift'],[rollers,intake],...(bands?[]:[['↑ / ↓','Claw']]),['X','Score'],['A',flaps?'Flaps':'Toggle']];
 for(const id of ['keys','testKeys']){
  const el=$(id);
  if(!el)continue;
  const inGame=id==='keys';
  const hints=wantsPadHints()?controller.slice():keyboardHints(model,inGame);
  if(wantsPadHints()&&inGame)hints.push([nov?(v5?'←':'LS click'):'Y','Load','load']);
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
function padNavigate(tap){
 if(tap(1)){
  if(modal.open)closePanel();else if(previewing)menu();
  return;
 }
 if(tap(9)&&activePanel==='pause'){closePanel();return}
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
 const pad=pads.find(isV5Pad)||pads.find(p=>p.index===padId&&compatible(p))||pads.find(compatible);
 if(!pad){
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
 const held=i=>+!!down[i];
 // Split arcade is always robot-relative, independent of the camera and keyboard.
 const swap=v5&&v5Prefs.sticks;
 const rightY=pad.axes.length===10?5:3;
 // Raw V5 Y is positive forward. A standard browser mapping already
 // supplies negative Y forward, as expected by the drivetrain.
 const invertY=v5&&((pad.mapping!=='standard')!==!!v5Prefs.drive);
 const sample={x:stickAxis(pad.axes[swap?0:2])*(v5&&v5Prefs.turn?-1:1),
  z:stickAxis(pad.axes[swap?rightY:1])*(invertY?-1:1),
  lift:held(4)-held(6),intake:held(7)-held(5),jaw:held(12)-held(13),toggle:v5?0:held(15)-held(14)};
 const moving=!!(sample.x||sample.z);
 if(keyboardLast&&(pressed||(moving&&!sticksMoved))){keyboardLast=false;syncControls()}
 sticksMoved=moving;
 sample.release=!!(held(4)&&held(6));
 if(sample.release)sample.lift=-1;
 const nov=useNovControls();
 if(hasFixedRollers({model:driverModel()}))sample.jaw=0;
 if(nov){
  sample.toggle=0;
  sample.feed=!!held(0);
 }
 if(skillsReview){
  reviewPad(tap);
 }else if(!playing||modal.open){
  if(modal.open&&previewPad(sample,down)){
   padNavigates=false;clearChoice();padButtons=down;return;
  }
  const navigation=[0,1,9,12,13,14,15].some(tap);
  if(connected||navigation)padNavigates=true;
  if(padNavigates&&(!padChoice?.isConnected||navigation))padNavigate(tap);
 }else{
  clearChoice();
  if(tap(9)){pause()}
  else{
   if(tap(8))changeCamera();
   if(s.phase==='drive'&&!s.paused){
    padInput=sample;
    const bindings=[[1,'x'],[2,' '],[3,nov?'f':'l'],[v5?14:10,nov?'l':'f'],[v5?15:11,'r']];
    if(!nov)bindings.push([0,'q']);
    for(const [button,key] of bindings){
     if(tap(button))dispatchAction(key);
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

