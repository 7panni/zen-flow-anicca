// Android allows Web Audio on launch. Retry resume on touch on restrictive WebViews.
const birdIndex=names.indexOf('远处鸟鸣');
function resumeStartup(){
  if(creek.ctx && creek.ctx.state==='suspended' && (creek.on || creek.serial===1)){
    creek.ctx.resume().catch(()=>{});
  }
}
document.addEventListener('pointerdown',resumeStartup,{once:true,capture:true});
creek.select(birdIndex).then(selected=>{
  if(!selected)return;
  refreshTracks();
  if(document.hidden)creek.visibility();
  console.info('StudioStart',document.querySelector('main').dataset.art,creek.index,creek.ctx.state);
}).catch(()=>notice('轻触声音按钮，选择远处鸟鸣'));
