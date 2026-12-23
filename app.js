'use strict';
const $=id=>document.getElementById(id), canvas=$('field'), modal=$('modal'), painter=renderer(canvas);
const paths={
 play:'M6 4l13 8-13 8z',replay:'M3 4v6h6 M3 10a9 9 0 1 1 1 7 M10 9l5 3-5 3z',
 route:'M8 18H6a4 4 0 0 1 0-8h11a3 3 0 0 0 0-6h-5 M12 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M5 4h7M8 1L5 4l3 3',
 back:'M20 12H4m7-7-7 7 7 7',
 controller:'M8 5h8c3 0 4 2 5 7l1 5c.4 3-2 4-4 2l-3-3H9l-3 3c-2 2-4.4 1-4-2l1-5c1-5 2-7 5-7z M6 11h4M8 9v4m7-1h.4M18 10h.4',
 duel:'M3 4h4l14 14-3 3L3 7z M14 18l5-5 M20 4h-4l-3 3 3 3 4-3z M8 13l-5 5 3 3 5-5 M5 13l5 5',
 teams:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M5 21v-2a7 5 0 0 1 14 0v2 M19 5a3 3 0 0 1 0 6 M5 5a3 3 0 0 0 0 6 M20 14q3 1 3 5 M4 14q-3 1-3 5',
 skills:'M20 11a8 8 0 1 1-7-7 M16 12a4 4 0 1 1-4-4 M12 12l9-9 M17 7V3l3-2v3h3l-2 3z',
 test:'M8 2h8 M10 2v7L4 19q-1 3 2 3h12q3 0 2-3L14 9V2 M7 15h10 M11 18h.1 M14 13h.1',
 go:'M4 12h16 M13 5l7 7-7 7',
 settings:'M4 7h7m4 0h5M4 17h3m4 0h9M16 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M12 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .4-1 1.8M12 17v.1',
 home:'M4 10L12 3l8 7v10h-6v-6h-4v6H4z',pause:'M9 5v14M15 5v14',
 orbit:'M21 12a9 9 0 1 1-3-7L21 8M21 2v6h-6M9 12l3-2 3 2-3 2z',close:'M6 6l12 12M18 6L6 18'
};
function icons(){for(let i of document.querySelectorAll('i[data-icon]'))i.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[i.dataset.icon]+'"/></svg>'}
icons();
let cfg={tank:false,auto:true,top:false,hd:true,effects:55},relay=null;
try{Object.assign(cfg,JSON.parse(localStorage.getItem('v5override')||'{}'))}catch{}
cfg.bindings=validKeys(cfg.bindings);
const cameraNames=['Seated','Overhead','Angled'];
// Honor an explicit overhead preference from earlier saves.
if(![0,1,2].includes(cfg.camera))cfg.camera=cfg.top?1:0;
syncRobotLabels();
const sound=createRobotAudio();
sound.volume(cfg.effects);
document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.suspend()});
let s=newState('2v2',false,matchModels()),playing=false,mode='1v1',player=0,link=null,guest=false,states={},inputs={},keys={},lastInput={},pending=false,activePanel='',match=0;
let az,el,magnify,drag=null,dirty=true,clock=0,view,cameraMode=0,seat=null,station=null;
let followBot=true,testArea;
const label=i=>['Red 1','Blue 1','Red 2','Blue 2'][i];
$('game').insertAdjacentHTML?.('afterbegin',[1,2,3].map(i=>'<div id="rivalTag'+i+'" class="rivalTag" hidden></div>').join(''));
function placeTag(r,tag,w,h,dpr){
 const top=chassisPoint(r,0,robotHeight(r.lift,r),0);
 const p=painter.project(top.x,top.y+2,top.z);
 tag.hidden=p[3]<=0||Math.abs(p[2])>1||p[0]<0||p[0]>w||p[1]<0||p[1]>h;
 tag.style.left=p[0]/dpr+'px';tag.style.top=p[1]/dpr+'px';
}
// Remember the driver's location even while another camera is selected.
function driverStation(r){
 return {x:r.c==='B'?88:-88,y:44,z:clamp(r.z,-25,25)};
}
const seatedTilt=.68,degree=pi/180;
function trackRobot(blend){
 // Look at the chassis, independent of turns, lift motion and manual panning.
 const r=skillsReview?skillsReview.state.bots[0]:s.bots[player];
 const dx=r.x-seat.x,dz=r.z-seat.z,side=Math.sign(seat.x);
 const bearing=side*(pi/2+Math.atan2(dz,-side*dx));
 const tilt=Math.atan2(seat.y-8,Math.hypot(dx,dz));
 // Ignore the first three degrees of error, then follow only a fraction.
 const offset=(angle,gain,limit)=>clamp((angle-clamp(angle,-3*degree,3*degree))*gain,-limit*degree,limit*degree);
 const yaw=offset(bearing-seat.center,.14,9),pitch=offset(tilt-seatedTilt,.10,2.5);
 if(yaw===seat.yaw&&pitch===seat.pitch)return;
 const ease=(from,to)=>Math.abs(to-from)<.0001?to:from+(to-from)*blend;
 seat.yaw=ease(seat.yaw,yaw);
 seat.pitch=ease(seat.pitch,pitch);
 dirty=true;
}
function gameCamera(choice){
 cameraMode=choice;seat=null;az=0;el=choice===1?pi/2:1.03;
 if(choice===0){
  const eye=skillsReview?driverStation(skillsReview.route[0]):station;
  az=Math.sign(eye.x)*(pi/2-Math.atan2(eye.z,2*Math.abs(eye.x)));
  el=seatedTilt;
  seat={...eye,center:az,yaw:0,pitch:0};
  trackRobot(1);
 }
 $(skillsReview?'reviewCamera':'camName').textContent=cameraNames[choice];
 magnify=1;dirty=true;
}
function resetCam(){
 if(playing&&s.mode!=='test')return gameCamera(cfg.camera);
 seat=null;az=playing?0:-.61;el=playing?1.03:.64;magnify=1;dirty=true;
}
resetCam();
if(typeof DecompressionStream!=='undefined'){
 unpackCAD(packedCAD).then(data=>{
  painter.install(data);dirty=true;$('meshStatus').hidden=true;drawRobotPreviews();
 }).catch(e=>{console.error(e);$('meshStatus').textContent='Simplified field • CAD could not load'})
}else $('meshStatus').textContent='Simplified field • use a current browser for CAD detail';
function resize(){
 let r=painter.gl&&cfg.hd?Math.min(2,devicePixelRatio):1;
 canvas.width=Math.round(innerWidth*r);canvas.height=Math.round(innerHeight*r);dirty=true;
 if(skillsReview)sizeReplayPath();
 if(playing&&s.mode==='test')measureTestArea();
}
resize();window.addEventListener('resize',resize);
function sizeReplayPath(){
 const layer=$('replayPath');
 if(layer.width!==canvas.width||layer.height!==canvas.height){
  layer.width=canvas.width;layer.height=canvas.height;
 }
}
$('replaySeek').oninput=e=>seekReview(Number(e.target.value));
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e};
canvas.onpointermove=e=>{
 if(!drag)return;
 az-=(e.clientX-drag.clientX)*.007;el=clamp(el+(e.clientY-drag.clientY)*.007,seat?-.45:.26,pi/2);drag=e;dirty=true;
};
canvas.onlostpointercapture=()=>drag=null;
canvas.onwheel=e=>{magnify=clamp(magnify*Math.exp(-e.deltaY*.001),.55,2.6);dirty=true;e.preventDefault()};
function drawScene(){
 let w=canvas.width,h=canvas.height,dpr=w/innerWidth,small=innerWidth<=720&&innerHeight>innerWidth;
 let span=146*(Math.abs(Math.sin(az))+Math.abs(Math.cos(az))),height=span*Math.sin(el)+24*Math.cos(el);
 let fit=playing||previewing?Math.min(.96*w/span,(h-185*dpr)/height):small?Math.min(.91*w/span,.36*h/height):Math.min(.578*w/span,.74*h/height);
 view={az,el,cx:w*(playing||previewing||small?.5:.68),cy:h*(playing||previewing?.51:small?.445:.526)+fit*8*Math.cos(el),zoom:Math.max(.15,fit)*magnify};
 view.hideRobots=previewing&&!showBots;
 view.stations=previewing&&magnify<.86;
 if(skillsReview){
  const top=innerHeight<=500?56:82,bottom=innerHeight<=500?68:112;
  fit=Math.min(.96*w/span,(h-(top+bottom)*dpr)/height);
  view.cx=w/2;view.cy=(h+(top-bottom)*dpr)/2+fit*8*Math.cos(el);
  view.zoom=Math.max(.15,fit)*magnify;
  view.hideRobots=false;view.stations=false;
 }
 if(seat&&(playing||skillsReview)&&s.mode!=='test'){
  // Target 120° horizontally, limiting vertical stretch on tall and wide screens.
  const halfHeight=clamp(Math.tan(60*degree)*h/w,Math.tan(37*degree),Math.tan(54*degree));
  view.fov=2*Math.atan(halfHeight/magnify);
  const {x,y,z,yaw,pitch}=seat;
  view.eye={x,y,z};
  // Render the slight head turn without rotating the keyboard drive axes.
  view.az+=yaw;view.el=clamp(el+pitch,-.45,pi/2);
  view.cx=w/2;view.cy=h/2;
 }
 if(playing&&s.mode==='test')frameTestBot(view,dpr,span,height);
 if(skillsReview){
  painter.render(skillsReview.state,view,-1);
  if(skillsReview.path){
   sizeReplayPath();
   drawSkillsPath($('replayPath'),skillsReview.route,skillsReview.time,painter,dpr);
  }
  dirty=false;
  return;
 }
 painter.render(s,view,playing?player:-1);
 if(playing&&s.mode!=='test'){
  placeTag(s.bots[player],$('tag'),w,h,dpr);
  if(!link)for(const r of s.bots)if(r.profile)placeTag(r,$('rivalTag'+r.id),w,h,dpr);
  if(!link&&s.bots[2]){
   const bot=s.bots[2],tag=$('rivalTag2'),text=partnerTagText(s,bot);
   if(tag.textContent!==text)tag.textContent=text;
   if(text)placeTag(bot,tag,w,h,dpr);else tag.hidden=true;
  }
 }
 dirty=false;
}
function safe(v){return String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
function show(id,title,body,back='close'){
 clearChoice();resetKeys();padInput={};activePanel=id;
 modal.innerHTML='<div class="row"><h2 id="title">'+title+'</h2>'+(back?'<button aria-label="Close" class="plain" data-act="'+back+'"><i data-icon="close"></i></button>':'')+'</div>'+body+'<div class="error" id="error" role="alert"></div>';
 if(!modal.open)modal.showModal();modal.scrollTop=0;icons()
}
function dismiss(){clearChoice();modal.close();activePanel='';resetKeys();padInput={};dirty=true}
function btn(act,txt,primary=false){return '<button class="'+(primary?'primary':'wide')+'" data-act="'+act+'">'+txt+(primary?'':'<i data-icon="go"></i>')+'</button>'}
function error(msg){if($('error'))$('error').textContent=msg}
function soundRows(){
 return '<div class="soundMix"><label for="effects"><span>Effects</span>'+
  '<input type="range" min="0" max="100" step="1" id="effects"><output id="effectsLevel" for="effects"></output></label></div>';
}
function connectSoundRows(){
 const slider=$('effects');
 slider.value=cfg.effects;
 slider.oninput=()=>{
  $('effectsLevel').textContent=+slider.value?slider.value+'%':'Off';
  sound.volume(+slider.value);
 };
 slider.oninput();
}
function savePreferences(){
 cfg.effects=+$('effects').value;
 sound.volume(cfg.effects);
 try{localStorage.setItem('v5override',JSON.stringify(cfg))}catch{}
}
let suspendedSettings=null;
function openControls(device='keyboard'){
 if(activePanel==='settings'){
  const fields=['tank','top','auto','hd','effects','url','username','password'];
  suspendedSettings=fields.map(k=>{
   const prop=$(k).type==='checkbox'?'checked':'value';
   return [k,prop,$(k)[prop]];
  });
 }
 if(device==='keyboard')keyboardEditor();
 else openPadEditor(device);
}
function settings(){
 show('settings','Settings',`
 <label>Keyboard driving<select id="tank"><option value="0">Screen relative</option><option value="1">Arcade steering</option></select></label>
 <span class="label">Customize controls</span>
 ${controlButtons()}
 <details><summary>Connect and test a controller</summary>${padGuide(false)}</details>
 <label>Starting camera<select id="top"><option value="0">Seated at field</option><option value="1">Overhead</option><option value="2">Angled</option></select></label>
 <label>15-second autonomous period<input id="auto" type="checkbox"></label>
 <label>High resolution<input id="hd" type="checkbox"></label>
 ${soundRows()}
 <details><summary>Optional TURN relay for online matches</summary><p>For restrictive networks, enter your own relay before connecting. Credentials stay in memory for this session.</p>
 <input id="url" placeholder="turn:server:port"><input id="username" placeholder="Username"><input type="password" id="password" placeholder="Credential"></details>
 `+btn('save','Save settings',true));
 connectSoundRows();
 $('tank').value=+cfg.tank;$('top').value=cfg.camera;
 for(let k of ['auto','hd'])$(k).checked=cfg[k];
 if(relay){$('url').value=relay.urls;$('username').value=relay.username;$('password').value=relay.credential}
 if(suspendedSettings){
  for(const [id,key,value] of suspendedSettings)$(id)[key]=value;
  suspendedSettings=null;
  $('effects').oninput();
 }
}
function novGuide(){
 return `
 <span class="label">938M · PRELOAD</span>
 <p>Your pin starts in the flipper. With the claw empty, <b>${keyText('x')}</b> or controller <b>${padText('x')}</b> opens the jaws and flips the staged pin through them. Use <b>${padText('f')}</b> or <b>${keyText('f')}</b> to flip it without changing the claw opening. The flipper returns to the intake position automatically.</p>
 <p>The 12-tooth lift gear turns at ${novLiftInputRpm} rpm and drives an 84-tooth gear. The claw moves fastest halfway up.</p>
 <span class="label">REAR INTAKE AND FLIPPER</span>
 <p>Lower the lift with <b>${padText('k')}</b> or <b>${keyText('k')}</b>. Back up to a tipped pin and hold <b>${padText('g')}</b> or <b>${keyText('g')}</b>. The rollers feed one pin to the flipper. Wait for the ready prompt, then press <b>${padText('f')}</b> or <b>${keyText('f')}</b>. The rear intake ignores cups and upright pieces.</p>
 <p>An open claw lets the pin fall through. A closed, empty claw catches it. A held cup can catch a pin to form a stack.</p>
 <span class="label">FRONT CLAW</span>
 <p>The jaws and side rollers each run at ${novClawRpm} RPM with direct drive. You can open or close the jaws while the rollers spin.</p>
 <p>To right a tipped cup, lower the empty claw and drive up until the front rollers straddle the cup. Hold <b>${padText('e')}</b> and reverse with <b>${padText('s')}</b>, or hold <b>${keyText('e')} + ${keyText('v')}</b>. Keep backing up until the cup stands upright in the claw. A pin can wait on the flipper during the pickup. Try <b>Test</b> → <b>Right a cup</b>.</p>
 <p>Slow down and center an upright cup, pin or intact stack between the rollers. Hold <b>${padText('e')}</b> or <b>${keyText('e')}</b> until the claw grips it. Use <b>${padText('eject')}</b> to eject. The robot can carry one cup and one pin, including a staged pin.</p>
 <p>On the keyboard, press <b>${keyText('r')}</b> to flip the cup and <b>${keyText('l')}</b> to load at your corner.</p>
 <span class="label">WALL TOGGLE</span>
 <p>Lower the lift to <b>${ramLiftMax} inches or less</b>. Aim the rear of 938M at the middle of the wall bar. Use <b>${padText('s')}</b> or hold <b>${keyText('v')}</b> to ram it. Each hit turns the bar one step. On red walls the order is yellow → blue → red → yellow. On blue walls it’s yellow → red → blue → yellow. Drive forward at least 2 inches before another hit. Try <b>Test</b> → <b>Wall toggle</b>.</p>
 <span class="label">TRY THE FLIPPER</span>
 <p>Choose <b>Test</b>, then <b>Pin into cup</b> or <b>Pin onto goal</b>. Both start with a tipped pin behind you. Hold the rear intake, wait for the pin to reach the flipper, then flip.</p>`;
}
function modelGuide(id){
 const flaps=hasFlaps({model:id});
 const pickup={
  clawscade:`Lower the cascade lift and open the pneumatic claw. Center an upright pin, cup or stack between the jaws. Press <b>${keyText('p')}</b> or <b>${padText('p')}</b> to close, or use <b>${keyText('e')}</b> or <b>${padText('e')}</b> to grip automatically. Try <b>Loose cup</b> in Test.`,
  banshee:`Lower the cascade and back the rear intake up to a pin, cup or upright stack. Hold <b>${keyText('e')}</b> or <b>${padText('e')}</b> until the front bands catch it.`,
  'dr4b-air':`Lower the lift. Back the rear intake up to the piece and hold <b>${keyText('e')}</b> or <b>${padText('e')}</b>. The rollers carry it forward into the angled pneumatic claw, which levels out as the lift rises.`,
  'dr4b-roller':`The double reverse four-bar moves the 938M roller claw slightly forward in the middle of its travel. Lower it and hold <b>${keyText('e')}</b> or <b>${padText('e')}</b> to take an upright pin, cup or stack. Use <b>${padText('eject')}</b> to eject.`
 };
 return `<span class="label">${robotName(id)} · PICKUP</span>
 <p>${pickup[id]}</p>
 ${jawOnly({model:id})?'':'<p>Slow down before contact and keep the piece centered until the intake seats it. A fast or glancing hit can tip a stack or push it aside.</p>'}
 ${hasThroughIntake({model:id})?'<p>Release the intake to pause a transfer. Hold <b>'+keyText('g')+'</b> or <b>'+padText('eject')+'</b> to run it backward, or tap <b>'+padText('b')+'</b> on the controller to return the piece. Lift once the front claw has the load. At a match loader, line up the rear with the raised chute for an automatic feed.</p><p>Try <b>Tipped pin</b>, <b>Tipped cup</b> or <b>Upright stack</b> in Test.</p>':hasFloorFeed({model:id})?'<p>Try <b>Tipped pin</b> or <b>Tipped cup</b> in Test. Keep the intake running until the piece stands upright.</p>':''}
 <p>You start with a pin. Use <b>${keyText('f')}</b> to flip a pin, <b>${keyText('r')}</b> to flip a cup and <b>${keyText('l')}</b> to load at the corner. Release the intake between pickups.</p>
 <span class="label">WALL TOGGLE</span>
 <p>Back the ${flaps?'twin flaps':'rear toggle'} up to the middle of the bar. Tap <b>${keyText('q')}</b> or <b>${padText('q')}</b> for one pulse. Hold <b>${keyPair('rev','fwd')}</b> to choose a direction. Try <b>Wall toggle</b> in Test.</p>`;
}
function help(){
 const id=driverModel(),nov=id==='tpsmo',bands=hasFixedRollers({model:id});
 if(playing&&!link)s.paused=true;
 show('help','How to play',`
 <span class="label">DRIVE</span>
 <p>Assign keys, buttons and stick directions in Settings or while paused. The current controller labels below use <b>${padNames[currentPad()]}</b>.</p>
 <p>Follow the orange marker. Use <b>${keyboardDriveHelp()}</b> to drive. Hold <b>${keyText('shift')}</b> for precision. Arcade steering uses ${keyPair('w','s')} for throttle and ${keyPair('a','d')} to turn. Change keys in Settings or the pause menu.</p>
 <p>The seated view turns slightly toward your robot from a fixed spot at the alliance station. Drag to look around and scroll to zoom. Press <b>${keyText('c')}</b> ${padText('c')==='—'?'or the camera button':'or <b>'+padText('c')+'</b>'} to cycle through seated, overhead and angled views.</p>
 <details><summary>VEX V5 &amp; Xbox controls</summary>${padGuide()}</details>
 <details><summary>Auton planner</summary>
 <p>Select a robot first. Open the planner from the main menu or local match setup. Choose a preset or click the field to place numbered steps. Drive targets the robot center. Pick up and Score on goal target the object itself. Add drive points to steer around obstacles.</p>
 <p>Intake stays on until you add an Off step. To run the lift while driving, check Continue while lifting. More includes claw, flip, release and wall toggle actions. The toggle needs a close approach to the middle of the wall.</p>
 <p>Test run shows where the robot travels in 15 seconds. Select Use in matches to run as Red 1 in local 1v1 and 2v2. Choose Simulator auto to restore the original behavior. Each robot has its own saved routes.</p>
 <p><b>1+3 line pins</b> starts on the west wall. The mirrored route starts on the south wall. Both score the preload, claim the nearby toggle and stack the two yellow pairs on that goal. Only 938M flips the preload directly onto the goal.</p>
 <p>To drive your own route, open Test and choose <b>Auton practice</b>. The timer starts with your first input.</p>
 </details>
 <details><summary>2v2 bot partner</summary>
 <p>In a local 2v2 match, choose Red 2’s autonomous route and driver strategy independently. The Roller Claw Cascade partner runs presets or saved Roller Claw Cascade routes from the opposite wall. Check both routes in the planner before the match.</p>
 <p>Stack from matchloader uses the shared red supply. Defend toggle protects your chosen wall all match. Defend opponents blocks opposing scorers, then returns to guard the toggle when the driver clock reaches 0:45.</p>
 </details>
 <span class="label">LIFT AND SCORING</span>
 <p>Raise and lower the lift with <b>${padText('i')} / ${padText('k')}</b> or <b>${keyPair('i','k')}</b>.${bands?'':(useAirJaws(id)?` Tap <b>${keyPair('o','p')}</b> or <b>${padText('o')} / ${padText('p')}</b> to fully open or close the pneumatic claw.`:` Open and close the claw with <b>${padText('o')} / ${padText('p')}</b> or <b>${keyPair('o','p')}</b>.`)}</p>
 <p>${keyboardRelease()?'Hold <b>'+keyboardRelease()+'</b> to release and lower.':''} Use <b>${keyText('eject')}</b> to eject. ${clawGuide(id)}</p>
 <p>Press <b>${keyPair('x','xAlt')}</b> on the keyboard or <b>${padText('x')}</b> on the controller to score. The load drops from its current position. Height, alignment and speed determine whether it settles or bounces off. Press <b>${keyText('b')}</b> or controller <b>${padText('b')}</b> to drop the load.</p>
 <p>A pin fits an empty goal. Press the front drivetrain guide against the goal to center the robot. More forward pressure centers it faster. Over a pin, lower a cup or cup-and-pin stack up to 3 inches past first contact, then release to score.</p>
 <p>Choose <b>Stack score</b> in Test to practice on a five-piece tower. Watch the cup depth while lowering, then release the pair. A score counts once both pieces settle.</p>
 <p>For yellow points, move clear of the toggle after turning it. A moving or held toggle is neutral.</p>
 <p>In Skills, approach your corner to drop the next load. In a match, press <b>${keyText('l')}</b> or <b>${padText('l')}</b>. ${matchLoadTip(id)} A centered load also grips automatically.</p>
 <p>Try <b>Test → Tower impact</b>. A light bump rocks a stack. Hitting it harder can knock pieces loose. Raise the lift to strike higher up. Only pieces still seated on the goal count.</p>
 <p><b>Test → Qual 86</b> approximates the six-piece tower hit from Berkeley Qual 86. Start with the claw closed at 8 inches. Compare a slow approach with full throttle, then change the lift height.</p>
 ${nov?novGuide():id!=='classic'?modelGuide(id):`<span class="label">GROUND PICKUP</span>
 <p>Lower the lift, slow down and center the piece between the rollers. Hold <b>${keyText('e')}</b> or <b>${padText('e')}</b> until the empty claw grips an upright pin or a whole cup-and-pin stack. You can also close the claw around a centered stack. A hard bump can topple a cup or separate a stack. Pieces lying on their sides cannot be picked up.</p>
 <p>For a single cup, reverse while intaking with <b>${keyText('v')} + ${keyText('e')}</b> or <b>${padText('s')} + ${padText('e')}</b>. Release the intake after each pickup.</p>
 <span class="label">TEST THE ROLLER CLAW CASCADE</span>
 <p>Choose <b>Braking at full lift</b>. Accelerate straight to 360 rpm, then use <b>${padText('s')}</b> at full throttle or hold <b>${keyText('v')}</b>. The robot rocks forward and settles. Compare the peak tilt with the lift lowered. Ease off the throttle before reversing to stay level.</p>
 <p>In <b>Goal fit</b>, practice aligning the red cutout under the claw with the goal. In <b>Upright stack</b>, the preload is already on the goal. You can grip and release the pair together.</p>
 <p>Choose <b>Test</b> for untimed driving. <b>Loose cup</b> lines up the pickup. Select <b>Intake</b> and hold <b>${keyText('v')}</b> to back away. Use <b>Eject</b> to release. Lift travel measures the carriage movement. Overall height measures from the bottom of the drivetrain to the highest point of the lift, up to 50 inches.</p>
 <p>Choose <b>Wall toggle</b> to line up the rear mechanism. Run it in either direction or tap controller <b>${padText('q')}</b> or keyboard <b>${keyText('q')}</b> for a pulse. Each preset resets the field.</p>
 <span class="label">STACK</span>
 <p>You start with one pin. Flip your pin with <b>${keyText('f')}</b> or cup with <b>${keyText('r')}</b>. Press <b>${keyText('l')}</b> at your corner to load.</p>`}
 <span class="label">SCORE</span>
 <p>Visible red and blue halves earn 5 each. Gray sockets hide halves. ${nov?'Ram the wall bar with the rear of 938M':`Use <b>${keyText('q')}</b> near a wall toggle`} to claim its quadrant’s yellow halves for 10 each. Finish in the diamond for 8 per robot. A midfield majority owns center yellows. In matches the center locks for the last 10 seconds.</p>
 <p>Driving Skills lasts 60 seconds. Match each color to its quadrant, including the toggles. Both colors count at center. Press <b>Esc</b> to pause or leave. Online play continues while you read.</p>
 <details><summary>Skills replays and paths</summary>
 <p>Open <b>Skills → Replays</b> for the last five runs finished in this browser. To save a shorter run, pause and choose <b>Finish Skills now</b>. Restarting or leaving discards that attempt.</p>
 <p>Choose <b>View path</b> to trace the robot’s center from S to F. Drag the timeline to see the robot and field at any moment. The solid line shows the route already driven. Dashes show the rest.</p>
 <p><b>Keyboard</b> &nbsp; Space plays or pauses. ← / → seek one second, or five with Shift. P toggles the path, C changes the camera and Esc goes back.</p>
 <p><b>Controller</b> &nbsp; A plays or pauses. D-pad left / right seeks. X toggles the path, Y changes speed, View changes the camera and B goes back.</p></details>
 <details><summary>Simulation limits</summary><p>${selectorModels[id].cad?'The robot and field use Fusion geometry.':'The field uses Fusion geometry. This low-poly robot has estimated dimensions and mechanism travel.'}
 ${nov?'938M uses 4 in wheels and 36 to 84 tooth gearing. A 600 rpm cartridge gives about 257 rpm at the wheels. The rear ram needs an impact of at least 13.5 in/s.':id==='classic'?'The drivetrain models 3.25 in wheels at 360 rpm.':''} Acceleration, gripping and collisions are simulated. Bots drive autonomous. Scores are practice estimates without referee calls or tournament ranking.</p></details>
 `+btn('close','Got it',true));
}
// Local Blue seats have separate preferences for head-to-head and alliance play.
// Keep them out of the online roster, including when a guest disconnects.
const rivalChoices=['Standard',...Object.keys(practiceTeams)];
function rivalModelName(id){
 return robotName(id);
}
const rivals={'1v1':{1:'Standard'},'2v2':{1:'Standard',3:'Standard'}};
try{
 const saved=JSON.parse(localStorage.getItem('override-opponents'));
 for(const [format,seats] of Object.entries(rivals)){
  for(const id of Object.keys(seats)){
   const choice=saved?.[format]?.[id];
   if(rivalChoices.includes(choice)&&!Object.values(seats).includes(choice))seats[id]=choice;
  }
 }
}catch{}
function opponent(id){
 const team=!link&&rivals[mode]?.[id];
 return team&&team!=='Standard'?team:'';
}
function practiceModels(){
 const models=matchModels(link);
 for(const id of [1,3]){
  const team=opponent(id);
  if(team)models[id]=practiceProfile(team).model;
 }
 return models;
}
function rivalRow(id){
 return `<div class="rivalRow">
  <div class="rivalButtons" role="group" aria-label="${label(id)} opponent">
   <b>${label(id)}</b>
   ${rivalChoices.map(team=>`<button id="rival-${id}-${team}" data-act="rival-${id}-${team}">${team}</button>`).join('')}
  </div>
  <div class="rivalTactic" id="tactic-${id}" aria-live="polite"></div>
 </div>`;
}
function refreshRivals(){
 const seats=rivals[mode];
 for(const [id,choice] of Object.entries(seats)){
  for(const team of rivalChoices){
   const button=$('rival-'+id+'-'+team);
   button.setAttribute('aria-pressed',String(choice===team));
   const swap=team!=='Standard'&&team===seats[id==='1'?3:1];
   button.title=team==='Standard'?'Roller Claw Cascade':practiceProfile(team).name+(swap?' · Swap starting walls':'');
  }
  const profile=opponent(id)&&practiceProfile(choice);
  $('tactic-'+id).innerHTML=profile?
   '<strong>'+safe(profile.name)+' · '+safe(rivalModelName(profile.model))+'</strong> '+safe(profile.style):
   '<strong>Roller Claw Cascade</strong> Scores nearby pieces and claims its home toggle.';
 }
}
function pickRival(action){
 const seats=rivals[mode];
 if(link||activePanel!=='choose'||!seats)return;
 if(action==='rival-pair'&&mode==='2v2'){
  seats[1]='938X';seats[3]='938Z';
 }else{
  const [,id,team]=action.split('-');
  if(!Object.hasOwn(seats,id)||!rivalChoices.includes(team))return;
  // Move a team to the other starting wall by swapping seats.
  const other=id==='1'?3:1;
  if(team!=='Standard'&&seats[other]===team)seats[other]=seats[id];
  seats[id]=team;
 }
 try{localStorage.setItem('override-opponents',JSON.stringify(rivals))}catch{}
 refreshRivals();
 s=newState(mode,!cfg.auto,practiceModels());dirty=true;
}
function rivalSummary(){
 if(link)return '';
 const teams=s.bots.filter(r=>r.profile).map(r=>label(r.id)+' · '+safe(r.profile));
 const mate=s.bots[2];
 const summary=mate?.partnerStrategy?'<p class="partnerRecap">Red 2 · '+safe(mate.partnerAuton||(cfg.auto?'Simulator auto':'Auton off'))+' · '+partnerStrategies[mate.partnerStrategy]+'</p>':'';
 return summary+(teams.length?'<p class="rivalSummary">'+teams.join(' &nbsp; / &nbsp; ')+'</p>':'');
}
function choose(v){
 mode=v;
 if(v==='skills')return skillsSetup();
 show('choose',v+(v==='1v1'?' practice':' alliance match'),`
  <div class="matchInfo"><strong>${safe(robotName())}</strong><span>${cfg.auto?'0:15 auto · 0:10 scoring · ':''}1:45 driver</span></div>
  ${v==='2v2'?'<div class="matchTeams"><div class="redTeam">':''}
  ${autonPicker()}${partnerControls()}
  ${v==='2v2'?'</div>':''}
  <section id="localRivals" aria-labelledby="rivalTitle">
   <div class="row"><h3 id="rivalTitle">Practice opponents</h3>
    ${v==='2v2'?'<button data-act="rival-pair">Pair 938X + 938Z</button>':''}
   </div>
   ${Object.keys(rivals[v]).map(id=>rivalRow(+id)).join('')}
   <p>Team tactics are estimates from match footage. Choose match loads and starting positions next.</p>
  </section>
  ${v==='2v2'?'</div>':''}
  ${btn('matchLoads','Play against bots',true)}
  <div class="onlineOptions">${btn('host','Host online')}${btn('join','Join online')}</div>`);
 connectAutonPicker();connectPartner();refreshRivals();
}
function disconnect(){
 let old=link;link=null;guest=false;states={};old?.close();match=0;
}
function menu(){
 staging=null;matchStarts=null;
 $('testRig').hidden=true;
 previewing=false;$('preview').hidden=true;
 disconnect();playing=false;player=0;dismiss();s=newState('2v2',false,matchModels());$('game').hidden=true;$('home').hidden=false;resetCam();
}
function enter(){
 staging=null;
 station=driverStation(s.bots[player]);
 $('rivalTag2').hidden=true;
 for(const id of [1,3]){
  const tag=$('rivalTag'+id);
  tag.hidden=true;tag.textContent=link?'':s.bots[id]?.profile||'';
 }
 previewing=false;$('preview').hidden=true;
 dismiss();playing=true;syncControls();inputs={};resetKeys();lastInput={};clock=0;
 $('game').hidden=s.mode==='test';$('testRig').hidden=s.mode!=='test';$('home').hidden=true;resetCam();
}
function start(){
 player=0;match++;s=newState(mode,!cfg.auto,practiceModels(),loadPlan);
 applyPositions(s);
 startAuton(s);
 for(const r of s.bots){
  r.ai=r.id!==0&&states[r.id]!=='open';
  const team=opponent(r.id);
  if(r.ai&&team)r.profile=team;
  else if(!link&&r.ai&&rivals[mode]?.[r.id]==='Standard')standardRivals.add(r);
 }
 configurePartner(s);
 s.countdownMs=3000;
 then=performance.now();
 enter();publish();
}
function drivingNotice(r){
 const d=r?.driveReview;
 if(!d||![d.hits,d.peak,d.tips,d.severity].every(n=>Number.isSafeInteger(n)&&n>=0)||
    d.severity<3||!(d.hits+d.tips))return '';
 const events=[];
 if(d.hits)events.push(d.hits+' hard impact'+(d.hits===1?'':'s')+' (peak '+d.peak+' in/s)');
 if(d.tips)events.push(d.tips+' near-tip'+(d.tips===1?'':'s')+' under braking');
 const advice=d.tips&&d.hits?'Slow down before contact and lower the lift before reversing.':
  d.tips?'Brake gradually and lower the lift before reversing.':
  'Ease off the throttle earlier and approach obstacles more slowly.';
 return '<aside class="driveWarning" role="note" aria-label="Rough driving warning">'+
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v5m0 3h.01"/></svg>'+
  '<div><strong>Rough driving</strong><div class="driveStats">'+events.join(' &middot; ')+'</div>'+
  '<p>This could strain a real robot. '+advice+'</p></div></aside>';
}
function endScreen(){
 s.finishRecording?.();
 let v=scores(s),a=v.R,b=v.B,solo=s.solo;
 const line=(name,key)=>'<div class="row slot"><span>'+name+'</span><b class="R">'+a[key]+'</b>'+(solo?'':'<b class="B">'+b[key]+'</b>')+'</div>';
 let best=0;
 if(solo)try{best=Math.max(a.total,+localStorage.getItem('override-best')||0);localStorage.setItem('override-best',best)}catch{}
 show('end',solo?'Skills · '+a.total+' points':a.total===b.total?'Draw':a.total>b.total?'Red wins':'Blue wins',
 '<p>'+(solo?'Personal best &nbsp; '+Math.max(best,a.total):'Red &nbsp; '+a.total+' &nbsp; / &nbsp; Blue &nbsp; '+b.total)+'</p>'+
  drivingNotice(s.bots[player])+rivalSummary()+line('Colored halves','pins')+line('Yellow halves','yellow')+line('Midfield','mid')+(solo?'':line('Autonomous','auto'))+
  awpReport(s.autonResult)+
 (s.mode==='skills'&&skillsRuns.length?runButtons(0)+(skillsSaved?'':'<p>Storage unavailable. Replay saved for this tab only.</p>'):'')+
 (guest?'<p>Waiting for the host to restart.</p>':btn('again','Play again',true))+
 (s.mode==='skills'?btn('runs','Skills replays ('+skillsRuns.length+'/5)'):'')+btn('exit','Title screen'),null)
}
function pause(leaving=false){
 if(!playing)return;
 if(!guest&&!link)s.paused=true;
 if(s.mode==='test')return show('pause','Test paused',btn('close','Resume',true)+controlButtons()+btn('audio','Sound settings')+
  (hasFloorFeed(s.bots[0])?btn('testTippedPin','Tipped pin')+btn('testTippedCup','Tipped cup'):'')+
  (isNov(s.bots[0])?btn('testRight','Right a cup')+btn('testFeed','Pin into cup')+btn('testDrop','Pin onto goal'):'')+btn('testCollision','Pin collision')+btn('testTower','Tower impact')+btn('testQual86','Qual 86')+btn('testBrake','Braking at full lift')+btn('testStack','Upright stack')+btn('testGoal','Goal fit')+btn('testScore','Stack score')+btn('testCup','Loose cup')+btn('testWall','Wall toggle')+btn('testReset','Reset test')+btn('exit','Return to menu'));
 show('pause',link?'Online match':leaving?'Leave match?':'Paused',rivalSummary()+
 (link?'<p>Online matches keep running. '+(guest?'A bot takes over when you leave.':'Leaving disconnects your guests.')+'</p>':'')+btn('close','Resume',true)+controlButtons()+btn('audio','Sound settings')+(!link?btn('again','Restart')+btn('positions','Edit starting positions'):'')+(s.solo&&s.elapsed>0?btn('stop','Finish Skills now'):'')+btn('exit','Leave match'))
}
function closePanel(){
 if(activePanel==='padBindings'){
  const from=padDraft.source;
  padDraft=null;
  if(from==='settings')return settings();
  if(from==='controller')return show('controller','Controller setup',padGuide()+btn('close','Got it',true));
  if(from==='help')return help();
  return pause();
 }
 if(activePanel==='auton')return closeAuton();
 if(activePanel==='keyboard'){
  keyDraft=null;waitingForKey='';
  return suspendedSettings?settings():pause();
 }
 if(activePanel==='matchLoads')return link?lobby():choose(mode);
 if(activePanel==='runs')return playing?endScreen():skillsSetup();
 if(activePanel==='placement')return backFromPositions();
 if(activePanel==='audio'||activePanel==='settings')sound.volume(cfg.effects);
 if(activePanel==='audio')return pause();
 if(activePanel==='end')return menu();
 if(activePanel==='lobby'||activePanel==='join'||activePanel==='reply'){disconnect();return choose(mode)}
 if(activePanel==='invite')return lobby();
 dismiss();
 if(playing&&!link){
  if(s.countdownMs>0)then=performance.now();
  s.paused=false;
 }
}
modal.oncancel=e=>{e.preventDefault();closePanel()};
let previewing=false,showBots=false;
function onRobotSelected(){
 s=newState(previewing?mode:'2v2',!cfg.auto,previewing?practiceModels():matchModels());
 if(previewing){showBots=true;$('robots').textContent='Hide robots'}
 syncControls();dirty=true;
}
function preview(v){
 staging=null;matchStarts=null;seat=null;
 showBots=false;$('robots').textContent='Show robots';
 mode=v;previewing=true;playing=false;player=-1;
 s=newState(v,!cfg.auto,practiceModels());dismiss();$('home').hidden=true;$('game').hidden=true;
 $('preview').hidden=false;$('modeName').textContent=v==='skills'?'Skills':v;
 az=cfg.top?0:-.4;el=cfg.top?pi/2:.82;magnify=1;dirty=true;
}
function leavePreview(){
 previewing=false;$('preview').hidden=true;menu();
}
// Keep the robot centered in the space beside (or above) the test controls.
function measureTestArea(){
 const portrait=innerWidth<=760&&innerHeight>=innerWidth;
 const left=portrait?10:($('testPanel').getBoundingClientRect?.().right??300)+12;
 const top=portrait?56:68;
 const bottom=portrait?innerHeight*.56-58:innerHeight-(innerWidth>880?113:58);
 testArea={left,top,width:Math.max(120,innerWidth-left-12),height:Math.max(90,bottom-top)};
}
function frameTestBot(v,dpr,span,height){
 const r=s.bots[0],a=testArea;
 const liftHeight=robotHeight(r.lift,r);
 const rise=Math.cos(el),depth=Math.sin(el),f=Math.cos(az),g=Math.sin(az);
 // Frame the complete tilted lift in the follow view. Preserve the upright
 // scale when the mast leans toward the camera to avoid zooming in on a tip.
 const top=chassisPoint(r,0,liftHeight,0),dx=top.x-r.x,dz=top.z-r.z;
 const target=followBot&&s.towerDrill&&s.goals[s.towerDrill.goal];
 const subjectW=followBot?Math.max(target?71:s.collisionDrill?54:35,26+Math.abs(dx*f-dz*g)):span;
 const projectedH=Math.abs((dx*g+dz*f)*depth-top.y*rise);
 const subjectH=followBot?Math.max(target?45:30,26*depth+Math.max(liftHeight*rise,projectedH)+4):height;
 const scale=Math.min(a.width/subjectW,a.height/subjectH)*magnify;
 // Keep space beyond the goal so the upper pieces stay in view as they fall.
 let x=followBot?r.x+dx/2:0,z=followBot?r.z+dz/2:0,y=followBot?top.y/2:8;
 if(followBot&&s.collisionDrill){x+=10*Math.cos(r.a);z+=10*Math.sin(r.a)}
 if(target){
  const lead=Math.min(1.4,20/dist(r,target));
  x+=(target.x-r.x)*lead;z+=(target.z-r.z)*lead;y=Math.max(y,13);
 }
 v.zoom=scale*dpr;
 v.cx=(a.left+a.width/2)*dpr-(x*f-z*g)*v.zoom;
 v.cy=(a.top+a.height/2)*dpr-((x*g+z*f)*depth-y*rise)*v.zoom;
}
function testCamera(follow,wallSide=false){
 followBot=follow;magnify=1;dirty=true;
 az=follow?(wallSide?-.22:.64):0;el=follow?(wallSide?.51:.4):1.18;
 $('testCamName').textContent=follow?'Full field':'Follow robot';
}
function testPosition(preset){
 mode='test';player=0;s=newState('test',true,matchModels());
 const r=s.bots[0],spec=robotSpec(r),nov=isNov(r),atWall=preset==='testWall';
 const flaps=hasFlaps(r),gripper=jawOnly(r),bands=hasFixedRollers(r),air=useAirJaws(r.model);
 const through=hasThroughIntake(r);
 const floorTest=hasFloorFeed(r)&&(preset==='testTippedPin'||preset==='testTippedCup');
 r.z=0;r.a=0;
 if(nov&&(preset==='testFeed'||preset==='testDrop')){
  // Both drills put the preload on its side at the rear of the robot.
  const goal=s.goals.find(g=>g.q===1&&g.c==='R');
  if(preset==='testDrop'){
   Object.assign(r,{x:goal.x+spec.goalSeat,z:goal.z,a:pi,claw:1,clawTarget:1});
  }else{
   r.x=-42;r.cup='c';
   const index=s.parts.findIndex(p=>p.stack.length===1&&p.stack[0]==='c');
   s.parts.splice(index,1);
  }
  loose(s,r.x-10.4*Math.cos(r.a),r.z,[r.feed.item],r.a+pi);
  r.feed=null;
 }else if(floorTest||preset==='testCup'||preset==='testStack'||preset==='testRight'){
  // NOV can take a cup with the preload staged. A whole stack needs
  // both slots, so in that drill the preload is already on the goal.
  const g=s.goals.find(g=>g.q===1&&g.c==='R');
  if(!nov||preset==='testStack'){
   g.stack.push(nov?r.feed.item:r.pin);
   if(nov)r.feed=null;
   r.pin='';
  }
  r.claw=r.clawTarget=1;
  if(floorTest){
   // Move one existing field object so the drill preserves the inventory.
   r.x=-40;r.z=7;
   const pin=preset==='testTippedPin';
   const part=s.parts.find(p=>p.stack.length===1&&(pin?isPin(p.stack[0]):p.stack[0]==='c'));
   Object.assign(part,{x:r.x+(through?-9.65:spec.reach+2),z:r.z,angle:0,rad:2.35});
  }else if(preset==='testRight'){
   r.x=-40;r.z=7;
   const cup=s.parts.find(p=>p.stack.length===1&&p.stack[0]==='c');
   Object.assign(cup,{x:r.x+9.8,z:r.z+.5,angle:pi-.83,rad:2.35});
  }else if(preset==='testStack'){
   const pair=s.parts.find(p=>p.stack[0]==='c'&&p.stack[1]==='YY');
   pair.x=g.x+12;pair.z=g.z;
   Object.assign(r,{x:pair.x+(gripper?spec.reach:9.5),z:pair.z,a:through?0:pi});
  }else{
   const cup=nearest(s.parts,{x:-CAD.p,z:0},p=>p.stack.includes('c'));
   const single=s.parts.find(p=>p.stack.length===1&&p.stack[0]==='c');
   [cup.stack,single.stack]=[single.stack,cup.stack];
   r.x=through?cup.x+9.46:cup.x-(gripper?spec.reach:Math.max(spec.reach,r.rad+1.57)+.6);
  }
 }else if(preset==='testCollision'){
  // Reuse three actual field pins. The near one transfers its momentum
  // to two angled pins so the driver can compare speed and deflection.
  r.x=-56;r.z=9;
  const pins=s.parts.filter(p=>p.angle!==null&&isPin(p.stack[0])).slice(0,3);
  const poses=[[-37,10,pi/2],[-31,6.4,.6],[-31,13.6,-.9]];
  pins.forEach((p,i)=>[p.x,p.z,p.angle]=poses[i]);
  s.collisionDrill={ids:pins.map(p=>p.id),peak:0};
 }else if(preset==='testTower'||preset==='testQual86'||preset==='testScore'){
  const qual=preset==='testQual86';
  const score=preset==='testScore';
  const goal=s.goals.findIndex(g=>g.q===1&&g.c==='R'),g=s.goals[goal];
  // Both drills use the preload and real field pieces. The Berkeley
  // Qual 86 setup approximates the approach, with no scripted impact.
  g.stack.push(nov?flip(r.feed.item):r.pin);
  r.pin='';if(nov)r.feed=null;
  const take=item=>{
   const index=s.parts.findIndex(p=>p.stack.length===1&&p.stack[0]===item);
   return s.parts.splice(index,1)[0].stack[0];
  };
  for(let i=0;i<(score?2:3);i++){
   g.stack.push(take('o'));
   if(!qual||i<2)g.stack.push(take('RY'));
  }
  if(score){
   const lift=topHeight(g)+3;
   Object.assign(r,{x:g.x+14,z:g.z+2,a:pi,lift,liftTarget:lift,cup:take('o'),pin:take('RY'),paired:true});
   s.scoreDrill={goal,count:g.stack.length,points:scores(s).R.pins};
  }else{
   s.towerDrill={goal,count:g.stack.length};
   if(qual)s.towerDrill.qual86=true;
   const a=pi+.285,offset=qual?(hasSideRollers(r)?2.25:.6):0,lift=qual?8:10;
   Object.assign(r,{x:g.x-32*Math.cos(a)-offset*Math.sin(a),
    z:g.z-32*Math.sin(a)+offset*Math.cos(a),a,lift,liftTarget:lift});
  }
 }else if(preset==='testBrake'){
  Object.assign(r,{x:-25,z:-59,lift:spec.liftMax,liftTarget:spec.liftMax});
  s.brakeDrill=true;
 }else if(preset==='testGoal'){
  const g=s.goals.find(g=>g.q===1&&g.c==='R');
  // Start slightly off center with the preload raised above the red goal.
  if(nov){r.pin=flip(r.feed.item);r.feed=null}
  Object.assign(r,{x:g.x+13.8,z:g.z+.95,a:pi,claw:.12,clawTarget:.12,
   lift:topHeight(g),liftTarget:topHeight(g)});
 }else if(preset==='testAuton'){
  // A manual rehearsal uses the match stacks and the selected route start.
  // Leave the field live after the timer so a driver can finish a demo.
  const book=autonBook(),spot=autonById(book,book.selected)?.spot||book.presets[0].spot;
  Object.assign(r,spotPose(r,spot));
  for(const g of s.goals)if(g.c==='N')g.stack=['YY'];
  s.autonDrill=true;
 }else if(atWall){
  r.x=nov?-wall+r.rad+ramRunup:clamp(-wall+spec.rear+.5,-wall+r.rad,-56);
  s.ramDrill=nov;
 }else r.x=-42;
 enter();measureTestArea();testCamera(true,atWall);
 if(s.autonDrill)testCamera(false);
 if(preset==='testGoal'||preset==='testStack'){az=-pi;el=.63}
 if(s.scoreDrill){az=-pi;el=.43}
 if(s.towerDrill){az=-r.a;el=.44}
 if(s.collisionDrill){az=0;el=1.08}
 $('engineInfo').textContent='cannon-es / '+Math.round(1/dt)+' Hz';
 if(s.brakeDrill){az=0;el=.3}
 if(preset==='testRight'||floorTest){az=.9;el=.59}
 if(through&&(floorTest||preset==='testStack'||preset==='testCup')){az=-.42;el=.48}
 if(preset==='testFeed'||preset==='testDrop'){az=preset==='testDrop'?-pi+.23:.23;el=.31}
 $('testLift').max=spec.liftMax;
 $('liftLimit').textContent=spec.liftMax.toFixed(1)+' in';
 $('testSpecs').textContent=(2*tire(r))+' in wheels  /  '+Math.round(maxRpm(r))+' rpm';
 for(const id of ['testFlip','novPanel','testFeed','testDrop','testRight'])$(id).hidden=!nov;
 for(const id of ['testTippedPin','testTippedCup'])$(id).hidden=!hasFloorFeed(r);
 $('jawControls').hidden=bands;
 $('testClaw').disabled=bands;
 $('testClaw').step=air?'100':'1';
 $('jawLabel').textContent=air?'Pneumatic claw':spec.motorJaw?'Motorized claw':'Claw opening';
 $('toggleButtons').hidden=nov;
 $('ramOrder').hidden=!nov;
 $('toggleLabel').textContent=nov?'Rear ram':flaps?'Twin flaps':'Rear toggle';
 $('toggleButtons').setAttribute('aria-label',flaps?'Twin toggle flaps':'Rear toggle motor');
 $('testRollerLabel').textContent=through?'Rear intake to front claw':nov?'Front claw rollers':gripper?'Automatic grip':bands?'Intake bands':air?'Lower intake':'Claw rollers';
 $('rollerIn').textContent=gripper?'Grip':'Intake';
 $('rollerOut').textContent=through?'Reverse':gripper?'Release':'Eject';
 testReadings(r);
}
$('feedIn').onpointerdown=e=>{
 e.currentTarget.setPointerCapture(e.pointerId);keys.g=true;
};
$('feedIn').onlostpointercapture=()=>{delete keys.g};
$('feedIn').onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();keys.g=true}};
$('feedIn').onkeyup=$('feedIn').onblur=()=>{delete keys.g};
const testMotors={
 rollerIn:['rollerMotor',1],rollerOff:['rollerMotor',0],rollerOut:['rollerMotor',-1],
 toggleFwd:['toggleMotor',1],toggleOff:['toggleMotor',0],toggleRev:['toggleMotor',-1]
};
$('testLift').oninput=e=>{if(s.mode==='test')s.bots[0].liftTarget=Number(e.target.value)};
$('testClaw').oninput=e=>{
 if(s.mode!=='test'||hasFixedRollers(s.bots[0]))return;
 const r=s.bots[0],value=Number(e.target.value)/100;
 r.clawTarget=useAirJaws(r.model)?Math.round(value):value;
};
function ramHint(r,sw){
 if(!isNov(r)||!sw)return '';
 const [x,z]=dirs[sw.q],color=colorName[sw.c];
 const next=colorName[toggleColor(sw,-toggleOrientation(sw))];
 if(sw.ram)return 'Turning to '+next;
 if(sw.delay>0)return color+' toggle';
 if(r.lift>ramLiftMax&&(s.ramDrill||r.ramLock===sw.q||sw.c!==(s.solo?home(sw.q):r.c)))
  return 'Lower the lift to '+ramLiftMax+' in or less before ramming';
 const gap=wall-r.rad-x*r.x-z*r.z;
 if(r.ramLock===sw.q)return color+' toggle · Drive 2 in clear before the next hit';
 if(!s.ramDrill&&sw.c===(s.solo?home(sw.q):r.c))return '';
 const aligned=x*Math.cos(r.a)+z*Math.sin(r.a)<-.9&&Math.abs(x*r.z-z*r.x)<12.9;
 if(!aligned)return s.ramDrill?'Aim the rear at the middle of the wall bar':'';
 if(gap<ramClearance)return 'Pull forward for a run-up';
 const reverse='Hold '+controlHint('v');
 return reverse+' to ram · '+color+' → '+next;
}
function testReadings(r){
 const speed=Math.hypot(r.vx,r.vz);
 function write(id,value){
  const target=$(id);if(target.textContent!==value)target.textContent=value;
 }
 write('testSpeed',speed.toFixed(1));
 if(s.autonDrill){
  const started=s.drillStart!=null;
  const elapsed=started?s.elapsed-s.drillStart:0;
  write('engineInfo',!started?'Ready to drive':elapsed<15?elapsed.toFixed(2)+' / 15 s':'15 s complete');
  write('testSpecs','X '+r.x.toFixed(1)+'   Z '+r.z.toFixed(1)+' in   ·   '+rotationDegrees(r.a*180/pi)+'°   ·   Lift '+r.lift.toFixed(1)+' in');
 }
 const tilt=Math.acos(Math.cos(r.pitch)*Math.cos(r.roll));
 write('testTilt',(tilt*180/pi).toFixed(1)+'°');
 write('testPeak',(r.peakTilt*180/pi).toFixed(1)+'°');
 $('tiltMeter').style.transform='scaleX('+r.balance+')';
 $('tiltMeter').style.backgroundColor=r.balance>.65?'#ff635c':r.balance>.32?'#ffac46':'#60d9c0';
 const treadSpeed=Math.abs(r.vx*Math.cos(r.a)+r.vz*Math.sin(r.a));
 write('testRpm',String(Math.round(treadSpeed*60/(2*pi*tire(r)))));
 write('testLiftNow',r.lift.toFixed(1)+' in');
 write('totalHeight',robotHeight(r.lift,r).toFixed(1)+' in');
 const jaws=r.clawTarget>.5?(r.claw>.99?'Open':'Opening'):
  r.claw>.13?'Closing':r.cup||r.pin?'Gripping':'Closed';
 write('testClawNow',pneumatic(r)?jaws:Math.round(r.claw*100)+'%');
 if(Math.abs(Number($('testLift').value)-r.liftTarget)>.05)$('testLift').value=r.liftTarget;
 const opening=useAirJaws(r.model)?Math.round(r.clawTarget)*100:Math.round(r.clawTarget*100);
 if(opening!==Number($('testClaw').value))$('testClaw').value=opening;
 for(const [id,[motor,value]] of Object.entries(testMotors)){
  const held=motor==='rollerMotor'?(padInput.intake||keyboardIntake(r)):(padInput.toggle||keyboardToggle());
  const active=String((held||r[motor])===value);
  if($(id).getAttribute?.('aria-pressed')!==active)$(id).setAttribute?.('aria-pressed',active);
 }
 if(isNov(r)){
  write('feedState',r.feed?.phase==='ready'?colorName[r.feed.item[0]]+' up · Ready':r.feed?.phase==='intake'?'Feeding':r.feed?'Flipping':r.flip<1?'Returning':'Empty');
  $('feedIn').setAttribute?.('aria-pressed',String(!!(keys.g||padInput.feed)));
  $('testFlip').disabled=r.feed?.phase!=='ready'||!!r.righting;
 }
 const {part,sw:nearBar}=targets(s,r);
 const sw=isNov(r)?nearBar:s.switches[r.toggleContact];
 const next=sw&&toggleColor(sw,Math.sign(sw.travel));
 write('toggleState',sw?colorName[sw.c]+(sw.travel?' → '+colorName[next]:''):'No contact');
 $('toggleState').className=sw?sw.c:'';
 const frontCup=part&&part.angle!==null&&!isPin(part.stack[0]);
 const ram=ramHint(r,sw);
 const hint=ram?ram:r.righting||r.feed?.phase==='through'||isNov(r)&&(r.feed||frontCup)?pickupInstructions(r):r.ttl>0?r.note:
  isNov(r)&&rearTarget(s,r)?pickupInstructions(r):
  r.balance>.62?'Wheels lifting · Ease off to settle':
  s.brakeDrill?(wantsPadHints()?padText('w')+' to '+Math.round(maxRpm(r))+' rpm, then '+padText('s'):
   'Hold '+keyText(cfg.tank?'w':'d')+' to '+Math.round(maxRpm(r))+' rpm, then hold '+keyText('v')+' to reverse'):
  sw&&!isNov(r)?'Wall contact · '+(sw.delay>0?'Turning':colorName[sw.c])+' · '+controlHint('q')+' to pulse':
  r.cup||r.pin?'Holding '+(r.cup&&r.pin?'cup and pin':r.cup?'cup':'pin'):
  pickupInstructions(r)||'Drag to orbit · Scroll to zoom · '+controlHint('c')+' to switch view';
 if(s.scoreDrill){
  const {goal,count,points}=s.scoreDrill,g=s.goals[goal],m=towerSocket(g),c=gripCenter(r);
  const depth=m.y+halfPiece-c.y,offset=dist(c,m);
  const up=controlHint('i'),down=controlHint('k'),score=controlHint('x');
  const angle=az+r.a;
  const key=cfg.tank?'w':Math.abs(Math.cos(angle))>Math.SQRT1_2?(Math.cos(angle)>0?'d':'a'):(Math.sin(angle)>0?'s':'w');
  const drive=wantsPadHints()?'Use '+padText('w'):'Hold '+keyText(key);
  const retry=' · Select Stack score to retry';
  write('testHint',g.stack.length<count?'Tower knocked over'+retry:
   g.stack.length===count+2?'Stack seated · +'+(scores(s).R.pins-points)+' points'+retry:
   !r.cup?s.parts.some(p=>p.air?.owner===r.id&&!p.air.tumble)?'Pair falling':'Missed'+retry:
   r.cupSocket===goal?'Cup depth '+Math.max(0,depth).toFixed(1)+' / 3.0 in · '+score+' to release':
   depth>.02?up+' to lift clear of the pin':
   !onGoal(r,g)&&offset>socketMouth?drive+' against the goal · '+offset.toFixed(1)+' in off center':
   offset>socketMouth?'Let the lift settle · '+offset.toFixed(1)+' in off center':
   down+' to lower · '+Math.max(0,-depth).toFixed(1)+' in above the pin');
 }else if(s.collisionDrill){
  const forward=wantsPadHints()?'Use '+padText('w'):'Hold '+keyText(cfg.tank?'w':'d');
  const peak=s.collisionDrill.peak;
  write('testHint',peak>0?'Peak pin speed '+peak.toFixed(1)+' in/s  \u00b7  Select Pin collision to reset':
   forward+' to knock the first pin into the other two');
 }else if(s.towerDrill){
  const {goal,count}=s.towerDrill,left=s.goals[goal].stack.length;
  const forward=wantsPadHints()?'Use '+padText('w'):'Hold '+keyText(cfg.tank?'w':'d');
  const preset=s.towerDrill.qual86?'Qual 86':'Tower impact';
  const speed=s.towerDrill.approach;
  const result=speed===undefined?'':speed.toFixed(1)+' in/s approach · ';
  write('testHint',left<count?result+(count-left)+' fell · '+left+' seated · Select '+preset+' to reset':
   result&&!s.goals[goal].sway?result+left+' seated · Select '+preset+' to retry':
   s.towerDrill.qual86?forward+' · Qual 86 approximation · '+(wantsPadHints()?'Try partial throttle':'Add '+keyText('shift')+' to go slowly'):
   forward+' to hit the tower · Change lift height to try a different impact');
 }else write('testHint',hint);
}
// The host owns the simulation. Guests send commands and get display snapshots.
function connect(asGuest){
 disconnect();guest=asGuest;
 let current=createLink({host:!guest,ice:relay,onChange(i,state){
  if(current!==link)return;
  states[i]=state;
  if(guest){
   if(state==='open')show('reply','Connected','<p>Waiting for the host to start the match.</p>');
   if(state==='closed'||state==='failed'){
    if(playing||staging){menu();show('lost','Connection ended','<p>The host disconnected or the network route was lost.</p>')}
    else if(activePanel==='reply')show('join','Connection failed',joinText());
   }
  }else{
   if(staging&&staging.field.bots[i]){
    staging.ready[i]=false;staging.field=newState(mode,!cfg.auto,matchModels(link));
    refreshPositions();sendPositions();
   }
   if(playing&&s.bots[i]){s.bots[i].ai=state!=='open';inputs[i]={};if(state==='open')publish()}
   if(activePanel==='lobby'||activePanel==='invite'&&i===inviting&&state==='open')lobby();
   if(activePanel==='invite'&&state==='failed')error('Connection failed. Make a new invite or configure a TURN relay.');
  }
 },onData(i,msg){
  if(current!==link)return;
  if(!playing&&['spot','layout','layoutBack'].includes(msg.kind))return positionMessage(i,msg);
  if(guest){
   if(msg.kind!=='state'||!Number.isInteger(msg.slot)||![1,2,3].includes(msg.slot)||!Array.isArray(msg.s?.bots)||!msg.s.bots[msg.slot]||!['1v1','2v2'].includes(msg.s.mode))return;
   const fresh=!playing||match!==msg.match;
   if(!['auto','drive','done'].includes(msg.s.phase)||!Number.isFinite(msg.s.time))return;
   s=msg.s;player=msg.slot;mode=s.mode;match=msg.match;
   if(fresh)enter();dirty=true;
  }else if(playing&&s.bots[i]&&msg.match===match&&!s.countdownMs){
   if(msg.kind==='drive'&&Number.isFinite(msg.x)&&Number.isFinite(msg.z)){
    inputs[i]=drivePacket(msg);
    lastInput[i]=performance.now();
   }else if(msg.kind==='act'&&actions.includes(msg.key)&&s.phase==='drive')action(s,s.bots[i],msg.key);
  }
 }});
 link=current
}
let inviting=0;
function publish(){
 if(!link||guest||!playing)return;
 for(let r of s.bots)if(states[r.id]==='open')link.send(r.id,{kind:'state',match,slot:r.id,s})
}
function lobby(){
 let body='<p>You drive Red 1 with '+robotName()+'. Make a separate invite for each friend. Empty seats use bots.</p>';
 for(let i=1;i<(mode==='1v1'?2:4);i++){
  let ready=states[i]==='open';
  body+='<div class="row slot"><b class="'+(i%2?'B':'R')+'">'+label(i)+'</b><span>'+(ready?robotName(link.modelFor(i)):states[i]==='connecting'?'Pending':'Bot')+'</span><button data-act="'+(ready?'remove':'invite')+i+'">'+(ready?'Remove':'Invite')+'</button></div>'
 }
 show('lobby',mode+' lobby',body+btn('matchLoads','Match loads',true)+'<p>Keep this tab active. Private connection codes can contain network addresses. Some networks need a TURN relay in Settings.</p>')
}
function joinText(){return '<p>Paste the private invite from your host. Share codes only with trusted players, since they may contain network addresses.</p><textarea id="code" aria-label="Invite" placeholder="OV1-I…" spellcheck="false"></textarea>'+btn('answer','Create reply',true)}
function codeBox(code){return '<textarea id="out" aria-label="Connection code" readonly>'+safe(code)+'</textarea>'+btn('copy','Copy code')}
async function onlineAction(a,b){
 let old=link;
 try{
  if(a==='host'){connect(false);lobby();return}
  if(a==='join'){connect(true);show('join','Join a match',joinText());return}
  if(a==='start'){confirmPositions();return}
  if(a==='copy'){
   $('out').select();try{await navigator.clipboard.writeText($('out').value);b.textContent='Copied'}catch{b.textContent='Selected • press Ctrl+C'}return
  }
  if(a.startsWith('remove')){link.drop(+a.at(-1));return}
  if(a.startsWith('invite')){
   inviting=+a.at(-1);let token=inviting;
   show('invite','Invite '+label(token),'<p>Gathering network addresses…</p>','back');
   let offer=await link.offer(token);
   if(link!==old||activePanel!=='invite'||inviting!==token)return;
   show('invite','Invite '+label(token),'<p>Send this code privately. Your friend should select Play → Join online and return the reply.</p>'+codeBox(offer)+'<textarea id="code" aria-label="Reply" placeholder="Paste their OV1-R… reply here" spellcheck="false"></textarea>'+btn('accept','Connect',true),'back');return
  }
  if(a==='back'){if(states[inviting]!=='open')link.drop(inviting);lobby();return}
  if(a==='answer'){
   b.disabled=true;error('Gathering network addresses…');
   let code=await link.answer($('code').value);
   if(link!==old||activePanel!=='join')return;
   show('reply','Return this reply','<p>Send this code privately to the host and keep this window open.</p>'+codeBox(code));return
  }
  if(a==='accept'){b.disabled=true;await link.accept($('code').value);if(activePanel==='invite')error('Connecting to player…')}
 }catch(e){if(link===old){b.disabled=false;error(e.message)}}
}
document.addEventListener('click',async e=>{
 sound.unlock();
 let b=e.target.closest('button[data-act]');if(!b)return;
 let a=b.dataset.act;
 if(a.startsWith('rival-'))return pickRival(a);
 b.blur();
 if(skillsReview)return reviewAction(a);
 if(a==='auton')return openAuton();
 if(a.startsWith('ap-'))return autonEditorAction(a);
 if(a==='runs')return showSkillsRuns();
 if(/^(watch|path)-[0-4]$/.test(a))return startReview(Number(a.at(-1)),a.startsWith('path'));
 if(a==='matchLoads')return showLoads();
 if(a.startsWith('plan-'))return editLoad(a,e.detail===0);
 if(a.startsWith('spot-'))return spotAction(a.slice(5));
 if(a==='positions')return openPositions(playing);
 if(robotSelectorAction(a))return;
 if(s.mode==='test'&&a==='releaseAndLower')return releaseAndLower(s,s.bots[0]);
 if(s.mode==='test'&&hasFloorFeed(s.bots[0])&&(a==='testTippedPin'||a==='testTippedCup'))return testPosition(a);
 if(s.mode==='test'&&isNov(s.bots[0])){
  if(a==='flipPin')return dispatchAction('f');
  if(a==='testFeed'||a==='testDrop'||a==='testRight')return testPosition(a);
 }
 if(['test','testReset','testAuton','testCup','testStack','testWall','testGoal','testScore','testBrake','testTower','testQual86','testCollision'].includes(a))return testPosition(a);
 if(a==='testCam')return testCamera(!followBot,s.bots[0].toggleContact>=0);
 if(s.mode==='test'&&Object.hasOwn(testMotors,a)){
  const [motor,value]=testMotors[a];
  if(motor!=='toggleMotor'||!isNov(s.bots[0]))s.bots[0][motor]=value;
  return;
 }
 if(['1v1','2v2','skills'].includes(a)){preview(a);if(a==='skills')choose(a);return}
 if(a==='exit')return menu();
 if(a==='controller'){
  if(playing&&!link)s.paused=true;
  return show('controller','Controller setup',padGuide()+btn('close','Got it',true))
 }
 if(a==='settings')return settings();
 if(a==='keyboard')return openControls();
 if(a==='edit-xbox'||a==='edit-v5')return openControls(a.slice(5));
 if(activePanel==='padBindings'&&a!=='close')return editPad(a);
 if(activePanel==='keyboard'&&a!=='close')return editKeys(a);
 if(a==='audio'){show('audio','Sound',soundRows()+btn('saveSound','Save sound settings',true));return connectSoundRows()}
 if(a==='saveSound'){savePreferences();return pause()}
 if(a==='robots'){showBots=!showBots;b.textContent=showBots?'Hide robots':'Show robots';dirty=true;return}
 if(a==='help')return help();
 if(a==='save'){
  let url=$('url').value.trim();
  if(url&&!/^turns?:/i.test(url))return error('Enter a turn: or turns: address.');
  relay=url?{urls:url,username:$('username').value,credential:$('password').value}:null;
  cfg.tank=!!Number($('tank').value);cfg.camera=Number($('top').value);cfg.top=cfg.camera===1;
  for(let k of ['auto','hd'])cfg[k]=$(k).checked;
  savePreferences();
  resize();return dismiss()
 }
 if(a==='cam'){
  if(playing)return changeCamera();
  az=0;el=el>1.5?.92:pi/2;magnify=1;dirty=true;return
 }
 if(a==='resetCam')return resetCam();
 if(a==='close')return closePanel();
 if(a==='play')return choose(mode);
 if(a==='pause'||a==='menu')return pause(a==='menu');
 if(a==='stop'&&s.mode==='skills'&&s.elapsed>0){s.phase='done';s.paused=false;return endScreen()}
 if(a==='again')return start();
 if(a==='bots')return confirmPositions();
 await onlineAction(a,b);
});
const actions=['e',' ','q','f','r','l','x'];
function changeCamera(){
 if(s.mode==='test')return testCamera(!followBot,s.bots[0].toggleContact>=0);
 gameCamera((cameraMode+1)%cameraNames.length);
}
function dispatchAction(key){
 if(s.countdownMs>0)return;
 if(guest)link.send(0,{kind:'act',match,key});
 else action(s,s.bots[player],key);
}
window.addEventListener('keydown',e=>{
 if(activePanel==='padBindings'&&padDraft.waiting&&e.key==='Escape'){
  e.preventDefault();padDraft.waiting='';updatePadEditor('Listening canceled.');return;
 }
 if(captureKey(e))return;
 if(!e.repeat)sound.unlock();
 if(activePanel==='selector'&&e.key.startsWith('Arrow')){
  const next=adjacentModel(e.target,+(e.key==='ArrowRight')-+(e.key==='ArrowLeft'),+(e.key==='ArrowDown')-+(e.key==='ArrowUp'));
  if(next){e.preventDefault();next.focus()}
  return;
 }
 if(modal.open||e.altKey||e.ctrlKey||e.metaKey)return;
 let k=e.key.toLowerCase();
 if(skillsReview)return reviewKey(e,k);
 if(previewing&&k==='escape'){menu();return}
 if(!playing)return;
 if(e.target?.type==='range'&&k.startsWith('arrow'))return;
 if(e.target?.tagName==='BUTTON'&&(k===' '||k==='enter'))return;
 k=boundAction(e);
 if(!k&&e.key!=='Escape')return;
 e.preventDefault?.();
 if(e.repeat)return;
 noteKeyboardInput();
 if(e.key==='Escape'||k==='pause')return pause();
 if(k==='c')return changeCamera();
 const wasHeld=keys[k];
 heldCodes.set(e.code||physicalKey(e),k);
 keys[k]=true;
 if(wasHeld)return;
 // Keep the existing score and drop commands on the multiplayer wire.
 const command=k==='x'?' ':k==='b'?'x':k;
 if(s.phase==='drive'&&actions.includes(command)&&!(command==='q'&&useNovControls()))dispatchAction(command);
});
addEventListener('keyup',releaseKey);
addEventListener('blur',()=>{
 resetKeys();stopPad();
 if(skillsReview)return seekReview(skillsReview.time);
 if(playing&&!modal.open&&!link&&s.phase!=='done')pause()
});
function drivePacket(u){
 const value=n=>Number.isFinite(n)?clamp(n,-1,1):0;
 return {x:value(u.x),z:value(u.z),tank:!!u.tank,slow:!!u.slow,reverse:!!u.reverse,
  feed:u.feed===true,release:u.release===true,intake:Math.sign(value(u.intake)),lift:value(u.lift),jaw:Math.sign(value(u.jaw)),toggle:Math.sign(value(u.toggle))};
}
function controls(){
 if(modal.open||s.countdownMs>0||s.phase!=='drive'||!padFocused)return drivePacket({});
 const x=+!!keys.d-+!!keys.a,z=+!!keys.s-+!!keys.w;
 let f=Math.cos(az),h=Math.sin(az);
 const useStick=!!(padInput.x||padInput.z),release=!!(padInput.release||keys.release||keys.i&&keys.k);
 return drivePacket({...padInput,tank:useStick||cfg.tank,slow:!!(keys.shift||padInput.slow),reverse:!!(keys.v||padInput.reverse),
  feed:!!(padInput.feed||keys.g),release,lift:release?-1:padInput.lift||(+!!keys.i-+!!keys.k),
  toggle:padInput.toggle||keyboardToggle(),
  jaw:hasFixedRollers({model:driverModel()})?0:padInput.jaw||(+!!keys.o-+!!keys.p),
  intake:padInput.intake||keyboardIntake({model:driverModel()}),x:useStick?padInput.x:cfg.tank?x:x*f+z*h,z:useStick?padInput.z:cfg.tank?z:z*f-x*h});
}
function pickupInstructions(r){
 const msg=pickupHint(s,r);
 if(msg==='Run through intake')return 'Hold '+controlHint('e')+' to feed from rear to front';
 if(msg==='Resume rear intake')return controlHint('e')+' to resume  /  '+controlHint('b')+' to return';
 if(r.feed?.phase==='through')return msg+' · '+Math.round(r.feed.t*100)+'%';
 if(!msg)return '';
 if(msg==='Close the pneumatic claw'||msg==='Close the motorized claw')return controlHint('p')+' or '+controlHint('e')+' to grip';
 if(msg.startsWith('Intake the tipped '))return 'Hold '+controlHint('e')+' to lift the '+msg.slice('Intake the '.length);
 if(msg.startsWith('Keep intaking to lift the ')){
  const piece=msg.slice('Keep intaking to lift the '.length);
  return r.rollerMotor>0?'Lifting the '+piece:'Keep holding '+controlHint('e')+' to lift the '+piece;
 }
 if(msg==='Pull cup upright'){
  if(r.rollerMotor>0&&!wantsPadHints())return 'Hold '+keyText('v')+' to back up and right the cup';
  return 'Hold '+controlHint('e')+' + '+controlHint('v')+' to pull the cup upright';
 }
 if(msg==='Run rear intake')return r.lift>.5?'Lower the lift before feeding':'Hold '+controlHint('g')+' to feed the tipped pin';
 if(msg==='Pin staged')return colorName[r.feed.item[0]]+' up · '+controlHint('f')+' to flip';
 if(msg==='Intake the upright cup')return controlHint('e')+' · Intake the upright cup';
 if(msg==='Back up while running intake')return controlHint('v')+' + '+controlHint('e')+' to reverse and intake';
 if(msg==='Intake the upright pin')return controlHint('e')+' · Intake the upright pin';
 if(msg==='Intake the upright stack')return controlHint('e')+' · Grip the whole stack';
 return msg;
}
const autonBreakMs=10000;
// An AWP affects qualification rankings only. Both alliances can earn one.
function awpReport(result,awardsOnly=false){
 if(!result?.awp)return '';
 let rows='';
 for(const team of ['R','B']){
  const a=result.awp[team];
  if(!a)continue;
  const label=a.tier==='sig'?'Sig Auton Win Point':a.tier==='normal'?'Normal Auton Win Point':'';
  if(awardsOnly&&!label)continue;
  const detail=a.violation?'Auton violation':a.perimeter?'Touching perimeter':
   Number(a.halves)+(a.halves===1?' half':' halves')+' · '+Number(a.goals)+(a.goals===1?' goal':' goals')+' with 2+';
  rows+='<div class="awpRow"><b class="'+team+'">'+colorName[team]+' · '+(label||'No AWP')+'</b>'+
   (awardsOnly?'':'<span>'+detail+'</span>')+'</div>';
 }
 if(awardsOnly||!rows)return rows;
 return '<section class="awpReport" aria-label="Autonomous Win Points">'+rows+
  '<details><summary>AWP criteria · SC8</summary>'+
  '<p>Normal requires 6 scored pin halves and 2 goals with at least 2 each. Sig and other direct Worlds qualifiers require 7 halves and 3 such goals.</p>'+
  '<p>Only goals on your side and the center goal count. Center yellow halves are excluded. Both robots must finish clear of the perimeter with no autonomous violations.</p>'+
  '<p>Each alliance can earn one ranking point. The simulator cannot judge all referee calls.</p></details></section>';
}
function autonBreakHud(){
 const result=s.autonResult,active=!!result&&s.countdownMs>0;
 $('autonBreak').hidden=!active;
 if(!active){$('awpAwards').hidden=true;return}
 // Use the host clock for the tally too, so a pause or late join stays in sync.
 const ms=autonBreakMs-s.countdownMs;
 const fraction=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,ms/4000);
 const winner=s.bonus.R===s.bonus.B?'':s.bonus.R>s.bonus.B?'R':'B';
 const award=$('autonAward');
 const message=fraction<1?'Counting points…':!s.bonus.R&&!s.bonus.B?'No bonus · Both fouled':winner?
  (winner==='R'?'Red':'Blue')+' wins · +'+s.bonus[winner]+' points':'Tie · +'+s.bonus.R+' each';
 if(award.textContent!==message){
  award.className=fraction===1?winner:'';
  award.textContent=message;
 }
 const awards=$('awpAwards'),rows=fraction===1?awpReport(result,true):'';
 if(awards.innerHTML!==rows)awards.innerHTML=rows;
 awards.hidden=!rows;
 $('driverIn').textContent=Math.ceil(s.countdownMs/1000)+'s';
 $('breakProgress').style.width=(100*ms/autonBreakMs)+'%';
 return {R:Math.floor(result.R*fraction),B:Math.floor(result.B*fraction),seconds:Math.floor(ms/1000)};
}
function hud(){
 const tally=autonBreakHud();
 const cue=$('countdown');
 const text=tally?'':s.countdownMs>0?String(Math.ceil(s.countdownMs/1000)):
  s.countdownMs===0&&(s.autonResult?s.time>105-.55:s.elapsed<.55)?'GO!':'';
 if(cue.textContent!==text){
  cue.hidden=!text;
  cue.className=text==='GO!'?'go':'';
  cue.textContent=text;
 }
 if(s.mode==='test')return testReadings(s.bots[0]);
 const v=tally?null:scores(s),r=s.bots[player],auto=s.phase==='auto',end=!s.solo&&!auto&&s.time<=10;
 const red=tally?tally.R:v.R.total,blue=tally?tally.B:v.B.total;
 const period=tally?'AUTON COUNT':s.solo?'SKILLS':auto?'AUTONOMOUS':end?'ENDGAME':'DRIVER';
 let t=tally?tally.seconds:Math.ceil(s.time),time=Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
 let board='<div class="score R"><small>'+(s.solo?'SCORE':'RED')+'</small>'+red+'</div><div class="clock"><small>'+period+'</small>'+time+'</div>'+(s.solo?'':'<div class="score B"><small>BLUE</small>'+blue+'</div>');
 if(board!==lastBoard){$('board').innerHTML=board;lastBoard=board}
 if(tally){$('status').textContent='';return}
 const {goal,sw,load}=targets(s,r),queue=loadQueue(s,r.c);
 const index=load&&queue?loadIndex(s,load):0;
 $('upNext').className=s.queue?'automatic':'';
 $('upNext').textContent=queue?nextLoad(queue,index):'';
 $('tag').textContent=label(player)+' • YOU';
 const transfer=r.feed?.phase==='through'?r.feed.stack:null;
 let pin=r.feed&&!transfer?colorName[r.feed.item[0]]+' up · '+(r.feed.phase==='ready'?'Staged':r.feed.phase==='intake'?'Feeding':'Flipping'):r.pin?'↑ '+colorName[r.pin[0]]+' / '+colorName[r.pin[1]]:'No pin';
 const shownPin=transfer?transfer.find(isPin)||r.pin:r.feed?.item||r.pin;
 if(transfer?.some(isPin))pin='Feeding pin';
 const liftingPin=r.righting&&isPin(s.parts.find(p=>p.id===r.righting)?.stack[0]);
 if(liftingPin)pin='Righting pin';
 $('hands').innerHTML='<span class="'+(shownPin&&'RBY'.includes(shownPin[0])?shownPin[0]:'')+'">'+safe(pin)+'</span><span>'+(transfer?.some(v=>!isPin(v))?'Feeding cup':r.righting&&!liftingPin?'Righting cup':r.cup?r.cup==='c'?'Clear ↑':'Gray ↑':'No cup')+'</span>';
 const ram=ramHint(r,sw);
 let hint=transfer?pickupInstructions(r):load&&(load.delivery||load.reset||load.rise)?(loadHint(load,r)||(r.rollerDrive>0&&load.delivery?.robot===r.id?'Taking in the load':'Hold steady to grip')):auto?'Autonomous • control starts at 1:45':ram?ram:r.feed||r.righting?pickupInstructions(r):r.ttl>0?r.note:
  sw&&r.toggleContact===sw.q&&sw.c===(s.solo?home(sw.q):r.c)?'Move clear of the toggle for yellow points':
  isNov(r)&&rearTarget(s,r)?pickupInstructions(r):
  goal&&(!s.solo&&goal.c===opposite(r.c))?'Protected goal':
  goal&&end&&goal.q===4?'Center locked':
  !isNov(r)&&sw&&sw.c!==(s.solo?home(sw.q):r.c)?controlHint('q')+' · Set wall toggle':
  load&&queue&&!queue.length?'Supply empty':
  load&&index<0?'Use the '+queue[0].side+' loader':
  load&&queue&&(s.queue||!roomFor(r,queue[index]))?'Make room for the next load':
  load&&(!r.cup||!r.pin)?controlHint('l')+' · Load from corner':
  pickupInstructions(r)||(end?'Finish inside the diamond':midpoint(r)?'Midfield · +8 if you finish here':'');
 $('status').textContent=auto&&autonHud(s,player)||(r.balance>.62?'Wheels lifting · Ease off to settle':hint);
}
let lastBoard='',then=performance.now(),lastSync=0,lastSend=0;
function frameLoop(now){
 pollPad();
 const elapsed=clamp((now-then)/1000,0,.25);
 const elapsedMs=Math.max(0,Math.round(now)-Math.round(then));then=now;
 if(planner)stepAutonPreview(elapsed);
 else if(skillsReview)stepReview(elapsed);
 else if(playing){
  if(!guest){
   inputs[player]=controls();
   if(s.autonDrill&&s.drillStart==null&&!s.paused){
    const u=inputs[player],r=s.bots[0];
    if(u.x||u.z||u.reverse||u.intake||u.jaw||u.lift||u.toggle||u.feed||u.release||r.delay||r.rollerMotor||r.toggleMotor||r.liftTarget||r.clawTarget!==.12)
     s.drillStart=s.elapsed;
   }
   for(let i=1;i<=3;i++)if(now-lastInput[i]>450)inputs[i]={};
   if(!s.paused&&s.phase!=='done'){
    // Only the host advances the countdown. Keep it out of the physics clock.
    if(s.countdownMs>0){
     s.countdownMs=Math.max(0,s.countdownMs-elapsedMs);
     if(!s.countdownMs){
      if(s.mode==='skills')beginSkillsRun(s);
      if(link)lastSync=-Infinity;
     }
    }else{
     clock+=elapsed;
     // A rounded frame boundary can miss one recorded transfer tick.
     while(clock+1e-10>=dt){
      const auto=s.phase==='auto';
      tick(s,inputs);
      if(auto&&s.phase==='drive'){
       // Stop on the final auton tick, even if this frame spans the buzzer.
       s.countdownMs=autonBreakMs;
       clock=0;inputs={};lastInput={};lastSync=-Infinity;
       break;
      }
      clock=Math.max(0,clock-dt);
     }
    }
    dirty=true;
   }
   if(link&&now-lastSync>=(s.phase==='done'?400:50)){publish();lastSync=now}
  }else if(!s.countdownMs&&now-lastSend>=32){link.send(0,{kind:'drive',match,...controls()});lastSend=now}
  if(dirty)hud();
  if(s.phase==='done'&&activePanel!=='end'&&activePanel!=='runs')endScreen();
 }
 sound.update(s,s.bots[player],playing&&!s.countdownMs&&!s.paused&&s.phase!=='done'&&!modal.open);
 // Use render time so a guest's view eases between network updates too.
 if(seat&&!drag){
  if(skillsReview&&!skillsReview.running)trackRobot(1);
  else if(skillsReview||!s.paused&&s.phase!=='done')trackRobot(1-Math.exp(-elapsed/.32));
 }
 if(dirty)drawScene();
 requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);
