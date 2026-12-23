'use strict';
// Keep one driver preference across modes. A remote player's model belongs
// to the match state and must never overwrite this browser's selection.
const originalBots={
 classic:{name:'Roller Claw Cascade',equipment:'Cascade lift and roller claw',cad:true},
 tpsmo:{name:'938M',equipment:'Rear intake, pin flipper and roller claw',cad:true},
 clawscade:{name:'Clawscade',equipment:'Cascade lift, pneumatic claw and twin toggle flaps'},
 banshee:{name:'Banshee',equipment:'Rear intake feeds a band roller claw on a cascade lift'},
 'dr4b-air':{name:'DR4B Air',equipment:'Rear intake feeds an angled pneumatic claw'},
 'dr4b-roller':{name:'DR4B Roller',equipment:'Double reverse four-bar with the 938M roller claw'}
};
const selectorModels=originalBots;
const modelIds=Object.keys(selectorModels);
const isSelectorModel=id=>typeof id==='string'&&Object.hasOwn(selectorModels,id);
function selectedRobot(){
 return isSelectorModel(cfg.robot)?cfg.robot:'classic';
}
function robotName(id=selectedRobot()){
 return selectorModels[isSelectorModel(id)?id:'classic'].name;
}
function syncRobotLabels(){
 for(const id of ['homeModel','previewModel','testModel'])$(id).textContent=robotName();
}
function drawRobotPreviews(){
 if(activePanel!=='selector')return;
 for(const id of modelIds){
  const target=$('thumbnail-'+id);
  if(target.hidden)target.hidden=painter.robotPreview(target,id)===false;
 }
 // The thumbnails can share the field's drawing buffer.
 dirty=true;
}
// Navigate the rendered rows, including the two-column layout on phones.
function adjacentModel(card,horizontal,vertical){
 const cards=modelIds.map(id=>$('select-'+id));
 const index=cards.indexOf(card);
 if(index<0)return null;
 const columns=cards.filter(c=>c.offsetTop===cards[0].offsetTop).length;
 if(horizontal)return cards[(index+horizontal+cards.length)%cards.length];
 const nextRow=index-index%columns+vertical*columns;
 if(nextRow<0||nextRow>=cards.length)return cards[(index+vertical*columns+cards.length)%cards.length];
 return cards[Math.min(cards.length-1,index+vertical*columns)];
}
function focusModelControl(node){
 if(padNavigates)moveChoice(node);
 else {node.focus?.({preventScroll:true});node.scrollIntoView?.({block:'nearest'})}
}
function modelCard(id,current){
 const model=selectorModels[id],selected=id===current;
 const credit=model.credit?` title="${safe(model.credit)}" aria-description="${safe(model.credit)}"`:'';
 const origin=model.source||(model.cad?'Fusion CAD':'Estimated');
 return `<button id="select-${id}" data-act="select-${id}" class="modelCard" aria-pressed="${selected}"${credit}>
    <span class="modelArt">
     <canvas id="thumbnail-${id}" width="640" height="460" aria-hidden="true" hidden></canvas>
     ${model.kind?`<span class="modelLift">${safe(model.kind)}</span>`:''}
    </span>
    <span class="modelCaption">
     <strong>${safe(model.name)}</strong><small>${safe(model.equipment)}</small>
     <span class="modelMeta">
      <span>${safe(origin)}</span>
      <span class="modelState">${selected?
       '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg> Selected':
       'Select <i data-icon="go"></i>'}</span>
     </span>
    </span>
   </button>`;
}
function robotSelectorAction(a){
 if(a==='chooseRobot'){
  const current=selectedRobot();
  show('selector','Choose your robot',
   `<div class="modelGrid" id="grid-original">${modelIds.map(id=>modelCard(id,current)).join('')}</div>`);
  drawRobotPreviews();
  focusModelControl($('select-'+current));
  return true;
 }
 if(activePanel!=='selector')return false;
 if(!a.startsWith('select-'))return false;
 const id=a.slice('select-'.length);
 if(!isSelectorModel(id))return false;
 cfg.robot=id;
 try{localStorage.setItem('v5override',JSON.stringify(cfg))}catch{}
 syncRobotLabels();
 dismiss();
 onRobotSelected(cfg.robot);
 return true;
}
