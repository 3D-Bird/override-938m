'use strict';
// The map is in field inches. Run a separate field during a test so the
// match countdown, load order and starting positions are untouched.
let planner=null;
function openAuton(){
 if(link||!['','placement','choose'].includes(activePanel))return;
 const origin=activePanel,game=origin?mode:'1v1',book=autonBook();
 const models=origin?practiceModels():matchModels(),field=newState(game,false,models);
 const teams=field.bots.map(r=>origin?opponent(r.id):'');
 let saved=staging?.spots||matchStarts;
 if(origin&&!saved)try{saved=JSON.parse(localStorage.getItem(startKey()))}catch{}
 const spots=field.bots.map((r,i)=>readSpot(saved?.[i],i,true));
 const route=autonById(book,origin?book.selected||book.last:book.last||book.selected);
 planner={origin,game,book,field,models,teams,spots,rate:1};
 show('auton','Auton planner',`
  <div id="apTop">
   <div class="apIdentity"><b class="R">R1</b> ${safe(robotName())}<span>${game} · 15 s</span></div>
   <div class="apLibrary">
    <select id="apRoutes" aria-label="Load preset or saved route"></select>
    <button data-act="ap-new">+ New</button><button data-act="ap-copy" id="apCopy">Copy</button>
    <button data-act="ap-delete" id="apDelete">Delete</button>
   </div>
  </div>
  <div id="apGrid">
   <section class="apLeft">
    <div id="apTools">${[['drive','Drive'],['pickup','Pick up'],['goal','Score on goal']].map(([type,label])=>
     `<button data-act="ap-tool-${type}" id="apTool-${type}"><i></i>${label}</button>`).join('')}</div>
    <div class="apField">
     <svg id="apMap" viewBox="-77 -77 154 154" aria-label="Top view of the field. Click to place a step. Drag numbered points to adjust them.">
      <g id="apBase"></g><path d="M-71 -71H71V71Z" fill="#081421" opacity=".47" pointer-events="none"/>
      <g id="apOverlay"></g>
     </svg>
     <div id="apHint"></div>
    </div>
    <div id="apStart"></div>
   </section>
   <section class="apRight">
    <div class="apName"><input maxlength="40" aria-label="Route name" id="apName" autocomplete="off"><span id="apSaved"></span></div>
    <div class="apAdd">
     ${['intake','lift','turn','wait'].map(type=>`<button data-act="ap-add-${type}"><span>+</span> ${autonLabels[type]}</button>`).join('')}
     <select id="apMore" aria-label="Add another action"><option value="">+ More</option>
     ${['score','jaw','flip','cup','toggle','feed'].filter(t=>t==='feed'?isNov(field.bots[0]):t!=='jaw'||!hasFixedRollers(field.bots[0])).map(t=>`<option value="${t}">${t==='flip'&&!isNov(field.bots[0])?'Rotate pin':autonLabels[t]}</option>`).join('')}</select>
    </div>
    <div class="apListHead"><strong id="apCount"></strong><span id="apListNote">Select a step to edit</span></div>
    <div id="apList" aria-label="Route sequence"></div>
    <div id="apEdit"></div>
   </section>
  </div>
  <div class="apBottom">
   <button data-act="ap-run" id="apRun">Test run</button>
   <button data-act="ap-speed" id="apSpeed" title="Test speed">1×</button>
   <div id="apReadout" role="status"></div>
   <button data-act="ap-use" class="primary" id="apUse"></button>
  </div>`,'close');
 $('apRoutes').onchange=()=>loadAutonRoute(autonById(book,$('apRoutes').value));
 $('apMore').onchange=()=>{const type=$('apMore').value;if(type)addAutonAction(type);$('apMore').value=''};
 $('apName').oninput=()=>{
  const name=$('apName').value;
  editAuton(route=>{route.name=name},false);
 };
 $('apName').onblur=()=>{
  if(!planner)return;
  if(!planner.route.name.trim()){
   planner.route.name='Untitled route';updateAutonBook();
  }
  $('apName').value=planner.route.name;
 };
 setupAutonMap();
 loadAutonRoute(route,origin==='placement');
}
function loadAutonRoute(source,fromSetup=false){
 const p=planner;
 p.route=source?autonClone(source):{name:'My route '+(p.book.routes.length+1),id:'',steps:[],spot:{...p.spots[0]}};
 // A manual start in match setup is valid for this preview only. Leave
 // the saved start alone unless the driver deliberately edits the route.
 p.customStart=!!(fromSetup&&source&&source.id===p.book.selected&&
  !sameAutonStart(p.field.bots[0],p.spots[0],source.spot));
 if(p.customStart)p.route.spot={...p.spots[0]};
 p.book.last=p.route.id;
 p.selected=p.route.steps.length?0:-1;
 p.tool='drive';p.pendingDelete=false;p.test=null;p.message='';
 $('apName').value=p.route.name;
 updateAutonBook(false);
 drawAutonEditor();
}
function updateAutonBook(changed=true){
 const {book,route}=planner;
 if(changed&&route.id&&book.routes.some(r=>r.id===route.id)){
  const i=book.routes.findIndex(r=>r.id===route.id);
  book.routes[i]=autonClone(route);
  if(!route.steps.length&&book.selected===route.id)book.selected='';
  if(staging&&book.selected===route.id)staging.spots[0]={...route.spot};
 }
 saveAutons(book);
 $('apRoutes').innerHTML=autonOptions(book,true);
 $('apRoutes').value=route.id;
 const preset=book.presets.some(r=>r.id===route.id);
 $('apDelete').disabled=!route.id||preset;
 $('apDelete').textContent='Delete';
 $('apSaved').textContent=!book.saved?'Tab only':preset?'Preset':route.id?'Saved':'Draft';
}
function editAuton(change,redraw=true,copy=false){
 const p=planner,{book,route}=p;
 p.test=null;p.pendingDelete=false;p.message='';
 if(copy||p.customStart||!book.routes.some(r=>r.id===route.id)){
  p.customStart=false;
  let i=1;
  while(autonById(book,'route'+i))i++;
  if(route.id)route.name=(route.name.slice(0,33)+' copy').trim();
  book.last=route.id='route'+i;
  book.routes.push(route);
 }
 change(route);
 $('apName').value=route.name;
 updateAutonBook();
 if(redraw)drawAutonEditor();
 else drawAutonStatus();
}
function closeAuton(apply=false){
 const {origin,book,route}=planner;
 if(apply){
  if(!route.steps.length||startConflict(planner.field))return;
  if(!cfg.auto){
   cfg.auto=true;
   try{localStorage.setItem('v5override',JSON.stringify(cfg))}catch{}
  }
  book.selected=route.id;saveAutons(book);
  if(staging){
   staging.spots[0]={...route.spot};
   staging.field.phase='auto';staging.field.time=15;
  }
 }
 planner=null;
 if(origin==='placement')return showPositions();
 if(origin==='choose')return choose(mode);
 dismiss();
}
function addAutonAction(type){
 const defaults={turn:{angle:0},lift:{height:4,parallel:false},wait:{seconds:.5},jaw:{open:true},intake:{power:1},feed:{power:1}};
 const step={type,...defaults[type]};
 if(validAutonStep(step,planner.book.model))appendAutonStep(step);
}
function appendAutonStep(step){
 editAuton(route=>{
  route.steps.push(step);planner.selected=route.steps.length-1;
 });
}
function autonEditorAction(action){
 if(!planner)return;
 const p=planner,{route,book}=p;
 const [,verb,arg]=action.split('-'),i=p.selected;
 if(verb==='delete'){
  if(!book.routes.some(r=>r.id===route.id))return;
  if(!p.pendingDelete){p.pendingDelete=true;$('apDelete').textContent='Confirm?';return}
  book.routes=book.routes.filter(r=>r.id!==route.id);
  if(book.selected===route.id)book.selected='';
  return loadAutonRoute();
 }
 p.pendingDelete=false;$('apDelete').textContent='Delete';
 if(verb==='new')return loadAutonRoute();
 if(verb==='copy')return editAuton(()=>{},true,true);
 if(verb==='use')return closeAuton(true);
 if(verb==='speed'){
  p.rate=p.rate===1?3:1;$('apSpeed').textContent=p.rate+'×';return;
 }
 if(verb==='run'){
  if(p.test){p.test=null;return drawAutonEditor()}
  if(!route.steps.length||startConflict(p.field))return;
  p.test=createAutonPreview({mode:p.game,models:p.models,teams:p.teams,spots:p.previewSpots,steps:route.steps,partner:p.partner});
  p.listKey='';return drawAutonEditor();
 }
 if(verb==='tool'){
  p.tool=arg;p.test=null;p.message='';return drawAutonEditor();
 }
 if(verb==='add')return addAutonAction(arg);
 if(verb==='select'){
  p.selected=+arg;p.test=null;p.message='';return drawAutonEditor();
 }
 if(!route.steps[i])return;
 if(verb==='remove')return editAuton(({steps})=>{
  steps.splice(i,1);p.selected=Math.min(i,steps.length-1);
 });
 if(verb==='up'||verb==='down'){
  const next=i+(verb==='up'?-1:1);
  if(route.steps[next])editAuton(({steps})=>{steps.splice(next,0,...steps.splice(i,1));p.selected=next});
 }
}

