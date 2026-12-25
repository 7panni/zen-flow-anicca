'use strict';
// Calibrated for an illustration on ivory cloth, not physical dye recipes.
// The quadratic terms bend the mixture toward green, plum and burnt orange.
const pigmentRGB=[
  [17,70,126],[185,49,44],[255,177,17],[69,121,90],[115,66,124]
];
const bends=[
  [-377,19,31],  // indigo + gardenia
  [-7,-58,120],  // indigo + madder
  [45,-77,-32],  // madder + gardenia
  [-54,29,-11],[-33,-51,-32]
];
const loss=[1,1.17,1.65,1.1,1.22];
const floorMass=.066,limitMass=2,fadeRate=Math.log(1+limitMass/floorMass);
function density(size){
  return [new Float32Array(size*4),new Float32Array(size*4)];
}
// A shallow opening slope holds colour, then accelerating exposure lets it
// disappear. Age is local and moves with pigment, even through a duration change.
function exposure(t){return t*(.056+.944*t*t)}
function absorb(image,offset,p,q,grain,k=offset){
  const m=p[k]+p[k+1]+p[k+2]+p[k+3]+q[k];
  if(m<.001){image[offset]=image[offset+1]=image[offset+2]=255;return}
  const b=p[k]/m,r=p[k+1]/m,y=p[k+2]/m,g=p[k+3]/m,v=q[k]/m;
  const t=m*grain,opacity=1-Math.exp(-2.45*t),depth=1.07-.19*Math.min(1,t*.72);
  for(let c=0;c<3;c++){
    const a=b*pigmentRGB[0][c]+r*pigmentRGB[1][c]+y*pigmentRGB[2][c]+g*pigmentRGB[3][c]+v*pigmentRGB[4][c]
      +b*y*bends[0][c]+b*r*bends[1][c]+r*y*bends[2][c]+b*g*bends[3][c]+y*v*bends[4][c];
    image[offset+c]=255+(a*depth-255)*opacity;
  }
}
// The introduction is already dissolved in the same five channels as user ink.
// Inverse-warp a few pigment pools through eddies, preserving delicate folds.
function seed(w,h){
  const [p,q]=density(w*h);
  const narrow=h>w*1.18;
  const side=Math.min(w*(narrow?1.12:.93),h*(narrow ? .94:1.24));
  const eddies=[
    [-.156,.028,.106,4.8],[-.268,.047,.06,-3.9],[-.043,-.027,.097,-4],
    [.105,-.09,.082,4.8],[.186,-.115,.061,-3],[.217,.041,.092,-3.5],
    [-.007,.078,.093,4.8],[-.115,.137,.052,-3.6],[.316,.012,.047,3],
    [.09,.035,.054,-3.7],[-.21,-.076,.046,-4]
  ];
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
    let u=(x-w*.5)/side,v=(y-h*(narrow ? .482:.411))/side;
    if(Math.abs(u)>.47||Math.abs(v)>.313)continue;
    const X=u*1630,Y=v*1630;
    u+=.009*n(X+423,Y);v+=.008*n(X,Y+329);
    for(const [cx,cy,size,swirl] of eddies){
      const dx=u-cx,dy=v-cy,d=(dx*dx+dy*dy)/(size*size);
      if(d>5)continue;
      const angle=swirl*Math.exp(-d),cs=Math.cos(angle),sn=Math.sin(angle);
      u=cx+dx*cs-dy*sn;v=cy+dx*sn+dy*cs;
    }
    u+=.032*n(u*1360+661,v*1360)+.004*n(X*2,Y*2);
    v+=.028*n(u*1350,v*1350+50)+.004*n(X*2,Y*2+222);
    const pool=(x,y,w,h,s)=>{
      const dx=(u-x)/w,dy=(v-y-(u-x)*s)/h;
      const r=Math.sqrt(dx*dx+dy*dy);
      const peak=Math.max(0,1-r*.84);
      return peak**1.55+Math.max(0,1-17*Math.abs(r-.83))**2*.18+
          Math.max(0,1-45*Math.abs(r-.987))**2*.14;
    };
    const grain=1+.18*n(u*2300,v*2300)+.11*n(X*3,Y*3);
    p[k]=grain*(pool(-.153,.044,.211,.12,-.27)*1.85+pool(-.055,-.025,.23,.078,-.48)*.99
        +pool(.106,-.09,.147,.091,-.4)*.55+pool(-.21,.072,.102,.068,.32)*.4);
    p[k+2]=grain*(pool(.209,.054,.134,.089,-.43)*1.32+pool(.121,.091,.15,.056,-.13)*.53);
    p[k+1]=p[k+2]*.17;
    p[k+3]=grain*pool(.087,-.086,.15,.096,-.35)*.66;
  }
  return [p,q];
}
// Bilinear interpolation in normalized coordinates for resize and CPU transport.
// Inverse map from new pixel centres to the old canvas. Use one scale
// for both axes, swapping them when Android changes orientation.
function inkMap(W,H,w,h,angle=globalThis.screen?.orientation?.angle){
  const turn=(W>H)!==(w>h);
  const fit=Math.min(w/(turn?H:W),h/(turn?W:H));
  if(!turn)return [w/W/fit,0,0,h/H/fit];
  const sign=(angle===270?-1:1)*(w>h?1:-1);
  return [0,-sign*h/W/fit,sign*w/H/fit,0];
}
function sample(src,w,h,x,y,out,k,count){
  x=Math.max(0,Math.min(w-1.0001,x*w-.5));
  y=Math.max(0,Math.min(h-1.0001,y*h-.5));
  const i=x|0,j=y|0,fx=x-i,fy=y-j;
  for(let c=0,t=4*(i+j*w);c<count;c++,t++){
    const a=src[t]+fx*(src[t+4]-src[t]);
    const b=src[t+4*w]+fx*(src[t+4*w+4]-src[t+4*w]);
    out[k+c]=a+fy*(b-a);
  }
}
class CanvasBath {
  constructor(canvas){this.g=canvas.getContext('2d',{alpha:false})}
  resize(w,h,opening){
    const old=this.ink,W=this.w,H=this.h;
    if(w>h)this.wideAngle=globalThis.screen?.orientation?.angle;
    this.w=this.g.canvas.width=w;this.h=this.g.canvas.height=h;
    this.image=this.g.createImageData(w,h);
    this.image.data.fill(255);
    this.ink=opening?seed(w,h):density(w*h);
    this.next=density(w*h);
    if(old&&!opening){
      const [xx,xy,yx,yy]=inkMap(W,H,w,h,this.wideAngle);
      for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
        const u=(x+.5)/w-.5,v=(y+.5)/h-.5;
        const X=.5+xx*u+xy*v,Y=.5+yx*u+yy*v;
        if(X<0||X>=1||Y<0||Y>=1)continue;
        for(let a=0;a<2;a++)sample(old[a],W,H,X,Y,this.ink[a],k,4);
      }
    }
  }
  clear(){for(const a of this.ink)a.fill(0)}
  advance(flow,dt,age,quiet){
    const {w,h,ink,next}=this;
    const source=new Float32Array(8);

    for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
      const X=(x+.5)/w,Y=(y+.5)/h;
      sample(flow.a,flow.w,flow.h,X,Y,source,0,4);
      sample(flow.b,flow.w,flow.h,X,Y,source,4,4);
      const curl=quiet?0:dt*.002;
      const sx=X-source[0]+curl*n(x*8,y*8),sy=Y-source[1]+curl*n(x*8+111,y*8);
      sample(ink[0],w,h,sx,sy,next[0],k,4);
      sample(ink[1],w,h,sx,sy,next[1],k,4);
      const before=next[0][k]+next[0][k+1]+next[0][k+2]+next[0][k+3]+next[1][k];
      const prior=clamp(next[1][k+2]/Math.max(.00001,before)),time=clamp(prior+age);
      const fade=fadeRate*(exposure(time)-exposure(prior));
      let mass=0;
      for(let c=0;c<5;c++){
        const a=c<4?0:1,j=k+(c%4),wet=next[a][j];
        // High-frequency pigment diffuses into the neighbouring weave.
        let value=wet;
        if(x>0&&y>0&&x<w-1&&y<h-1){
          const f=ink[a];
          value+=Math.min(.17,dt*.63)*(.25*(f[j-4]+f[j+4]+f[j-4*w]+f[j+4*w])-wet);
        }
        const old=time>=1?0:Math.max(0,(value+floorMass)*Math.exp(-fade*loss[c])-floorMass);
        next[a][j]=Math.min(limitMass,old+source[2+c]);
        mass+=Math.min(old,next[a][j]);
      }
      next[1][k+2]=time*mass;
    }
    this.ink=next;this.next=ink;
  }
  show(){
    const {w,h,image,ink}=this;
    for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
      absorb(image.data,k,ink[0],ink[1],1+.125*n(x*10,y*10)+.045*n(x*53,y*53));
    }
    this.g.putImageData(image,0,0);
  }
}
