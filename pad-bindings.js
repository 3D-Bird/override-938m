'use strict';
// Each physical input has one purpose on a given robot. A 938M flipper
// and a powered wall toggle never coexist, so they can share a button.
const padSections=[
 ['Drive',[
  ['w','Forward','LY-'],['s','Backward','LY+'],['a','Turn left','RX-'],['d','Turn right','RX+'],
  ['v','Reverse straight'],['shift','Precision']
 ]],
 ['Lift & claw',[
  ['i','Lift up','B4'],['k','Lift down','B6'],['release','Release & lower'],
  ['o','Open claw','B12'],['p','Close claw','B13'],['e','Intake / grip','B7'],['eject','Eject / reverse','B5']
 ]],
 ['Match',[
  ['x','Score','B2'],['b','Drop','B1'],['r','Flip cup','B11','B15'],
  ['c','Camera','B8',''],['pause','Pause','B9','']
 ]],
 ['938M only',[
  ['g','Rear intake','B0'],['flip938','Flip pin','B3'],['load938','Match load','B10','B14']
 ]],
 ['Other robots',[
  ['q','Pulse toggle','B0'],['rev','Toggle left','B14',''],['fwd','Toggle right','B15',''],
  ['f','Flip pin','B10','B14'],['l','Match load','B3']
 ]]
];
const padRows=padSections.flatMap(([,rows],i)=>rows.map(([key,name,xbox='',v5=xbox])=>({
 key,name,xbox,v5,scope:i===3?2:i===4?1:3
})));
const padSlot=Object.fromEntries(padRows.map(row=>[row.key,row]));
const padNames={xbox:'Xbox',v5:'VEX V5'};
const stickNames={'LX-':'Left stick ←','LX+':'Left stick →','LY-':'Left stick ↑','LY+':'Left stick ↓',
 'RX-':'Right stick ←','RX+':'Right stick →','RY-':'Right stick ↑','RY+':'Right stick ↓'};
