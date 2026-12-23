'use strict';
// The Skills key also accepts old saves containing just an array of rows.
const loadKey=team=>team==='skills'?'override-loads':'override-match-loads-'+team;
function freshPlan(team){
 return {rows:defaultLoads(team),spares:[],floating:false};
}
function readPlan(team){
 const fallback=freshPlan(team);
 try{
  const saved=JSON.parse(localStorage.getItem(loadKey(team)));
  const rows=Array.isArray(saved)?saved:saved?.rows,spares=saved?.spares??[];
  if(!Array.isArray(rows)||!Array.isArray(spares))return fallback;
  const pins=team==='skills'?['','RY','YR','BY','YB']:['',team+'Y','Y'+team,'YY'];
  const all=rows.concat(spares);
  const valid=all.every(({pin,cup})=>pins.includes(pin)&&['','c','o'].includes(cup)&&(pin||cup));
  const alliance=team==='skills'?'R':team;
  if(!valid||loadStock(all,alliance).join()!==loadStock(fallback.rows,alliance).join())return fallback;
  const clean=({pin,cup,side})=>({pin,cup,side:['left','right'].includes(side)?side:''});
  return {rows:rows.map(clean),spares:spares.map(clean),floating:saved.floating===true};
 }catch{return fallback}
}
const loadPlan={skills:readPlan('skills'),R:readPlan('R'),B:readPlan('B')};
let editingTeam='skills';
function loadArt(pin,cup,i){
 const colors={R:'#fc4753',Y:'#ffce2c',B:'#469fff',c:'#414651',o:'#9da2ac'};
 const pair=pin&&cup&&editingTeam==='skills';
 const half=(color,reverse,glass=false)=>`<g transform="scale(1 ${reverse?-1:1})" fill="${colors[color]}">
 <path d="${glass?'M-8 0 L-13 -25 H13 L8 0Z':'M-18 0 V-3 L-12 -10 L-8 -38 H8 L12 -10 L18 -3 V0Z'}"/>
 ${color==='c'?'<path d="M6 -20 L4 -5" stroke="#d4dae4" stroke-width="1.6"/>':''}</g>`;
 const piece=(act,title,y,scale,shapes)=>`<button data-act="plan-${act}-${i}" title="${title}" aria-label="Load ${i+1}, ${title}" class="piece" ${act==='pin'&&pin==='YY'?'disabled':''}><svg viewBox="-20 ${y} 40 ${scale}" aria-hidden="true">${shapes}</svg></button>`;
 return (pin?piece('pin',pin==='YY'?'Yellow / yellow pin':colorName[pin[0]]+' up, flip pin',-39,pair?49:78,half(pin[0],false)+half(pin[1],true)):'')+
 (cup?piece('cup',(cup==='c'?'Clear':'Gray')+' up, flip cup',-26,52,half(cup,false,true)+half(flip(cup),true,true)):'');
}
function nextLoad(queue,index=0){
 if(!queue.length)return 'No loads left';
 const {pin,cup,side}=queue[Math.max(0,index)];
 return (side?side.toUpperCase():'Either')+' · '+[pin&&colorName[pin[0]]+' ↑ '+colorName[pin[1]],cup&&(cup==='c'?'Clear ↑':'Gray ↑')].filter(Boolean).join(' + ')+' ('+queue.length+')';
}
function partner(rows,i){
 const a=rows[i];
 if(a.pin&&a.cup)return -1;
 // Prefer the adjacent half when rejoining a split stack.
 const fits=b=>b&&!!a.pin!==!!b.pin&&!!a.cup!==!!b.cup;
 return fits(rows[i+1])?i+1:fits(rows[i-1])?i-1:rows.findIndex(fits);
}
function renderLoads(){
 const {rows,spares,floating}=loadPlan[editingTeam];
 const match=editingTeam!=='skills';
 if(match){
  $('loadTeams').innerHTML=['R','B'].map(team=>`<button class="${team}" data-act="plan-team-${team}" aria-pressed="${team===editingTeam}">${colorName[team]}</button>`).join('');
  const yellow=rows.findIndex(v=>v.pin==='YY'),select=$('yellowSpot');
  select.disabled=yellow<0;
  select.innerHTML=yellow<0?'<option>Removed</option>':rows.map((_,i)=>`<option value="${i}" ${yellow===i?'selected':''}>Load ${i+1}</option>`).join('');
 }
 $('loadCount').textContent=rows.length+(rows.length===1?' load':' loads');
 $('loadModes').innerHTML=[1,0].map(i=>`<button data-act="plan-mode-${i}" aria-pressed="${floating===!i}">${i?'In order':'Floating'}</button>`).join('');
 $('loadRule').textContent=floating?'Each loader takes its first available row.':'Both loaders follow one order, top to bottom.';
 $('addLoad').disabled=!spares.length;
 $('addLoad').textContent='+ Add load'+(spares.length?' ('+spares.length+')':'');
 $('loadList').innerHTML=rows.map(({pin,cup,side},i)=>{
  const button=(act,label,title,selected,disabled=false)=>
   `<button data-act="plan-${act}-${i}" title="${title}" aria-label="Load ${i+1}, ${title}" ${selected===undefined?'':'aria-pressed="'+selected+'"'} ${disabled?'disabled':''}>${label}</button>`;
  const other=partner(rows,i),pair=!!(pin&&cup);
  return `<div class="loadRow${pin==='YY'?' yellowLoad':''}"><b>${i+1}</b>
   <div class="sides">${['left','','right'].map((key,j)=>button(key||'either',['Left','Either','Right'][j],['Left loader','Either loader','Right loader'][j],(side||'')===key)).join('')}</div>
   <div class="types">${button('join','Stack',other<0?'Stack':'Combine with load '+(other+1),pair,!pair&&other<0)}${button('singlePin','Pin','Pin only',!!pin&&!cup,!pin)}${button('singleCup','Cup','Cup only',!!cup&&!pin,!cup)}</div>
   <div class="loadArt ${pair?'nested':''}">${loadArt(pin,cup,i)}</div>
   <div class="moves">${button('up','↑','Move up',undefined,!i)}${button('down','↓','Move down',undefined,i===rows.length-1)}${button('remove','×','Remove load')}</div></div>`;
 }).join('')||'<p>All loads removed. Add a load or reset to restore the default order.</p>';
}
function editLoad(action,keepFocus=false){
 const [,verb,index]=action.split('-'),i=Number(index);
 const plan=loadPlan[editingTeam],{rows,spares}=plan,item=rows[i];
 let moved;
 if(verb==='team'&&['R','B'].includes(index))editingTeam=index;
 else if(verb==='reset')Object.assign(plan,freshPlan(editingTeam));
 else if(verb==='mode')plan.floating=i===0;
 else if(verb==='add'&&spares.length)rows.push(spares.pop());
 else if(!item)return;
 else if(verb==='yellow'){
  const from=rows.findIndex(v=>v.pin==='YY');
  if(from<0)return;
  rows.splice(i,0,...rows.splice(from,1));moved=i;
 }
 else if(verb==='remove')spares.push(...rows.splice(i,1));
 else if(['left','right','either'].includes(verb))item.side=verb==='either'?'':verb;
 else if(['singlePin','singleCup','split'].includes(verb)&&item.pin&&item.cup){
  const parts=[{...item,cup:''},{...item,pin:''}];
  rows.splice(i,1,...(verb==='singleCup'?parts.reverse():parts));
 }else if(verb==='join'&&partner(rows,i)>=0){
  const other=rows.splice(partner(rows,i),1)[0];
  item.pin||=other.pin;item.cup||=other.cup;
 }else if((verb==='pin'||verb==='cup')&&item[verb])item[verb]=flip(item[verb]);
 else if(verb==='up'||verb==='down'){
  const j=i+(verb==='up'?-1:1);
  if(rows[j]){[rows[i],rows[j]]=[rows[j],item];moved=j}
 }
 if(verb!=='team')try{localStorage.setItem(loadKey(editingTeam),JSON.stringify(plan))}catch{}
 renderLoads();
 if(verb==='team'||verb==='reset')$('loadList').scrollTop=0;
 if(verb==='add')$('loadList').scrollTop=$('loadList').scrollHeight;
 if(moved!=null)$('loadList').children?.[moved]?.scrollIntoView({block:'nearest'});
 // Rebuilding the rows must not send a keyboard or controller user back to the first button.
 if(keepFocus){
  const act=moved==null?action:'plan-'+verb+'-'+moved;
  const target=modal.querySelector(`[data-act="${act}"]:enabled`)||
   $('loadList').children[moved??i]?.querySelector('button:enabled')||$('addLoad');
  if(padChoice)moveChoice(target);else target.focus();
 }
}
function matchLoadTip(id){
 const bot={model:id};
 if(hasThroughIntake(bot))return 'Lower the lift and back up to the chute. Hold <b>'+padText('e')+'</b> or <b>'+keyText('e')+'</b> to feed the load forward.';
 if(jawOnly(bot)||pneumatic(bot))return 'Lower the claw and center the load between the jaws.';
 return 'Lower the claw and hold <b>'+padText('e')+'</b> or <b>'+keyText('e')+'</b> as the chute clears. Either roller can pull the load in.';
}
function skillsSetup(){showLoads('skills')}
function showLoads(team='R'){
 editingTeam=team;
 const match=team!=='skills';
 const guide=match?`<div class="loadSummary">
   <strong id="loadCount"></strong>
   <label>Yellow / yellow <select id="yellowSpot" aria-label="Yellow / yellow load position"></select></label>
  </div>`:`<strong id="loadCount"></strong>`;
 show(match?'matchLoads':'choose',match?mode+' match loads':'Match loads',`
 <div class="row planBar">
  ${match?'<div id="loadTeams" role="group" aria-label="Alliance"></div>':guide}
  <div id="loadModes" role="group" aria-label="Load order"></div>${match?guide:runsButton()}
 </div>
 <p class="loadHelp"><span id="loadRule"></span> Tap a piece to flip it. Choose <b>Pin</b> or <b>Cup</b> to split a stack.
 ${match?'':('Approach to drop the load. '+matchLoadTip(selectedRobot()))}</p>
 ${match?'<div class="loadColumns"><span>#</span><span>Loader</span><span>Load type</span><span>Pieces</span><span>Order</span></div>':''}
 <div id="loadList"></div>
 <div class="planFooter">${match?'<button data-act="close">Back</button>':''}<button id="addLoad" data-act="plan-add">+ Add load</button><button data-act="plan-reset">Reset</button>${btn('positions',match?'Starting positions':'Starting position',true)}</div>`);
 if(match)$('yellowSpot').onchange=()=>editLoad('plan-yellow-'+$('yellowSpot').value);
 renderLoads();
}
