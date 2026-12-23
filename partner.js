'use strict';
// Red 2 is the local Classic bot. These choices never set online seats.
const partnerStrategies={
 standard:'Standard',
 loader:'Stack from matchloader',
 guard:'Defend toggle',
 press:'Defend opponents, then toggle at 0:45'
};
const partnerKey='override-partner-v1';
const partnerChoice={strategy:'standard',auton:'',toggle:'auto'};
try{
 const saved=JSON.parse(localStorage.getItem(partnerKey));
 if(saved){
  if(typeof saved.strategy==='string'&&Object.hasOwn(partnerStrategies,saved.strategy))partnerChoice.strategy=saved.strategy;
  if(typeof saved.auton==='string')partnerChoice.auton=saved.auton;
  if(['auto','west','south'].includes(saved.toggle))partnerChoice.toggle=saved.toggle;
 }
}catch{}
function partnerOptions(){
 const book=autonBook('classic');
 const preload=autonById(book,'preload');
 return [
  {id:'',name:'Simulator auto'},
  {id:'hold',name:'Hold position',steps:[]},
  {id:'toggle',name:'Toggle only',spot:preload.spot,steps:[{type:'toggle'}]},
  {id:'score',name:'Score preload only',spot:preload.spot,steps:[preload.steps[1]]},
  ...book.presets.filter(p=>p.id!=='lineMirror'),
  ...book.routes.filter(p=>p.steps.length)
 ];
}
// Return the opposite home wall (0 west or 1 south). The lanes are
// reflections across x = -z. Red 2's heading slider starts at -90°.
function partnerSide(steps,spot){
 const first=steps?.find(p=>p.type==='goal'&&p.x<0&&p.z>0);
 if(first)return -first.x>first.z?1:0;
 return spot?.free&&spot.z>Math.abs(spot.x)?0:1;
}
function partnerPlan(steps,spot){
 if(!partnerChoice.auton)return null;
 const source=partnerOptions().find(p=>p.id===partnerChoice.auton);
 if(!source?.steps)return null;
 const wallId=partnerSide(steps,spot);
 if(!source.spot)return {...source,wallId};
 const pose=spotPose({id:0,model:'classic',rad:ROBOT.radius},source.spot);
 const mirror=partnerSide(source.steps,source.spot)===wallId;
 const transform=p=>({x:-p.z,z:-p.x});
 const start=mirror?transform(pose):{x:pose.x,z:pose.z};
 const turn=rotationDegrees(mirror?-source.spot.turn:source.spot.turn+90);
 const route={id:source.id,name:source.name,wallId,
  spot:{...defaultSpot(2),free:true,...start,turn},
  steps:source.steps.map(p=>{
   if(mirror&&autonPoint(p))return {...p,...transform(p)};
   if(mirror&&p.type==='turn')return {...p,angle:rotationDegrees(-90-p.angle)};
   return {...p};
  })};
 route.shared=route.steps.some(p=>p.type==='pickup'&&steps?.some(t=>t.type==='pickup'&&dist(p,t)<1));
 return route;
}
function localPartner(){return mode==='2v2'&&!link}
function partnerForMatch(){
 if(!localPartner()||!cfg.auto)return null;
 const hero=autonForMatch();
 return partnerPlan(hero?.steps,hero?.spot);
}
function syncPartnerStart(layout){
 if(!localPartner())return;
 const plan=partnerForMatch();
 const next=plan?.spot?JSON.stringify(plan.spot):'';
 if(next!==layout.partnerStart){
  if(next||layout.partnerStart)layout.spots[2]={...(plan?.spot||layout.partnerOrigin)};
  layout.partnerStart=next;
 }
 layout.partnerPlan=plan;
}
function partnerToggle(side){
 if(!['guard','press'].includes(partnerChoice.strategy)||partnerChoice.toggle==='auto')return side;
 return partnerChoice.toggle==='south'?1:0;
}
function configurePartner(field){
 const r=field.bots[2];
 if(!localPartner()||!r?.ai)return;
 const plan=partnerForMatch(),hero=autonForMatch();
 r.partnerStrategy=partnerChoice.strategy;
 r.partnerWall=partnerToggle(plan?.wallId??partnerSide(hero?.steps,hero?.spot));
 if(plan){
  attachAuton(field,2,plan.steps);
  r.partnerAuton=plan.name;
 }
}
function partnerPressing(field,r){
 return r.partnerStrategy==='press'&&field.time>45+1e-7;
}
function partnerTagText(field,r){
 if(!r?.partnerStrategy||field.autonResult&&field.countdownMs>0)return '';
 if(field.phase==='auto'){
  if(!r.partnerAuton)return '';
  const status=autonProgress(field,2);
  return status?.skipped.length?'R2 · Missed '+status.skipped.length:status?.done?'R2 · Ready':'R2 · Auton';
 }
 if(r.partnerStrategy==='loader')return r.stacking?'R2 · Stacking':'R2 · Standard';
 if(r.partnerStrategy==='standard')return '';
 return partnerPressing(field,r)?'R2 · Defense':'R2 · Guard '+(r.partnerWall?'south':'west');
}
// In toggle order (dirs), which differs from the placement rail order.
const guardWalls=['West','South'];
// Same overhead coordinates as the placement editor. Point at the physical
// bar, even if a robot's starting wall differs from its guard assignment.
function guardMarker(q){
 const [x,z]=dirs[q];
 return `<g transform="translate(${x*wall} ${z*wall}) rotate(${q===0?0:-90})" pointer-events="none">
  <rect x="-4" y="-16" width="8" height="32" rx="3" fill="#ffbd54" stroke="#fff0bc" stroke-width="1.4"/>
  <path d="M15 -6 8 0 15 6" fill="none" stroke="#172334" stroke-width="6" stroke-linejoin="round"/>
  <path d="M15 -6 8 0 15 6" fill="none" stroke="#ffce76" stroke-width="3.3" stroke-linejoin="round"/>
 </g>`;
}
function partnerGuardMap(field){
 // Omit loose pieces so the alliance goals and center line remain legible.
 return `<div class="guardMap" role="group" aria-label="Choose Red 2's toggle on the field">
  <span class="guardNorth">North</span>
  <button type="button" id="guardWest" aria-label="Guard west toggle, left wall">West</button>
  <svg viewBox="-78 -78 156 156" role="img" id="guardField">
   ${startMap({goals:field.goals,loads:field.loads,parts:[]})}
   <path d="M-70 -70V70H70Z" fill="#ed495d" opacity=".14"/>
   <path d="M-70 -70H70V70Z" fill="#479aff" opacity=".14"/>
   <g text-anchor="middle" font-family="Ethnocentric, sans-serif" font-size="10" font-weight="800" stroke="#283548" stroke-width="2.4" paint-order="stroke">
    <text x="-31" y="35" fill="#ff9da7">RED</text>
    <text x="31" y="-28" fill="#96caff">BLUE</text>
   </g>
   <g id="guardHighlight"></g>
  </svg>
  <span class="guardEast">East</span>
  <button type="button" id="guardSouth" aria-label="Guard south toggle, bottom wall">South</button>
 </div>`;
}
function partnerControls(compact=false){
 if(!localPartner())return '';
 const choices=partnerOptions();
 if(!choices.some(p=>p.id===partnerChoice.auton))partnerChoice.auton='';
 const options=choices.map(p=>'<option value="'+p.id+'">'+(p.id.startsWith('route')?'Saved · ':'')+safe(p.name||'Untitled route')+'</option>').join('');
 const strategies=Object.entries(partnerStrategies).map(([id,title])=>'<option value="'+id+'">'+title+'</option>').join('');
 const body=`<div class="partnerSettings">
  <label for="partnerAuton">Red 2 auton</label>
  <select id="partnerAuton" ${cfg.auto?'':'disabled'}>${cfg.auto?options:'<option value="">Autonomous off</option>'}</select>
  <label for="partnerStrategy">Driver strategy</label>
  <select id="partnerStrategy">${strategies}</select>
  <div id="partnerGuard" hidden>
   <div class="guardRow">
    <label for="partnerToggle">Guard toggle</label>
    <select id="partnerToggle"><option id="partnerAutoToggle" value="auto">Partner's wall</option><option value="west">West</option><option value="south">South</option></select>
   </div>
   ${partnerGuardMap(staging?.field??s)}
  </div>
  <p id="partnerNote" aria-live="polite"></p>
 </div>`;
 return compact?`<details id="partnerCompact"><summary>Red 2 partner <span id="partnerSummary"></span></summary>${body}</details>`:
  `<section id="partnerPanel"><div class="row"><h3><i data-icon="teams"></i>Red 2 partner</h3><span>Roller Claw Cascade</span></div>${body}</section>`;
}
function refreshPartnerNote(){
 if(!localPartner())return;
 const {strategy}=partnerChoice,plan=partnerForMatch(),hero=autonForMatch();
 const side=plan?.wallId??partnerSide(hero?.steps,hero?.spot),q=partnerToggle(side);
 const defending=strategy==='guard'||strategy==='press',wall=guardWalls[q].toLowerCase();
 const notes={
  standard:'Scores nearby pieces and contests toggles.',
  loader:'Stacks loads from the shared red supply, then resumes standard play when it runs out.',
  guard:'Claims the '+wall+' toggle and guards it through the buzzer.',
  press:'Blocks opposing scorers, then heads to the '+wall+' toggle with 45 seconds left.'
 };
 $('partnerGuard').hidden=!defending;
 $('partnerAutoToggle').textContent="Partner's wall · "+guardWalls[side];
 const marker=defending?guardMarker(q):'';
 $('guardHighlight').innerHTML=marker;
 $('guardField').setAttribute('aria-label','Overhead field. Red 2 guards the '+wall+' toggle.');
 $('guardWest').setAttribute('aria-pressed',String(q===0));
 $('guardSouth').setAttribute('aria-pressed',String(q===1));
 const note=$('partnerNote');
 note.className=plan?.shared?'R':'';
 note.textContent=plan?.shared?'Both robots target the same pickup. Change one auton to avoid a clash.':
  (plan?.spot?'Starts on the '+(side?'south':'west')+' wall. ':'')+notes[strategy];
 if(staging){
  $('partnerSummary').textContent=(plan?.name?plan.name+' · ':'')+partnerStrategies[strategy]+(defending?' · '+guardWalls[q]:'');
  $('startGuard').innerHTML=marker;
  $('startGuardLabel').textContent=defending?'R2 guards '+guardWalls[q]:'12 × 12 ft';
 }
}
function connectPartner(){
 if(!localPartner())return;
 for(const key of ['auton','strategy','toggle']){
  const input=$('partner'+key[0].toUpperCase()+key.slice(1));
  if(key==='auton'&&!cfg.auto)continue;
  input.value=partnerChoice[key];
  input.onchange=()=>{
   partnerChoice[key]=input.value;
   try{localStorage.setItem(partnerKey,JSON.stringify(partnerChoice))}catch{}
   if(staging)refreshPositions();
   refreshPartnerNote();
  };
 }
 for(const name of guardWalls){
  $('guard'+name).onclick=()=>{
   const input=$('partnerToggle');
   input.value=name.toLowerCase();
   input.onchange();
  };
 }
 refreshPartnerNote();
}
