'use strict';
// Keep one driver preference across modes. A remote player's model belongs
// to the match state and must never overwrite this browser's selection.
const originalBots={
 classic:{name:'938M Classic',equipment:'Cascade lift and roller claw',cad:true},
 tpsmo:{name:'938M NOV (TSPMO)',equipment:'Rear intake, pin flipper and roller claw',cad:true},
 clawscade:{name:'Clawscade',equipment:'Cascade lift, pneumatic claw and twin toggle flaps'},
 banshee:{name:'Banshee',equipment:'Rear intake feeds a band roller claw on a cascade lift'},
 'dr4b-air':{name:'DR4B Air',equipment:'Rear intake feeds an angled pneumatic claw'},
 'dr4b-roller':{name:'DR4B Roller',equipment:'Double reverse four-bar with the 938M roller claw'}
};
const selectorModels={...originalBots,...communityBots};
const modelCollections={original:Object.keys(originalBots),community:Object.keys(communityBots)};
let modelCollection='original';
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
 // Only paint the active collection. Reuse those canvases until the dialog
 // is dismissed. Failed previews stay hidden and retry after CAD loads.
 for(const id of modelCollections[modelCollection]){
  const target=$('thumbnail-'+id);
  if(target.hidden)target.hidden=painter.robotPreview(target,id)===false;
 }
 // The thumbnails can share the field's drawing buffer.
 dirty=true;
}
// Navigate the rendered rows, including the two-column layout on phones.
function adjacentModel(card,horizontal,vertical){
 const tabs=Object.keys(modelCollections).map(key=>$('models-'+key));
 const cards=modelCollections[modelCollection].map(id=>$('select-'+id));
 const tab=tabs.indexOf(card);
 if(tab>=0){
  if(horizontal)return tabs[(tab+horizontal+tabs.length)%tabs.length];
  return vertical>0?cards[0]:cards.at(-1);
 }
 const index=cards.indexOf(card);
 if(index<0)return null;
 const columns=cards.filter(c=>c.offsetTop===cards[0].offsetTop).length;
 if(horizontal)return cards[(index+horizontal+cards.length)%cards.length];
 const nextRow=index-index%columns+vertical*columns;
 if(nextRow<0||nextRow>=cards.length)return $('models-'+modelCollection);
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
  modelCollection=Object.hasOwn(communityBots,current)?'community':'original';
  const pages=Object.entries(modelCollections);
  const tabs=pages.map(([key,ids])=>`<button id="models-${key}" data-act="models-${key}"
    aria-controls="grid-${key}" aria-pressed="${key===modelCollection}">${key==='original'?'Originals':'Community'} <span>${ids.length}</span></button>`).join('');
  const grids=pages.map(([key,ids])=>`<div id="grid-${key}" class="modelGrid" ${key===modelCollection?'':'hidden'}>
    ${ids.map(id=>modelCard(id,current)).join('')}</div>`).join('');
  show('selector','Choose your robot',
   `<div class="modelToolbar">
    <div class="modelTabs" role="group" aria-label="Robot collection">${tabs}</div>
    <span class="drivingModel">Selected <strong>${safe(robotName())}</strong></span>
   </div>${grids}`);
  drawRobotPreviews();
  focusModelControl($('select-'+current));
  return true;
 }
 if(activePanel!=='selector')return false;
 if(a.startsWith('models-')){
  const page=a.slice(7);
  if(!Object.hasOwn(modelCollections,page))return false;
  $('grid-'+modelCollection).hidden=true;
  $('models-'+modelCollection).setAttribute('aria-pressed','false');
  modelCollection=page;
  const grid=$('grid-'+page);
  grid.hidden=false;
  grid.scrollTop=0;
  $(a).setAttribute('aria-pressed','true');
  drawRobotPreviews();
  focusModelControl($(a));
  return true;
 }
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
