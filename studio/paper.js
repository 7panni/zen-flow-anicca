'use strict';
// Layered value noise, sampled in cloth coordinates so that the grain stays put as ink spreads.
const dyes = [
  ['靛蓝',26,73,113], ['茜草',173,60,47], ['栀子',222,150,35],
  ['艾草',80,121,88], ['紫草',113,73,111]
];
function randomSource(seed) {
  return ()=> ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296);
}
const rand = randomSource(9741);
function surface(w,h=w) {
  let c = document.createElement('canvas');
  c.width=w; c.height=h;
  return c;
}
function pixels(c, draw) {
  const ctx=c.getContext('2d'), im=ctx.createImageData(c.width,c.height);
  draw(im.data);
  ctx.putImageData(im,0,0);
  return c;
}
function linen(){
  const c=surface(600);
  const threads=Float32Array.from({length:1200},()=>rand()**4);
  pixels(c,data=>{
    for(let y=0,i=0;y<600;y++)for(let x=0;x<600;x++,i+=4){
      const v = ((x%3===0)?10:0)+((y%3===0)?9:0)
       + (((x/3|0)+(y/3|0))%2 ? threads[x]*18 : threads[y+600]*20)
       + (rand()-.66)*27;
      data[i]=255-v; data[i+1]=255-v*1.05;data[i+2]=254-v*1.17;data[i+3]=255;
    }
  });
  const g=c.getContext('2d');
  for (let i=0;i<450;i++){
    g.fillStyle=rand()>.6?'#816c4a12':'#ffffff99';
    const len=rand()**3*50+1;
    g.fillRect(rand()*600,rand()*600,i%2?len:1,i%2?1:len);
  }
  const cloth=document.getElementById('weave');
  cloth.style.backgroundImage='url('+c.toDataURL()+')';
  cloth.style.backgroundSize=devicePixelRatio>1?'370px':'600px';
}
const field = new Float32Array(1024*1024);
function makeField(){
  for(let step=128;step>=1;step>>=1){
    const N=1024/step;
    const r=Float32Array.from({length:N*N},()=> (rand()-.5)*2*(step/128)**.52);
    for(let y=0,k=0;y<1024;y++){
      let row=(y/step|0)*N,next=(row+N)%r.length;
      let t=(y%step)/step;
      t=t*t*(3-2*t);
      for(let x=0;x<1024;x++,k++){
        let a=x/step|0,b=(a+1)%N,u=(x%step)/step;
        u=u*u*(3-2*u);
        field[k]+=(r[row+a]*(1-u)+r[row+b]*u)*(1-t)+(r[next+a]*(1-u)+r[next+b]*u)*t;
      }
    }
  }
}
function n(x,y){return field[((y&1023)<<10)+(x&1023)]}
function clamp(v){return v<0?0:v>1?1:v}
function swatch(index){
  const c=surface(144),d=dyes[index],offset=index*179;
  return pixels(c,data=>{
    for(let y=0,k=0;y<144;y++)for(let x=0;x<144;x++,k+=4){
      const u=x*3+offset,v=y*3+offset;
      const dist=Math.hypot(x-72,y-72)+3*n(u,v)+rand()*1.7;
      const t=.91+.11*n(v,u)+.15*(rand()-.5);
      data[k]=d[1]*t;data[k+1]=d[2]*t;data[k+2]=d[3]*t;
      data[k+3]=clamp((54-dist)/3)*(241+15*n(u+50,v+80));
    }
  });
}
