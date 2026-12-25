'use strict';
// Keep the original Chinese labels as keys, including the text beside links and icons.
const englishLabels = {
  '色无常':'Zen Flow', '关于':'About', '关于色无常':'About Zen Flow', '关闭关于':'Close credits',
  '染得一池心上色':'A pool takes on the colors of the heart.',
  '静观来去不须留':'Watch them pass. No need to hold on.',
  '画面控制':'Controls','介质':'Medium','水势':'Current','布面湿度':'Fabric moisture',
  '轻柔':'Gentle','流动':'Swift','干布':'Dry','微湿':'Damp','浸水':'Wet',
  '切换褪色时间':'Change fade time','褪色时间':'Fade time','清空画面':'Clear canvas',
  '体验方式':'Mode','染':'Dye','流':'Flow','染，纤维渗染':'Dye fabric','流，水中晕染':'Flow in water',
  '纤维渗染':'Dye fabric','水中晕染':'Flow in water','植物染料':'Plant dyes',
  '靛蓝':'Indigo','茜草':'Madder','栀子':'Gardenia','艾草':'Mugwort','紫草':'Gromwell','清水':'Water',
  '轻触落染，选清水拨动颜色':'Tap to dye. Choose Water to stir.',
  '轻触落染，试试先用清水润布':'Tap to dye. Try wetting the cloth first.',
  '轻点回旋，滑动拨水':'Tap to swirl. Drag to stir.',
  '先润布，再落染':'Wet the cloth, then add dye.',
  '先选一种染料，落染后再拨水':'Add some dye before stirring.',
  '已切换至兼容画布':'Switched to compatibility mode.',
  '干布 · 色沿经纬慢慢渗入':'Dry · Dye seeps along the threads.',
  '微湿 · 染液柔和晕开':'Damp · Soft edges bloom.',
  '浸水 · 水色向远处漫开':'Wet · Color spreads farther.',
  '声音设置':'Sound settings','选择环境声':'Choose ambient sound','环境声':'Ambience','落染声':'Drops',
  '环境声音量':'Ambient volume','落染声音量':'Drop volume','声音来源':'Sound credits',
  '山间溪流':'Stream','远处鸟鸣':'Birdsong','静音':'Mute','声音':'Sound',
  '声音未能载入，请重试':'Could not load sound. Try again.',
  '轻触声音按钮，选择远处鸟鸣':'Open Sound and choose Birdsong.',
  '录音选自':'Recordings from', '，在此剪辑、调音和混合。':', edited and mixed for Zen Flow.',
  '溪流与水滴 · gluckose，鸟鸣 · kvgarlic，均为 CC0。':'Stream and drops by gluckose, birds by kvgarlic. Both CC0.',
  '声音素材 /':'Sound /','溪流与水滴 · gluckose　鸟鸣 · kvgarlic':'Stream and drops by gluckose · Birds by kvgarlic'
};
let en = !navigator.language.toLowerCase().startsWith('zh');
try {
  const saved=localStorage.getItem('zen-flow.language');
  if(saved==='en'||saved==='zh') en=saved==='en';
} catch {} // Some embedded browsers disable storage.
function tr(text){return en ? englishLabels[text] || text : text}
const localizeStatic=[];
function bindLabel(node){
  const original=node.nodeValue, key=original.trim();
  if(Object.prototype.hasOwnProperty.call(englishLabels,key))
    localizeStatic.push(()=>{node.nodeValue=original.replace(key,tr(key))});
}
for(const root of document.querySelectorAll('main,dialog')){
  const nodes=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  while(nodes.nextNode())bindLabel(nodes.currentNode);
  for(const item of root.querySelectorAll('[title],[aria-label]')){
    for(const attr of ['title','aria-label'])if(item.hasAttribute(attr))bindLabel(item.getAttributeNode(attr));
  }
}
function applyLanguage(){
  document.documentElement.lang=en?'en':'zh-CN';
  document.title=(en?'':'色无常 · ')+'Zen Flow — The Art of Impermanence';
  for(const render of localizeStatic)render();
  const button=document.getElementById('language');
  button.textContent=en?'中文':'EN';
  button.setAttribute('aria-label',en?'切换到中文':'Switch to English');
}
applyLanguage();
