'use strict';
// Autonomous routes are local to a robot model. A preset is copied on
// first edit so it can always be loaded again with its original start.
const autonBooks=new Map();
const autonKey=model=>'override-auton-v1-'+model;
const autonLabels={
 drive:'Drive',pickup:'Pick up',goal:'Score on goal',turn:'Turn',intake:'Intake',
 lift:'Lift',wait:'Wait',score:'Release & lower',jaw:'Claw',flip:'Flip pin',
 cup:'Flip cup',toggle:'Wall toggle',feed:'Rear intake'
};
const autonPoint=step=>['drive','pickup','goal'].includes(step.type);
const autonRound=x=>Math.round(x*100)/100;
const autonClone=route=>({...route,spot:{...route.spot},steps:route.steps.map(step=>({...step}))});
function autonPresets(model){
 // Red 1 faces east from the middle of the west wall. NOV starts with
 // the preload staged. The other robots already have it in the claw.
 const center={...defaultSpot(0),side:0,offset:0};
 // The two yellow pairs lie on the diagonal between the home walls.
 // Reflect the chassis heading and the whole route across that line.
 const rear=hasThroughIntake({model});
 const line={
  id:'line',name:'1+3 line pins',
  spot:{...center,free:true,x:-59,z:7,turn:48},
  steps:[
   {type:'goal',x:-CAD.outer,z:CAD.p,flip:model==='tpsmo'},
   {type:'drive',x:-59,z:0,speed:85,reverse:true},
   {type:'toggle'},
   {type:'drive',x:-52,z:5,speed:75,reverse:rear},
   {type:'pickup',x:-CAD.p,z:CAD.p},
   {type:'goal',x:-CAD.outer,z:CAD.p},
   {type:'drive',x:-33,z:19,speed:75,reverse:true},
   ...(rear?[]:[{type:'drive',x:-38,z:31,speed:38,reverse:false}]),
   {type:'pickup',x:-CAD.outer,z:CAD.outer},
   // Raise the final pair during the return, then face the tower.
   {type:'lift',height:13.25,parallel:true},
   {type:'drive',x:-33,z:26,speed:90,reverse:!rear},
   {type:'goal',x:-CAD.outer,z:CAD.p}
  ]
 };
 const reflect=point=>({...point,x:-point.z,z:-point.x});
 const mirror={
  id:'lineMirror',name:'1+3 line pins (mirrored)',
  spot:{...reflect(line.spot),turn:rotationDegrees(-90-line.spot.turn)},
  steps:line.steps.map(step=>autonPoint(step)?reflect(step):{...step})
 };
 return [
  {id:'preload',name:'Toggle + score preload',spot:center,steps:[
   {type:'toggle'},{type:'goal',x:-CAD.outer,z:CAD.p,flip:model==='tpsmo'}
  ]},
  line,mirror,wallExtendedPreset(model)
 ];
}
function wallExtendedPreset(model){
 const r={model},nov=isNov(r),rear=hasThroughIntake(r);
 const loosePin=nov||(!rear&&hasFloorFeed(r));
 const {outer,p,wall:rail,triplet}=CAD;
 const steps=[{type:'goal',x:-outer,z:p,flip:nov}];
 let hint;
 if(loosePin){
  // Take only the innermost cup of the lower wall group. NOV backs
  // into the flat red pin while the front claw holds the cup.
  steps.push({type:'pickup',x:-rail,z:triplet[0]},
   {type:'pickup',x:-p-innerPinOffset,z:-p});
  if(nov)steps.push({type:'flip'});
  steps.push({type:'drive',x:-40,z:-10,speed:100,reverse:!nov});
  hint=nov?'938M collects a wall cup, then flips the loose red pin into it.':
   'The front intake pairs the wall cup with the loose red pin.';
 }else{
  // A rear belt needs two transfers for separate pieces. Take the
  // ready pair in one pass, as on robots with upright-only intakes.
  if(rear)steps.push({type:'drive',x:-59,z:p,speed:45,reverse:false});
  steps.push({type:'pickup',x:-rail,z:p});
  hint='This robot takes the lower wall pair to the neutral goal to finish in 15 seconds.';
 }
 steps.push({type:'goal',x:-outer,z:-p});
 // Clear the neutral goal before lining up with the middle wall stack.
 if(rear)steps.push({type:'drive',x:-59,z:-p,speed:45,reverse:false});
 else if(loosePin)steps.push({type:'drive',x:-60,z:-17,speed:100,reverse:false});
 else steps.push({type:'drive',x:-55,z:-15,speed:90,reverse:false});
 steps.push({type:'pickup',x:-rail,z:-p},{type:'goal',x:-outer,z:p},{type:'toggle',clear:true});
 return {id:'wallExtended',name:'wall auton extended',hint,
  spot:{...defaultSpot(0),free:true,x:-58,z:15,turn:40},steps};
}
function validAutonStep(step,model){
 if(!step||typeof step.type!=='string'||!Object.hasOwn(autonLabels,step.type))return false;
 const within=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
 if(autonPoint(step)&&(!within(step.x,-wall,wall)||!within(step.z,-wall,wall)))return false;
 switch(step.type){
  case 'drive':return within(step.speed,1,100)&&typeof step.reverse==='boolean';
  case 'goal':return step.flip==null||typeof step.flip==='boolean';
  case 'intake':return [-1,0,1].includes(step.power);
  case 'feed':return model==='tpsmo'&&[0,1].includes(step.power);
  case 'lift':return within(step.height,0,robotSpec({model}).liftMax)&&typeof step.parallel==='boolean';
  case 'turn':return within(step.angle,-180,180);
  case 'toggle':return step.clear==null||typeof step.clear==='boolean';
  case 'wait':return within(step.seconds,0,15);
  case 'jaw':return typeof step.open==='boolean';
  default:return true;
 }
}
function autonBook(model=selectedRobot()){
 if(autonBooks.has(model))return autonBooks.get(model);
 const book={model,presets:autonPresets(model),routes:[],selected:'',last:'',saved:true};
 try{
  const data=JSON.parse(localStorage.getItem(autonKey(model)));
  if(Array.isArray(data?.routes)){
   for(const route of data.routes){
    if(typeof route?.id!=='string'||!/^route\d+$/.test(route.id)||typeof route.name!=='string'||!Array.isArray(route.steps)||
     !route.steps.every(step=>validAutonStep(step,model))||autonById(book,route.id))continue;
    book.routes.push({id:route.id,name:route.name.slice(0,40),spot:readSpot(route.spot,0,true),steps:route.steps});
   }
   if(autonById(book,data.selected)?.steps.length)book.selected=data.selected;
   if(autonById(book,data.last))book.last=data.last;
  }
 }catch{book.saved=false}
 autonBooks.set(model,book);
 return book;
}
function autonById(book,id){
 return book.routes.find(r=>r.id===id)||book.presets.find(r=>r.id===id);
}
function saveAutons(book){
 const {model,routes,selected,last}=book;
 try{
  localStorage.setItem(autonKey(model),JSON.stringify({routes,selected,last}));
  book.saved=true;
 }catch{book.saved=false}
}
function autonForMatch(){
 if(!cfg.auto||link||!['1v1','2v2'].includes(mode))return;
 const book=autonBook(),route=autonById(book,book.selected);
 if(route?.steps.length)return route;
}
function sameAutonStart(r,a,b){
 const left=spotPose(r,a),right=spotPose(r,b);
 return dist(left,right)<.01&&Math.cos(left.a-right.a)>.99999;
}
function autonOptions(book,editor=false){
 const group=(label,routes)=>routes.length?'<optgroup label="'+label+'">'+routes.map(route=>
  '<option value="'+route.id+'">'+safe(route.name||'Untitled route')+'</option>').join('')+'</optgroup>':'';
 return '<option value="">'+(editor?'Presets &amp; saved routes':'Simulator auto')+'</option>'+
  group('Match presets',book.presets)+group('My routes',book.routes.filter(r=>editor||r.steps.length));
}
function autonPicker(){
 if(link||mode==='skills')return '';
 return '<div class="autonPicker"><label for="autonChoice">Red 1 auton</label>'+
  (cfg.auto?'<select id="autonChoice">'+autonOptions(autonBook())+'</select>':'<span>Off</span>')+
  '<button data-act="auton"><i data-icon="route"></i>Planner</button></div>';
}
function connectAutonPicker(){
 if(link||mode==='skills'||!cfg.auto)return;
 const picker=$('autonChoice'),book=autonBook();
 picker.value=book.selected;
 picker.onchange=()=>{
  book.selected=picker.value;
  book.last=book.selected;
  saveAutons(book);
  if(staging){
   staging.spots[0]={...(autonForMatch()?.spot||staging.autonOrigin)};
   refreshPositions();
  }
  refreshPartnerNote();
 };
}
function autonStepInfo(step){
 switch(step.type){
  case 'drive':return (step.reverse?'Rev · ':'')+step.speed+'% · '+autonRound(step.x)+', '+autonRound(step.z);
  case 'goal':case 'pickup':return (step.flip?'Flip · ':'')+autonRound(step.x)+', '+autonRound(step.z)+' in';
  case 'turn':return step.angle+'°';
  case 'intake':case 'feed':return ['Out','Off','In'][step.power+1];
  case 'lift':return autonRound(step.height)+' in'+(step.parallel?' · moving':'');
  case 'wait':return step.seconds+' s';
  case 'jaw':return step.open?'Open':'Close';
  case 'toggle':return step.clear?'Pull away':'';
  default:return '';
 }
}
function autonHud(field,id){
 const state=autonProgress(field,id);
 if(!state)return '';
 const missed=state.skipped.length?' · '+state.skipped.length+' missed':'';
 if(state.done)return 'Route finished'+missed+' · Driver at 1:45';
 const step=activeAuton?.steps[state.index];
 return step?'Auton '+(state.index+1)+'/'+activeAuton.steps.length+' · '+autonLabels[step.type]+' '+autonStepInfo(step)+missed:'Autonomous';
}
let activeAuton=null;
function startAuton(field){
 const route=autonForMatch();
 activeAuton=route?autonClone(route):null;
 if(activeAuton)attachAuton(field,0,activeAuton.steps);
}
