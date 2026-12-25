'use strict';
const byId=id=>document.getElementById(id);
const cloth=byId('cloth'),pointer=byId('pointer'),rings=cloth.getContext('2d');
const quiet=matchMedia('(prefers-reduced-motion: reduce)');
const fabric=new Fiber(byId('linen')),creek=new Creek();
const fingers=new Map(),waves=[];
let canvas=byId('water'),bath,flow,width,height,unit,keyboard=null;
let active=0,life=30,gentle=quiet.matches,weaving=false,frame=0,lastPaint=0;
let noticeTimer,clearTimer;
const states=[0,1].map(()=>({first:true,remaining:1,last:0}));
let state=states[1];
function notice(message){
  const el=byId('status');
  el.textContent=tr(message);el.style.opacity=1;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>el.style.opacity=0,1800);
}
function choose(i){
  active=i;
  Array.from(byId('palette').children).forEach((button,j)=>button.setAttribute('aria-pressed',i===j));
  if(active===5)notice(weaving?'先润布，再落染':'轻点回旋，滑动拨水');
}
function palette(){
  dyes.concat([['清水']]).forEach((dye,i)=>{
    let button=document.createElement('button'),dot=document.createElement('span');
    button.style.setProperty('--dye',i===5?'#476879':'rgb('+dye.slice(1).join(',')+')');
    if(i===5){
      dot.innerHTML='<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M18 3C14 10 7.8 15.6 7.8 22a10.2 10.2 0 1 0 20.4 0C28.2 15.6 22 10 18 3Z"/><path d="M12 22a6 6 0 0 0 5 6" fill="none"/></svg>';
    }else dot.appendChild(swatch(i));
    button.append(dot,tr(dye[0]));
    button.onclick=()=>choose(i);
    byId('palette').appendChild(button);
  });
  choose(0);
}
function resolution(shortSide,maxPixels){
  const rate=Math.min(shortSide/unit,Math.sqrt(maxPixels/(width*height)));
  return [Math.max(4,Math.round(width*rate)),Math.max(4,Math.round(height*rate))];
}
function canvasMode(){
  // A canvas with a WebGL context cannot be reused for the 2D fallback.
  const replacement=canvas.cloneNode(false);
  canvas.replaceWith(replacement);canvas=replacement;
  bath=new CanvasBath(canvas);
  canvas.dataset.mode='canvas';
}
function size(){
  width=cloth.clientWidth;height=cloth.clientHeight;
  if(!width||!height)return;
  unit=Math.min(width,height);
  cloth.width=width;cloth.height=height;
  stopInput();waves.length=0;
  if(weaving){
    fabric.resize(...resolution(Math.min(525,Math.max(355,unit)),395000),state.first);
    fabric.show();return;
  }
  flow=new Current(...resolution(112,30000));
  if(!bath){
    if(new URLSearchParams(location.search).has('canvas'))canvasMode();
    else{
      try{
        bath=new GlassBath(canvas);
        canvas.dataset.mode='webgl';
        canvas.addEventListener('webglcontextlost',()=>{
          canvasMode();
          if(!weaving){size();notice('已切换至兼容画布')}
        },{once:true});
      }catch{canvasMode()}
    }
  }
  if(bath instanceof GlassBath){
    const screen=resolution(unit*Math.min(2,devicePixelRatio||1),2600000);
    try{
      bath.resize(...resolution(Math.min(670,Math.max(436,unit)),840000),state.first,flow,...screen);
    }catch{canvasMode()}
  }
  if(bath instanceof CanvasBath)bath.resize(...resolution(244,135000),state.first);
  bath.show();
}
const verse=byId('verse');
function showLine(line){
  state.line=line;
  if(verse.dataset.line!==line){
    verse.classList.toggle('returning',line==='ink' && verse.dataset.line==='fade' &&
      Number(getComputedStyle(verse.lastElementChild).opacity)>.08);
    state.minReadTime=verse.classList.contains('returning')?5.3:3.5;
    verse.dataset.line=line;
  }
  verse.setAttribute('aria-label',line==='ink'?tr('染得一池心上色'):line==='fade'?tr('静观来去不须留'):'');
}
function startLoop(){
  if(!frame&&!document.hidden)frame=requestAnimationFrame(next);
}
function stroke(x0,y0,x1,y1,hue,kind,speed=0){
  if(weaving)fabric.stroke(x0,y0,x1,y1,hue,kind,speed);
  else flow.stroke(x0,y0,x1,y1,hue,kind,(.45+.75*Math.min(1,speed))*(gentle ? .45:1));
  if(hue!==5){
    state.inkAge=0;
    if(state.line!=='ink')showLine('ink');
  }
  if(hue!==5||weaving)state.remaining=1;
}
function next(now){
  frame=0;
  const elapsed=now-lastPaint;
  const idle=!fingers.size&&performance.now()-state.touched>6000;
  const interval=idle?(weaving?104:54):(weaving||bath instanceof CanvasBath?30:14);
  if(elapsed<interval){startLoop();return}
  const dt=Math.max(.008,Math.min(weaving ? .15:.079,elapsed*.001));
  lastPaint=now;
  const fade=Math.max(0,now-state.last)/(1000*life);
  if(state.line==='ink'){
    state.inkAge+=fade;
    if(state.inkAge>=Math.max(.35,(state.minReadTime||3.5)/life))showLine('fade');
  }
  state.last=now;state.remaining=Math.max(0,state.remaining-fade);
  for(const f of fingers.values()){
    if(now-f.last>(weaving?176:330)){
      stroke(f.x,f.y,f.x,f.y,f.hue,'hold');
      f.last=state.touched=now;
    }
  }
  if(weaving){
    if(state.remaining>0||fingers.size)fabric.advance(dt,fade);
    else fabric.clear();
    fabric.show();
  }else{
    if(state.remaining>0||fingers.size){
      flow.step(dt,gentle);
      bath.advance(flow,dt,fade,gentle);
      flow.consume();
    }else{flow.reset();bath.clear()}
    bath.show();
  }
  rings.clearRect(0,0,width,height);
  for(let i=waves.length-1;i>=0;i--){
    const wave=waves[i],t=Math.max(0,(now-wave.time)/940);
    if(t>=1){waves.splice(i,1);continue}
    rings.beginPath();rings.strokeStyle='rgba(49,98,112,'+(.46*(1-t))+')';
    rings.arc(wave.x*width,wave.y*height,unit*(.016+.127*(2*t-t*t)),0,Math.PI*2);
    rings.stroke();
  }
  if(state.remaining>0||fingers.size||waves.length)startLoop();
}
function tap(id,x,y){
  const now=performance.now();
  if(clearTimer)finishClear();
  if(state.first||!frame){state.last=now;lastPaint=now-36}
  state.first=false;
  state.touched=now;
  byId('hint').style.opacity=0;
  fingers.set(id,{x,y,last:now,hue:active});
  stroke(x,y,x,y,active,'tap');
  if(active===5&&!weaving){
    if(!gentle)waves.push({x,y,time:now});
    if(!state.remaining)notice('先选一种染料，落染后再拨水');
  }
  startLoop();
  if(!weaving)creek.contact(id,x,active===5,false);
}
function move(id,x,y){
  const f=fingers.get(id);
  if(!f)return;
  const distance=Math.hypot((x-f.x)*width,(y-f.y)*height);
  if(distance<1)return;
  const now=performance.now(),speed=distance/unit*1000/Math.max(8,now-f.last);
  stroke(f.x,f.y,x,y,f.hue,'move',speed);
  f.x=x;f.y=y;f.last=state.touched=now;
  if(!weaving)creek.motion(speed,false);
}
function release(e){fingers.delete(e.pointerId);creek.rest(e.pointerId)}
function stopInput(){fingers.clear();creek.rest();keyboard=null;pointer.hidden=true}
cloth.onpointerdown=e=>{
  if(document.querySelector('.panel:not([hidden])')){closePanels();return}
  if(e.button!==0)return;
  pointer.hidden=true;
  keyboard=null;release({pointerId:'keys'});
  cloth.setPointerCapture(e.pointerId);
  tap(e.pointerId,e.clientX/width,e.clientY/height);
};
cloth.onpointermove=e=>move(e.pointerId,clamp(e.clientX/width),clamp(e.clientY/height));
cloth.onpointerup=e=>{
  move(e.pointerId,clamp(e.clientX/width),clamp(e.clientY/height));
  release(e);
};
cloth.onpointercancel=cloth.onlostpointercapture=release;
cloth.onkeydown=e=>{
  const dir={ArrowDown:[0,1],ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
  if(!dir&&e.key!==' '&&e.key!=='Enter')return;
  e.preventDefault();
  if(!keyboard)keyboard={x:.5,y:.5};
  if(dir){
    keyboard.x=clamp(keyboard.x+dir[0]*22/width);
    keyboard.y=clamp(keyboard.y+dir[1]*22/height);
    move('keys',keyboard.x,keyboard.y);
  }else if(!e.repeat)tap('keys',keyboard.x,keyboard.y);
  pointer.hidden=false;
  pointer.style.left=keyboard.x*100+'%';pointer.style.top=keyboard.y*100+'%';
};
cloth.onkeyup=e=>{if(e.key===' '||e.key==='Enter')release({pointerId:'keys'})};
cloth.onblur=()=>{release({pointerId:'keys'});pointer.hidden=true};
function finishClear(){
  clearTimeout(clearTimer);clearTimer=0;
  const medium=weaving?fabric:bath,layer=weaving?byId('linen'):canvas;
  medium.clear();medium.show();
  layer.style.transition='none';layer.style.opacity=1;
}
byId('clear').onclick=()=>{
  stopInput();waves.length=0;
  cancelAnimationFrame(frame);frame=0;
  state.first=false;state.remaining=0;
  if(state.line==='ink')showLine('fade');
  if(!weaving)flow.reset();
  rings.clearRect(0,0,width,height);
  byId('hint').style.opacity=0;
  const layer=weaving?byId('linen'):canvas;
  layer.style.transition='';layer.style.opacity=0;
  clearTimeout(clearTimer);
  clearTimer=setTimeout(finishClear,quiet.matches?0:560);
};
const settings=['干布','微湿','浸水'];
function closePanels(){
  for(const button of [byId('current'),byId('speed'),byId('sound')]){
    button.setAttribute('aria-expanded','false');
    byId(button.getAttribute('aria-controls')).hidden=true;
  }
}
function dropdown(button,choices,selected,pick){
  const panel=byId(button.getAttribute('aria-controls'));
  panel.replaceChildren();
  choices.forEach((value,i)=>{
    const option=document.createElement('button');
    option.textContent=value;
    option.setAttribute('aria-pressed',i===selected);
    option.onclick=()=>{
      closePanels();pick(i);controls();button.focus({preventScroll:true});
    };
    panel.appendChild(option);
  });
  button.onclick=()=>{
    const opening=panel.hidden;
    closePanels();
    if(opening){
      panel.hidden=false;
      button.setAttribute('aria-expanded','true');
      byId('status').style.opacity=0;
    }
  };
}
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('.panel,#current,#speed,#sound'))closePanels();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    const open=document.querySelector('[aria-expanded=true]');
    closePanels();open?.focus();
  }
});
document.addEventListener('focusin',e=>{
  if(!e.target.closest('.panel,#current,#speed,#sound'))closePanels();
});
function controls(){
  const current=byId('current'),speed=byId('speed');
  const choices=(weaving?settings:['轻柔','流动']).map(tr),selected=weaving?fabric.level:Number(!gentle);
  current.textContent=choices[selected];
  current.title=tr(weaving?'布面湿度':'水势');
  current.setAttribute('aria-label',current.title+' · '+current.textContent);
  dropdown(current,choices,selected,i=>{
    if(weaving){
      fabric.level=i;
      notice(['干布 · 色沿经纬慢慢渗入','微湿 · 染液柔和晕开','浸水 · 水色向远处漫开'][i]);
    }else gentle=i===0;
  });
  const times=[10,30,60,120];
  speed.querySelector('span').textContent=life+(en?' s':' 秒');
  speed.setAttribute('aria-label',tr('褪色时间')+' · '+life+(en?' s':' 秒'));
  dropdown(speed,times.map(t=>t+(en?' s':' 秒')),times.indexOf(life),i=>{life=times[i]});
}
function mode(dye){
  if(dye===weaving)return;
  if(clearTimer)finishClear();
  cancelAnimationFrame(frame);frame=0;
  stopInput();closePanels();
  const now=performance.now();
  state.away=now;state.oldLife=life;
  weaving=dye;
  state=states[weaving?0:1];
  showLine(state.line||'idle');
  document.querySelector('main').dataset.art=weaving?'dye':'flow';
  byId('fabric').setAttribute('aria-pressed',weaving);
  byId('liquid').setAttribute('aria-pressed',!weaving);
  const hint=byId('hint');
  updateHint();
  hint.style.opacity=state.first?1:0;
  byId('status').style.opacity=0;
  controls();
  size();
  if(!state.first&&state.remaining>0){
    state.last=now-(now-state.away)*life/state.oldLife;
    lastPaint=now-40;
    startLoop();
  }
}
byId('fabric').onclick=()=>mode(true);
byId('liquid').onclick=()=>mode(false);
quiet.addEventListener?.('change',()=>{gentle=quiet.matches;controls()});
const names=['山间溪流','远处鸟鸣','静音'];
function refreshTracks(){
  const name=tr(names[creek.index]);
  const sound=byId('sound');
  sound.setAttribute('aria-pressed',creek.on);
  sound.setAttribute('aria-label',tr('声音')+' · '+name);
  sound.title=tr('声音')+' · '+name;
  Array.from(byId('tracks').children).forEach((button,i)=>{
    button.textContent=tr(names[i]);
    button.setAttribute('aria-pressed',creek.index===i);
  });
}
names.forEach((name,index)=>{
  const button=document.createElement('button');
  button.textContent=name;
  button.onclick=async()=>{
    try{
      if(await creek.select(index))refreshTracks();
    }catch{closePanels();notice('声音未能载入，请重试')}
  };
  byId('tracks').appendChild(button);
});
byId('sound').onclick=()=>{
  const opening=byId('ambients').hidden;
  closePanels();
  byId('ambients').hidden=!opening;
  byId('sound').setAttribute('aria-expanded',opening);
  byId('status').style.opacity=0;
};
for(const id of ['ambVolume','touchVolume']){
  byId(id).oninput=()=>creek.volumes();
}
refreshTracks();
// Let transient system-bar and rotation sizes settle before resampling ink.
let resizeTimer;
function scheduleSize(){
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(()=>{
    if(width!==cloth.clientWidth||height!==cloth.clientHeight)size();
  },100);
}
window.addEventListener('resize',scheduleSize);
if(window.ResizeObserver)new ResizeObserver(scheduleSize).observe(cloth);
window.addEventListener('blur',stopInput);
document.addEventListener('visibilitychange',()=>{
  stopInput();creek.visibility();
  if(document.hidden){cancelAnimationFrame(frame);frame=0}
  else if(!state.first&&state.remaining)startLoop();
});
const credits=byId('credits');
byId('about').onclick=()=>{
  stopInput();closePanels();credits.showModal();
};
byId('dismiss').onclick=()=>credits.close();
credits.onclick=e=>{
  if(e.target!==credits)return;
  const box=credits.getBoundingClientRect();
  if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)credits.close();
};
function updateHint(){
  const hint=tr(weaving?'轻触落染，试试先用清水润布':'轻触落染，选清水拨动颜色');
  byId('hint').textContent=hint;
  cloth.setAttribute('aria-label',hint+(en?' Use arrow keys to move and hold Space to paint.':'。方向键移动，按住空格落染。'));
}
byId('language').onclick=()=>{
  closePanels();
  en=!en;
  try{localStorage.setItem('zen-flow.language',en?'en':'zh')}catch{}
  applyLanguage();
  updateHint();
  byId('status').style.opacity=0;
  Array.from(byId('palette').children).forEach((button,i)=>{
    button.lastChild.nodeValue=tr(i===5?'清水':dyes[i][0]);
  });
  controls();
  refreshTracks();
  showLine(state.line||'idle');
};
updateHint();
makeField();linen();palette();controls();size();