const apColors={drive:'#ffad70',goal:'#ffda5e',pickup:'#65ebc7'};
function autonSelectable(field,type,t){
 const r=field.bots[0];
 if(!legalSide(field,r,t))return false;
 if(type==='goal')return t.c!==opposite(r.c);
 return t.angle===null||hasThroughIntake(r)||hasFloorFeed(r)||isNov(r)&&isPin(t.stack[0]);
}
function autonMapTarget(type,point){
 const {field}=planner,r=field.bots[0];
 if(type==='drive'){
  const x=autonRound(point.x),z=autonRound(point.z);
  if(Math.max(Math.abs(x),Math.abs(z))>wall-r.rad||x-z+r.rad*Math.SQRT2>0)return null;
  return {x,z};
 }
 const objects=type==='goal'?field.goals:field.parts;
 const hit=nearest(objects,point,t=>autonSelectable(field,type,t),type==='goal'?9:5);
 return hit?{x:hit.x,z:hit.z}:null;
}
function setupAutonMap(){
 const map=$('apMap');
 let held=null;
 function point(e){
  const box=map.getBoundingClientRect();
  return {x:154*((e.clientX-box.left)/box.width-.5),z:154*((e.clientY-box.top)/box.height-.5)};
 }
 map.onpointerdown=e=>{
  if(!planner||planner.test||held||e.button>0)return;
  const {route,tool}=planner,at=point(e);
  const id=e.target?.closest?.('[data-ap]')?.getAttribute('data-ap');
  if(id!=null&&route.steps[id]&&(route.steps[id].type===tool||tool==='drive')){
   planner.selected=+id;
  }else{
   const t=autonMapTarget(tool,at);
   if(!t){
    planner.message=tool==='drive'?'Keep the robot inside the unshaded half.':
     tool==='goal'?'Choose a red or neutral goal on your side.':'Choose a loose piece on your side.';
    drawAutonStatus();return;
   }
   appendAutonStep({type:tool,...t,...(tool==='drive'?{speed:85,reverse:false}:{})});
  }
  held={id:e.pointerId,at,repeat:tool==='goal'&&id!=null&&route.steps[id].type==='goal'};map.setPointerCapture(e.pointerId);
  planner.message='';drawAutonEditor();
 };
 map.onpointermove=e=>{
  if(!held||held.id!==e.pointerId||!planner)return;
  const pt=point(e);
  if(dist(pt,held.at)<.4){
   if(held.target){held.target=null;drawAutonMap()}
   return;
  }
  held.repeat=false;
  const {route,selected}=planner,step=route.steps[selected];
  if(!step)return;
  const target=autonMapTarget(step.type,pt);
  if(!target||!dist(step,target)){
   if(held.target){held.target=null;drawAutonMap()}
   return;
  }
  held.target=target;
  drawAutonMap(target);
 };
 const release=e=>{
  if(!held||!planner)return;
  const {target,repeat}=held;held=null;
  if(target)editAuton(route=>Object.assign(route.steps[planner.selected],target));
  else if(repeat){
   const {type,x,z}=planner.route.steps[planner.selected];
   appendAutonStep({type,x,z});
  }
 };
 map.onpointerup=map.onlostpointercapture=release;
 map.onpointercancel=()=>{held=null;drawAutonMap()};
}
function drawAutonMap(dragPoint){
 const {route,test,field,selected,tool}=planner;
 const current=test?.field||field;
 const showIndex=test?test.progress.index:selected;
 const pts=[field.bots[0]];
 let markers='',highlight='',line='',targets='';
 route.steps.forEach((step,i)=>{
  if(!autonPoint(step))return;
  const {x,z}=i===selected&&dragPoint?dragPoint:step,active=showIndex===i;
  const from=pts.at(-1),color=apColors[step.type];
  line+=`<path d="M${from.x} ${from.z}L${x} ${z}" fill="none" stroke="#071522" stroke-width="1.8"/><path d="M${from.x} ${from.z}L${x} ${z}" fill="none" stroke="${color}" stroke-width=".94" ${step.reverse?'stroke-dasharray="2.3 1.2"':''}/>`;
  pts.push({x,z});
  const marker=`<g data-ap="${i}" transform="translate(${x} ${z})" class="apMarker">
   ${active?'<circle r="5.1" stroke="white" stroke-width=".65" fill="none"/>':''}
   <circle r="3.9" stroke="${color}" stroke-width=".8" fill="${active?color:'#102134'}"/>
   <text text-anchor="middle" font-size="4.3" font-weight="800" fill="${active?'#102134':'white'}" y="1.55">${i+1}</text>
  </g>`;
  // A tower can be visited several times. The selected stop must stay
  // visible and draggable even if a later score targets the same socket.
  if(active)highlight=marker;else markers+=marker;
 });
 if(!test&&tool!=='drive'){
  const list=tool==='goal'?field.goals:field.parts;
  for(const t of list)if(autonSelectable(field,tool,t)){
   targets+=`<circle cx="${t.x}" cy="${t.z}" r="${tool==='goal'?5.7:2.8}" stroke="${apColors[tool]}" stroke-width=".65" fill="none"/>`;
  }
 }
 const path=(points,color)=>points?`<polyline points="${points}" fill="none" stroke="${color}" stroke-width="1.2" stroke-linejoin="round"/>`:'';
 const trace=path(test?.partnerTrace,'#ff8499')+path(test?.trace,'#62ffda');
 $('apBase').innerHTML=startMap(current);
 const robots=autonRobotArt(current);
 $('apOverlay').innerHTML=targets+(test?
  '<g opacity=".42">'+line+markers+'</g>'+trace+highlight+robots:
  line+robots+markers+highlight);
 $('apMap').setAttribute('aria-disabled',String(!!test));
}
function drawAutonStart(){
 const {route:{spot},field}=planner;
 const alongMin=spot.side?outerStart:-centerReach,alongMax=spot.side?maxWallOffset(0):centerReach;
 $('apStart').innerHTML=`<label>Start<select id="apWall" aria-label="Starting position">
  <option value="-1">Upper</option><option value="0">Center</option><option value="1">Lower</option>
  <option value="free">Free</option></select></label>
  ${spot.free?['x','z'].map(k=>`<label>${k.toUpperCase()}<input id="apSpot-${k}" type="number" step=".25" min="-63" max="63" value="${autonRound(field.bots[0][k])}"></label>`).join(''):
  `<label>Offset (in)<input id="apSpot-offset" type="number" step=".25" min="${alongMin}" max="${alongMax}" value="${spot.offset}"></label>`}
  <label>Heading (°)<input id="apSpot-turn" type="number" step="1" min="-180" max="180" value="${spot.turn}"></label>`;
 const wallChoice=$('apWall');
 wallChoice.value=spot.free?'free':String(spot.side);
 wallChoice.onchange=()=>editAuton(({spot})=>{
  spot.free=wallChoice.value==='free';
  if(spot.free){spot.x=field.bots[0].x;spot.z=field.bots[0].z}
  else{spot.side=+wallChoice.value;spot.offset=spot.side?36:0}
 });
 for(const key of spot.free?['x','z','turn']:['offset','turn']){
  const input=$('apSpot-'+key);
  input.onchange=()=>editAuton(({spot})=>{
   spot[key]=clamp(key==='turn'?Math.round(+input.value):autonRound(+input.value),+input.min,+input.max);
  });
 }
}
function drawAutonList(){
 const {route:{steps},test,selected}=planner,progress=test?.progress;
 const index=progress?progress.index:selected;
 const list=$('apList'),scroll=list.scrollTop;
 $('apCount').textContent=steps.length+' step'+(steps.length===1?'':'s');
 $('apListNote').textContent=test?progress.skipped.length+' missed':'Select a step to edit';
 list.innerHTML=steps.map((step,i)=>{
  const missed=progress?.skipped.includes(i),done=progress&&i<index,here=i===index;
  const c=missed?'#ff7789':done?'#62e8c4':apColors[step.type]||'#9fc8ff';
  const mark=missed?'Missed':done?'Done':test?.ended?'Time up':autonStepInfo(step);
  return `<button data-act="ap-select-${i}" id="apRow-${i}" aria-pressed="${here}" style="--apInk:${c}">
   <b>${i+1}</b><strong>${autonLabels[step.type]}</strong><span>${mark}</span></button>`;
 }).join('')||`<div class="apEmpty"><i data-icon="route"></i><strong>Plot your first move</strong><p>Click the field to add a drive point, or choose an action above.</p></div>`;
 if(!steps.length)icons();
 list.scrollTop=scroll;
 if(steps[index]){
  const row=$('apRow-'+index);
  if(row.offsetTop<list.scrollTop)list.scrollTop=row.offsetTop;
  else if(row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=row.offsetTop+row.offsetHeight-list.clientHeight;
 }
}
function drawAutonInspector(){
 const {route:{steps},selected:i,field,test}=planner,step=steps[i],panel=$('apEdit');
 if(test){panel.innerHTML='<div id="apTelemetry"></div><div id="apAwp" role="status"></div>';return}
 if(!step){panel.innerHTML='';return}
 const controls=[],r=field.bots[0];
 function number(k,label,min,max,inc){
  controls.push(`<label>${label}<input id="apArg-${k}" type="number" min="${min}" max="${max}" step="${inc}" value="${autonRound(step[k])}"></label>`);
 }
 function toggle(k,label){
  controls.push(`<label class="apCheck"><input id="apArg-${k}" type="checkbox" ${step[k]?'checked':''}>${label}</label>`);
 }
 let tip='';
 switch(step.type){
  case 'drive':
   number('x','X (in)',-63,63,.25);number('z','Z (in)',-63,63,.25);
   number('speed','Speed %',1,100,5);toggle('reverse','Reverse');
   break;
  case 'wait':number('seconds','Duration (s)',0,15,.05);tip='Keep current mechanism settings.';break;
  case 'turn':number('angle','Heading (°)',-180,180,1);tip='0° faces right. 90° faces down.';break;
  case 'lift':
   number('height','Height (in)',0,robotSpec(r).liftMax,.25);toggle('parallel','Continue while lifting');
   break;
  case 'feed':case 'intake':
   controls.push(`<label>Direction<select id="apArg-power">${(step.type==='feed'?[1,0]:[1,0,-1]).map(v=>
    `<option value="${v}" ${step.power===v?'selected':''}>${['Out','Off','In'][v+1]}</option>`).join('')}</select></label>`);
   tip='Stays on until changed or the buzzer.';break;
  case 'jaw':toggle('open','Open claw');tip='Uncheck to close.';break;
  case 'pickup':tip='Lower the lift and approach the selected piece for pickup.';break;
  case 'goal':
   if(isNov(r))toggle('flip','Flip onto goal');
   tip=step.flip?'Flip the staged pin through the open jaws.':'Align, lift, release and back away.';
   break;
  case 'toggle':
   toggle('clear','Pull away');
   tip='Approach the middle of the wall. Pull away to clear the toggle and perimeter for AWP.';break;
  case 'score':tip='Release here and lower the lift. Use Score on goal for automatic alignment.';break;
  case 'flip':tip=isNov(r)?'Flip the staged pin into the claw.':'Turn the held pin over.';break;
  case 'cup':tip='Turn the held cup over.';break;
 }
 panel.innerHTML=`<div class="apEditHead"><strong>${i+1} · ${autonLabels[step.type]}</strong>
  <button data-act="ap-up" aria-label="Move step up" ${i===0?'disabled':''}>↑</button>
  <button data-act="ap-down" aria-label="Move step down" ${i===steps.length-1?'disabled':''}>↓</button>
  <button data-act="ap-remove">Remove</button></div>
  <div class="apArgs">${controls.join('')}${tip?'<p>'+tip+'</p>':''}</div>`;
 for(const input of panel.querySelectorAll?.('input,select')||[]){
  input.onchange=()=>{
   const key=input.id.slice(6);
   const value=input.type==='checkbox'?input.checked:input.tagName==='SELECT'?+input.value:clamp(autonRound(+input.value),+input.min,+input.max);
   if(step.type==='drive'&&!autonMapTarget('drive',{...step,[key]:value})){
    input.value=step[key];planner.message='Keep the robot inside the unshaded half.';return drawAutonStatus();
   }
   if(input.type==='number'){
    // Keep the number field and its neighbours mounted when focusing
    // another field or tapping a spinner several times in succession.
    input.value=value;
    editAuton(()=>{step[key]=value},false);
    drawAutonMap();drawAutonList();
   }else editAuton(()=>{step[key]=value});
  };
 }
}

function drawAutonStatus(){
 const {route,field,test,message,book}=planner;
 const conflict=startConflict(field);
 $('apUse').disabled=$('apRun').disabled=!route.steps.length||!!conflict;
 $('apUse').textContent=cfg.auto?'Use in matches':'Enable & use';
 $('apRun').textContent=test?test.ended?'Edit route':'Stop test':'Test run';
 $('apStart').hidden=!!test;
 $('apName').readOnly=!!test;
 $('apReadout').textContent=conflict||message||(!book.saved?'Storage unavailable. Routes last for this tab.':planner.customStart?
  'Using setup start. Edits create a copy.':book.selected&&route.id===book.selected?
  'Selected for matches':book.presets.some(r=>r.id===route.id)?'Edits create a copy.':'Routes save on this device.');
 $('apReadout').className=conflict||message?'R':'';
 if(!test)return;
 const {progress,ended,time,totals,field:{bots:[r]}}=test;
 if(test.partnerProgress){
  const mate=test.partnerProgress;
  const task=mate.done?'Finished in '+mate.elapsed.toFixed(2)+' s':ended?'Time up':'Step '+(mate.index+1);
  $('apHint').textContent='Mint · Red 1   /   Pink · Red 2   /   '+planner.partner.name+' · '+task+
   (mate.skipped.length?' · '+mate.skipped.length+' missed':'');
 }
 const reached=progress.done,seconds=(reached?progress.elapsed:time).toFixed(2);
 const status=reached?'Finished':ended?'Time up':autonLabels[route.steps[progress.index].type];
 $('apReadout').textContent=status+' · '+seconds+' / 15 s';
 if(ended)$('apAwp').innerHTML=awpReport(test.field.autonResult);
 $('apTelemetry').innerHTML=`<div><span>Match clock</span><strong>${(15-time).toFixed(1)} s</strong></div>
  <div><span>Lift</span><strong>${r.lift.toFixed(1)} in</strong></div>
  <div><span>Gripper</span><strong>${r.cup&&r.pin?'Pair':r.pin?'Pin':r.cup?'Cup':r.feed?'Staged':'Empty'}</strong></div>
  <div><span>Score</span><strong><b class="R">${totals.R}</b> / <b class="B">${totals.B}</b></strong></div>`;
}
function drawAutonEditor(){
 const {test,tool,field,spots,route}=planner;
 const partner=planner.partner=planner.game==='2v2'?partnerPlan(route.steps,route.spot):null;
 const starts=planner.previewSpots=[route.spot,...spots.slice(1)];
 if(partner?.spot&&(!staging||JSON.stringify(partner.spot)!==staging.partnerStart))starts[2]=partner.spot;
 placeRobots(field,starts,route.steps,partner);
 for(const id of Object.keys(apColors))$('apTool-'+id).setAttribute('aria-pressed',String(tool===id));
 const hint=planner.book.presets.find(p=>p.id===route.id)?.hint;
 $('apHint').textContent=partner?.shared?'Both red robots target the same pickup. Change one route to avoid a clash.':
  test?'Mint shows the driven path. Select a step to return to editing.':
  tool==='drive'?hint||'Click to add a drive point. Drag a numbered point to move it.':
  tool==='pickup'?'Click a circled piece. The robot will lower its lift and approach it.':
  'Click a circled goal to approach, raise the lift and score.';
 drawAutonStart();drawAutonMap();drawAutonList();drawAutonInspector();drawAutonStatus();
}
function stepAutonPreview(seconds){
 const test=planner.test;
 if(!test||test.ended)return;
 test.advance(seconds*planner.rate);
 // Refresh the SVG at 24 Hz. Motion and mechanism controls stay at 120 Hz.
 if(!test.ended&&test.time-(test.lastDraw||0)<planner.rate/24)return;
 test.lastDraw=test.time;
 const key=test.progress.index+'-'+test.ended;
 if(planner.listKey!==key){drawAutonList();planner.listKey=key}
 drawAutonMap();drawAutonStatus();
}