function padInputsFor(device){
 const labels=['A','B','X','Y',...(device==='v5'?['L1','R1','L2','R2','','','','']:['LB','RB','LT','RT','View','Menu','LS click','RS click']),
  'D-pad ↑','D-pad ↓','D-pad ←','D-pad →'];
 return {...Object.fromEntries(labels.map((v,i)=>['B'+i,v]).filter(([,v])=>v)),...stickNames};
}
const padSources={xbox:padInputsFor('xbox'),v5:padInputsFor('v5')};
const padStorage=d=>'override.controls.'+d+'.v1';
function defaultPad(d){
 return {map:Object.fromEntries(padRows.map(row=>[row.key,row[d]])),dead:15,drive:100,turn:100,chord:true};
}
function swapPadPair(layout,a,b){
 const map=layout.map;
 [map[a],map[b]]=[map[b],map[a]];
}
function legacyPad(d){
 const layout=defaultPad(d);
 if(d==='v5'){
  if(v5Prefs.sticks)Object.assign(layout.map,{w:'RY-',s:'RY+',a:'LX-',d:'LX+'});
  if(v5Prefs.drive)swapPadPair(layout,'w','s');
  if(v5Prefs.turn)swapPadPair(layout,'a','d');
 }
 return layout;
}
function readPad(d){
 try{
  const raw=JSON.parse(localStorage.getItem(padStorage(d)));
  if(!raw?.map)return legacyPad(d);
  const layout=defaultPad(d),seen={};
  for(const {key,scope} of padRows){
   const code=raw.map[key];
   if(typeof code!=='string'||code&&(!Object.hasOwn(padSources[d],code)||(seen[code]&scope)))return legacyPad(d);
   if(code)seen[code]=(seen[code]||0)|scope;
   layout.map[key]=code;
  }
  for(const k of ['dead','drive','turn']){
   if(Number.isInteger(raw[k]))layout[k]=k==='dead'?clamp(raw[k],0,45):clamp(raw[k],10,100);
  }
  layout.chord=raw.chord!==false;
  return layout;
 }catch{return legacyPad(d)}
}
const padLayouts={xbox:readPad('xbox'),v5:readPad('v5')};
const currentPad=()=>usingV5()?'v5':'xbox';
const padKey=(key,nov)=>nov&&key==='l'?'load938':nov&&key==='f'?'flip938':key;
function padText(key,device=currentPad(),model=driverModel()){
 const code=padLayouts[device].map[padKey(key,model==='tpsmo')];
 return padSources[device][code]||'—';
}
function padReleaseText(d=currentPad()){
 const {map,chord}=padLayouts[d];
 return [map.release&&padText('release',d),chord&&map.i&&map.k&&padText('i',d)+' + '+padText('k',d)].filter(Boolean).join(' or ')||'—';
}
// Normalize the physical sticks before assigning them. In raw V5 HID
// positive Y means forward, the opposite of a standard Gamepad API axis.
function padValues(pad,down,device,dead){
 const v5=device==='v5',sign=v5&&pad.mapping!=='standard'?-1:1;
 const axes=pad.axes,values={};
 for(let i=0;i<16;i++){
  if(v5&&i>=8&&i<=11)continue;
  const trigger=!v5&&(i===6||i===7)&&pad.buttons[i]?.value;
  values['B'+i]=trigger?clamp(trigger,0,1):Number(!!down[i]);
 }
 const axis=(key,v)=>{
  const n=stickAxis(v,dead/100);
  values[key+'-']=Math.max(0,-n);values[key+'+']=Math.max(0,n);
 };
 axis('LX',axes[0]);axis('LY',sign*axes[1]);axis('RX',axes[2]);axis('RY',sign*axes[v5&&axes.length===10?5:3]);
 return values;
}
function mappedPad(layout,values,model){
 const {map}=layout,nov=model==='tpsmo';
 const value=k=>values[map[padKey(k,nov)]]||0;
 const on=k=>value(k)>(map[padKey(k,nov)]?.startsWith('B') ? .25 : .5);
 const pair=(a,b)=>+on(a)-on(b);
 const release=on('release')||layout.chord&&on('i')&&on('k');
 const sample={
  z:(value('s')-value('w'))*layout.drive/100,x:(value('d')-value('a'))*layout.turn/100,
  reverse:on('v'),slow:on('shift'),lift:release?-1:pair('i','k'),release,
  intake:pair('e','eject'),jaw:hasFixedRollers({model})?0:pair('o','p'),
  toggle:nov?0:pair('fwd','rev'),feed:nov&&on('g')
 };
 const buttons={pause:on('pause'),c:on('c'),x:on('x'),b:on('b'),f:on('f'),l:on('l'),r:on('r'),q:!nov&&on('q')};
 return {sample,buttons};
}
let previousPadActions={};
const padCommands={x:' ',b:'x',f:'f',l:'l',r:'r',q:'q'};
// The editor owns a temporary copy. No gameplay commands escape the dialog.
let padDraft=null;
function controlButtons(keyboard=true){
 return '<div class="controlDevices'+(keyboard?'':' padsOnly')+'">'+
  (keyboard?'<button data-act="keyboard">Keyboard</button>':'')+
  '<button data-act="edit-xbox">Xbox</button><button data-act="edit-v5">VEX V5</button></div>';
}
function openPadEditor(device){
 const {map,...tune}=padLayouts[device];
 padDraft={device,layout:{...tune,map:{...map}},source:activePanel,waiting:'',armed:false};
 const opts=[['','Unassigned'],...Object.entries(padSources[device])].map(([code,name])=>'<option value="'+code+'">'+name+'</option>').join('');
 function section([heading,rows]){
  return '<section><h3>'+heading+'</h3>'+rows.map(([key,name])=>
   '<div class="padBinding"><label for="map-'+key+'">'+name+'</label>'+
   '<select id="map-'+key+'" aria-label="'+heading+' · '+name+'">'+opts+'</select>'+
   '<button type="button" id="listen-'+key+'" data-act="listen-'+key+'" aria-label="Listen for '+heading+' · '+name+'" title="Press a button or move a stick">Bind</button></div>').join('')+'</section>';
 }
 const sliders=[['dead','Dead zone',0,45],['drive','Drive speed',10,100],['turn','Turn speed',10,100]];
 const adjust=sliders.map(([id,name,min,max])=>'<label><span>'+name+'</span><input type="range" min="'+min+'" max="'+max+'" step="1" data-increment="1" id="tune-'+id+'"><output id="out-'+id+'" for="tune-'+id+'"></output></label>').join('');
 show('padBindings',padNames[device]+' controls',
  '<div id="padEditor"><div class="bindInfo"><p id="padMessage" role="status" aria-live="polite"></p><span id="livePad"></span></div>'+
  '<div class="padTuning">'+adjust+'</div>'+
  '<div class="padShortcuts"><button data-act="swap-sticks">Swap sticks</button><button data-act="invert-drive">Invert drive</button><button data-act="invert-turn">Invert turn</button>'+
  '<label><input id="liftChord" type="checkbox">Both lift buttons release</label></div>'+
  '<div id="padGrid"><div>'+padSections.slice(0,2).map(section).join('')+'</div><div>'+padSections.slice(2).map(section).join('')+'</div></div>'+
  '<div class="bindingBar"><button data-act="pad-defaults">Restore defaults</button><button data-act="close">Cancel</button><button class="primary" data-act="pad-apply">Apply controls</button></div></div>');
 for(const {key} of padRows){
  const field=$('map-'+key);
  field.onchange=()=>assignPad(key,field.value);
 }
 for(const [id] of sliders){
  const field=$('tune-'+id);
  field.oninput=()=>{
   padDraft.layout[id]=Number(field.value);
   $('out-'+id).textContent=field.value+'%';
  };
 }
 $('liftChord').onchange=()=>{padDraft.layout.chord=$('liftChord').checked};
 updatePadEditor('Choose an input, or select Bind and use your controller. Assigned inputs swap places.');
}
function updatePadEditor(message){
 const {layout,waiting}=padDraft;
 for(const {key} of padRows){
  const field=$('map-'+key),button=$('listen-'+key);
  field.value=layout.map[key];
  field.setAttribute('data-empty',String(!field.value));
  button.setAttribute('aria-pressed',String(waiting===key));
  button.textContent=waiting===key?'Stop':'Bind';
 }
 for(const k of ['dead','drive','turn']){
  $('tune-'+k).value=layout[k];$('out-'+k).textContent=layout[k]+'%';
 }
 $('liftChord').checked=layout.chord;
 $('padMessage').textContent=message;
}
function assignPad(key,code){
 const {device,layout}=padDraft,{map}=layout,row=padSlot[key];
 if(!row||code&&!Object.hasOwn(padSources[device],code))return;
 padDraft.waiting='';
 const old=map[key],affected=[];
 // One shared command may displace separate assignments on both designs.
 map[key]=code;
 if(code&&old!==code)for(const other of padRows){
  if(other===row||!(other.scope&row.scope)||map[other.key]!==code)continue;
  const canSwap=old&&!padRows.some(r=>(r.scope&other.scope)&&map[r.key]===old);
  map[other.key]=canSwap?old:'';
  affected.push(other.name+(canSwap?' moved to '+padSources[device][old]:' cleared'));
 }
 const status=code?row.name+' set to '+padSources[device][code]:row.name+' cleared';
 updatePadEditor([status,...affected].join('. ')+'.');
}
function changePadAxis(layout,act){
 if(act==='invert-drive')swapPadPair(layout,'w','s');
 if(act==='invert-turn')swapPadPair(layout,'a','d');
 if(act==='swap-sticks')for(const [key,code] of Object.entries(layout.map)){
  if(Object.hasOwn(stickNames,code))layout.map[key]=(code[0]==='L'?'R':'L')+code.slice(1);
 }
}
function editPad(act){
 const {device,layout}=padDraft;
 if(act.startsWith('listen-')){
  const key=act.slice(7);
  if(!Object.hasOwn(padSlot,key))return;
  padDraft.waiting=padDraft.waiting===key?'':key;
  padDraft.armed=false;
  return updatePadEditor(padDraft.waiting?'Release all inputs, then use '+padNames[device]+' for '+padSlot[key].name+'. Esc cancels.':'Listening canceled.');
 }
 padDraft.waiting='';
 if(act==='pad-defaults'){
  padDraft.layout=defaultPad(device);
  return updatePadEditor('Defaults restored for '+padNames[device]+'. Apply controls to save.');
 }
 if(act==='pad-apply'){
  padLayouts[device]=layout;
  syncControls();
  try{localStorage.setItem(padStorage(device),JSON.stringify(layout))}
  catch{return error('Controls are active for this tab. Your browser blocked saving.')}
  return closePanel();
 }
 changePadAxis(layout,act);
 updatePadEditor('Updated '+padNames[device]+' layout. Apply controls to save.');
}
function listenForPad(pad,v5,down){
 const {device,layout,waiting}=padDraft;
 const live=$('livePad');
 const write=text=>{if(live.textContent!==text)live.textContent=text};
 if(!pad||(v5?'v5':'xbox')!==device){
  padDraft.armed=false;
  write('Connect '+padNames[device]+' or choose from the lists');
  return;
 }
 const values=padValues(pad,down,device,layout.dead);
 let best='',level=0;
 for(const [code,value] of Object.entries(values)){
  if(value>level){best=code;level=value}
 }
 if(waiting){
  if(level<.28)padDraft.armed=true;
  if(padDraft.armed&&level>.65)assignPad(waiting,best);
 }
 const {sample}=mappedPad(layout,values,driverModel());
 write((level>.25?padSources[device][best]:'Connected')+' · Drive '+Math.round(-sample.z*100)+'% · Turn '+Math.round(sample.x*100)+'%');
}

