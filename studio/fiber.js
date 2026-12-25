'use strict';
// The eight packed fields describe indigo, madder, gardenia, mugwort,
// gromwell, mobile water, pigment age (mass-weighted) and a fresh wet front.
class Fiber {
  constructor(canvas){
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.level=1;this.fronts=[];
  }
  resize(w,h,opening){
    const old=this.data,W=this.w,H=this.h;
    if(old&&w===W&&h===H)return;
    this.fronts=[];
    if(w>h)this.wideAngle=globalThis.screen?.orientation?.angle;
    const [xx,xy,yx,yy]=inkMap(W||w,H||h,w,h,this.wideAngle);
    this.w=w;this.h=h;this.s=Math.min(w,h);
    this.ctx.canvas.width=w;this.ctx.canvas.height=h;
    this.data=new Float32Array(w*h*8);
    this.next=new Float32Array(this.data.length);
    this.warp=new Float32Array(w*h);
    this.weft=new Float32Array(w*h);
    // Only the unbound fraction can leave a thread. A new wet pass can lift it.
    this.mobility=new Float32Array(w*h);
    this.tooth=new Float32Array(w*h);
    this.image=this.ctx.createImageData(w,h);this.image.data.fill(255);
    const dice=randomSource(2211);
    const horiz=Float32Array.from({length:h},()=>.16+.8*dice()**1.8);
    const vert=Float32Array.from({length:w},()=>.15+.84*dice()**1.5);
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      this.warp[i]=clamp(vert[x]*.8+.08+.26*n(x*83,y*4));
      this.weft[i]=clamp(horiz[y]*.8+.08+.24*n(x*4,y*81));
      this.tooth[i]=Math.max(.25,1+.21*n(x*9,y*9)+.21*(dice()-.5)+.12*(this.warp[i]+this.weft[i]-.95));
      if(old&&!opening){
        const u=(x+.5)/w-.5,v=(y+.5)/h-.5;
        const X=.5+xx*u+xy*v,Y=.5+yx*u+yy*v;
        if(X<0||X>=1||Y<0||Y>=1)continue;
        const j=Math.floor(Y*H)*W+Math.floor(X*W);
        for(let c=0;c<8;c++)this.data[i*8+c]=old[j*8+c];
      }
    }
    if(opening)this.dawn();
  }
  // A small sample of layered, resist-dyed cloth, deliberately made of pigment.
  dawn(){
    const {w,h,s,data}=this,portrait=h>w*1.2;
    const side=Math.min(w*(portrait?1.04:.90),h*1.085);
    const cy=portrait ? .486:.439;
    const pools=[
      [-.15,.045,.222,.122,-.36,0,.83],[-.22,.061,.108,.096,.16,0,.82],
      [-.12,.11,.13,.075,-.12,0,.36],[.02,-.026,.191,.094,-.32,0,.48],
      [.068,-.068,.156,.106,-.15,3,.66],[.173,-.104,.103,.07,-.2,3,.52],
      [.161,.043,.145,.089,-.07,2,.7],[.245,.022,.116,.084,-.38,2,.81],
      [.245,.022,.116,.084,-.38,1,.14],[.318,-.005,.061,.046,.3,1,.14]
    ];
    for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j++){
      const a=(x-w*.5)/side,b=(y-h*cy)/side;
      if(Math.abs(a)>.6||Math.abs(b)>.4)continue;
      const f=a*1800,g=b*1800,k=j*8;
      const u=a+.037*n(f*.8,g*.8)+.009*n(f*2,g*2)+.008*n(f*.46,g*29);
      const v=b+.037*n(f*.9+231,g*.8-353)+.009*n(f*2+41,g*2)+.009*n(f*26,g*.28);
      for(let l=0;l<pools.length;l++){
        const [cx,cy,r,h,slope,dye,strength]=pools[l];
        const dx=u-cx,dy=v-cy-slope*dx;
        const dist=Math.sqrt(dx*dx/(r*r)+dy*dy/(h*h));
        if(dist>1.6)continue;
        const d=1-dist+.24*n(f+116*l,g+82*l)+.05*n(f*4,g*4);
        const edge=Math.max(0,1-Math.abs(d+.06)*15);
        const layers=.3*clamp((d+.24)*3)+.4*clamp(d*9)+.32*clamp((d-.39)*4)+.37*edge;
        const resist=clamp(.9+.46*n(f+l*109,g+47*l)+.12*n(f*3,g*3));
        data[k+dye]+=.61*strength*layers*resist*(.91+.29*n(f*1.7,g*1.7));
        data[k+5]=Math.max(data[k+5],.33*clamp((d+.37)*4));
      }
    }
    const dice=randomSource(1236);
    for(const [u,v,dye] of [[-.32,-.045,0],[-.125,.206,0],[.017,-.192,3],[.31,.116,2]]){
      for(let i=0;i<19;i++){
        const x=w*.5+side*(u+.14*(dice()-.5)),y=h*cy+side*(v+.105*(dice()-.5));
        this.dab(x,y,Math.max(.85,side*(.002+.009*dice()**6)),dye,dice());
      }
    }
  }
  dab(cx,cy,r,hue,amount){
    const {data,w,h,level}=this,water=hue===5;
    const R=2.2*r+3;
    for(let y=Math.max(0,Math.floor(cy-R));y<Math.min(h,cy+R);y++){
      for(let x=Math.max(0,Math.floor(cx-R));x<Math.min(w,cx+R);x++){
        const i=y*w+x,k=i*8;
        const soaked=clamp(.35*level+.8*data[k+5]);
        const dx=(x+.5-cx)/(r*(.87+.29*soaked)),dy=(y+.5-cy)/(r*(1+.34*soaked));
        const d=Math.sqrt(dx*dx+dy*dy)+.21*n(x*11,y*11)+.13*n(x*4,y*73)+.09*n(x*56,y*2);
        const wet=clamp(1.52-d*.92)*amount;
        if(wet<=0)continue;
        data[k+5]=Math.min(1.3,data[k+5]+wet*(water?1.55:.63));
        data[k+7]=Math.min(1,data[k+7]+wet*.9);
        if(water)continue;
        const front=.15*Math.max(0,1-Math.abs(d-.9)*6);
        const dose=amount*(clamp(1.23-1.22*d)*(.94-.24*soaked)+front+.16*clamp(1.25-d))*this.tooth[i];
        data[k+hue]=Math.min(2.4,data[k+hue]+dose);
      }
    }
  }
  // Each newly wet thread has its own travel time. Arrivals are bucketed
  // once per drop. This keeps motion proportional to elapsed time on slow phones.
  wick(x,y,r,hue,scale){
    const {data,w,h,level,warp,weft}=this,water=hue===5;
    const radius=Math.max(3,r*(1.35+level*.19));
    const span=2.85*radius;
    const buckets=Array.from({length:52},()=>[]);
    const salt=Math.random()*670;
    for(let v=Math.max(0,Math.floor(y-span));v<Math.min(h,y+span);v++){
      for(let u=Math.max(0,Math.floor(x-span));u<Math.min(w,x+span);u++){
        const index=v*w+u,k=index*8;
        const damp=clamp(.16*level+.96*data[k+5]);
        const dx=(u+.5-x)/radius,dy=(v+.5-y)/radius;
        const slubX=.92+weft[index]**4*.39,slubY=1+warp[index]**4*.44;
        const d=Math.sqrt((dx/slubX)**2+(dy/slubY)**2);
        if(d>2.4)continue;
        const vein=.19*n(u*5+salt,v*5)+.086*n(u*14,v*14+salt)+.028*n(u*77,v*77);
        const advance=Math.max(0,d*(1+vein)/(.91+.69*damp));
        if(advance>1.52)continue;
        const arrival=clamp((advance-.10)*.72/(.89+.32*damp));
        const delay=Math.floor(51*arrival*arrival);
        const base=.25*clamp(1.25-advance)+.057;
        const line=.29*Math.max(0,1-9*Math.abs(advance-.96));
        const resist=clamp(.82+.53*n(u*5+salt+60,v*5-19));
        const dose=scale*(base+line)*this.tooth[index]*(1-.44*damp)*clamp((1.17-advance)*7)*(.37+.83*resist);
        const waterLoad=clamp((1.33-advance)*1.85)*scale;
        buckets[delay].push(k,dose,waterLoad);
      }
    }
    this.fronts.push({buckets,clock:0,start:0,hue,water});
    if(this.fronts.length>16)this.fronts.shift();
  }
  feed(dt){
    for(const front of this.fronts){
      front.clock+=dt;
      const end=Math.min(52,1+Math.floor(front.clock*16));
      for(;front.start<end;front.start++){
        const batch=front.buckets[front.start];
        for(let i=0;i<batch.length;i+=3){
          const k=batch[i],wet=batch[i+2];
          this.data[k+5]=Math.min(1.3,this.data[k+5]+wet*(front.water?1.28:.45));
          this.data[k+7]=Math.min(1,this.data[k+7]+wet*.7);
          if(!front.water){
            const j=k+front.hue;
            this.data[j]=Math.min(2.4,this.data[j]+batch[i+1]);
          }
        }
      }
    }
    this.fronts=this.fronts.filter(f=>f.start<52);
  }
  stroke(x0,y0,x1,y1,hue,kind,speed=0){
    const {s,w,h}=this;
    const wet=hue===5;
    const radius=s*(wet ? .074:kind==='move'?(.036-.019*Math.min(1,speed)):.048);
    if(kind==='tap'){
      this.wick(x1*w,y1*h,radius,hue,1);
      this.dab(x1*w,y1*h,radius*.76,hue,.84);
      return;
    }
    const length=Math.hypot(w*(x1-x0),h*(y1-y0));
    const count=Math.max(1,Math.ceil(length/(radius*.43)));
    const dose=kind==='move'?length/(count*radius)*(.86-.38*Math.min(1,speed)):.36;
    for(let i=1;i<=count;i++){
      this.dab((x0+(x1-x0)*i/count)*w,(y0+(y1-y0)*i/count)*h,radius,hue,dose);
    }
  }
  clear(){this.fronts=[];this.data.fill(0);this.next.fill(0);this.mobility.fill(0)}
  // Anisotropic transport. Each yarn carries a short front and a longer wick.
  // Water can move beyond the pigment. The absorbed fraction stays as the cloth dries.
  advance(dt,age){
    const {w,h,data:a,next:b,warp,weft,tooth,level}=this;
    if(this.fronts.length)this.feed(dt);
    const tick=Math.min(1.15,dt*30);
    const evaporation=dt*(.034-.008*level)+age*.83;
    // Calculate the mobile part from the wetness BEFORE moving pigment.
    // When water recedes the low saturation at the margin traps a darker seam.
    const free=this.mobility, span=level===2?4:3;
    for(let j=0,k=0;j<free.length;j++,k+=8){
      const water=a[k+5], pulse=a[k+7];
      if(water<=.001){free[j]=0;continue}
      // Slow transport abruptly at the last wet margin. Thicker threads
      // bind colour sooner, so the tide mark breaks into individual fibres.
      const margin=.115+.07*tooth[j]-.032*level;
      const saturation=clamp((water-margin)*3.65);
      const lift=clamp(.34+level*.18+.54*pulse+.47*water);
      free[j]=Math.min(.244,tick*(.115+.045*level)*saturation*lift*(1.16-.31*tooth[j]));
    }
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      const k=i*8;
      const left=x?k-8:k,right=x<w-1?k+8:k;
      const top=y?k-w*8:k,down=y<h-1?k+w*8:k;
      const wet=a[k+5],fresh=a[k+7];
      if(wet===0&&a[k]+a[k+1]+a[k+2]+a[k+3]+a[k+4]+fresh===0&&
        a[left+5]+a[right+5]+a[top+5]+a[down+5]<.001&&
        !(x>=span&&free[i-span]||x<w-span&&free[i+span]||
          y>=span&&free[i-w*span]||y<h-span&&free[i+w*span])){
        if(b[k+5]+b[k]+b[k+1]+b[k+2]+b[k+3]+b[k+4]+b[k+7]!==0)b.fill(0,k,k+8);
        continue;
      }
      const horizontal=.24+.76*weft[i],vertical=.20+.80*warp[i];
      const waterX=a[left+5]+a[right+5],waterY=a[top+5]+a[down+5];
      const step=span;
      const l=x>=step?k-8*step:left,r=x<w-step?k+8*step:right;
      const t=y>=step?k-8*w*step:top,d=y<h-step?k+8*w*step:down;
      const edgeX=(a[l+5]+a[r+5])*.5,edgeY=(a[t+5]+a[d+5])*.5;
      const dw=.17*(horizontal*(waterX-2*wet)+vertical*(waterY-2*wet))+
        .114*(weft[i]*(edgeX-wet)+warp[i]*(edgeY-wet));
      b[k+5]=Math.max(0,wet+tick*dw-evaporation*(.58+.42*tooth[i]));
      b[k+7]=Math.max(0,fresh-dt*.36);
      // Pairwise exchange uses the same conductance in either direction.
      // Long hops follow continuous yarns, short hops cross neighbouring threads.
      const reach=.55+.072*level;
      const hx=.5*(1-reach), hy=.48*(1-reach);
      const xl=x?hx*(horizontal+.24+.76*weft[i-1]):0;
      const xr=x<w-1?hx*(horizontal+.24+.76*weft[i+1]):0;
      const yt=y?hy*(vertical+.20+.8*warp[i-w]):0;
      const yd=y<h-1?hy*(vertical+.20+.8*warp[i+w]):0;
      const wx=reach*.48,wy=reach*.5;
      const pl=x>=step?wx*(weft[i]+weft[l>>3]):0;
      const pr=x<w-step?wx*(weft[i]+weft[r>>3]):0;
      const pt=y>=step?wy*(warp[i]+warp[t>>3]):0;
      const pd=y<h-step?wy*(warp[i]+warp[d>>3]):0;
      const center=1-(xl+xr+yt+yd+pl+pr+pt+pd)*free[i];
      const X0=xl*free[left>>3],X1=xr*free[right>>3],Y0=yt*free[top>>3],Y1=yd*free[down>>3];
      const L=pl*free[l>>3],R=pr*free[r>>3],T=pt*free[t>>3],D=pd*free[d>>3];
      let total=0;
      for(let c=0;c<7;c++){
        if(c===5)continue;
        const amount=center*a[k+c]+X0*a[left+c]+X1*a[right+c]+Y0*a[top+c]+Y1*a[down+c]
          +L*a[l+c]+R*a[r+c]+T*a[t+c]+D*a[d+c];
        b[k+c]=amount;
        if(c<5)total+=amount;
      }
      if(total<.0001){b.fill(0,k,k+5);b[k+6]=0;continue}
      const prior=clamp(b[k+6]/total),time=clamp(prior+age);
      const fade=exposure(time)-exposure(prior);
      let mass=0;
      for(let c=0;c<5;c++){
        if(!b[k+c])continue;
        const value=Math.max(0,(b[k+c]+.032)*Math.exp(-fade*loss[c]*4.4)-.032);
        b[k+c]=time>=1?0:value;mass+=b[k+c];
      }
      b[k+6]=time*mass;
    }
    this.data=b;this.next=a;
  }
  show(){
    const {w,h,data:a,image,warp,weft,tooth,level}=this;
    const rgb=image.data,mix=new Float32Array(4),violet=new Float32Array(1);
    for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j++){
      const k=j*8,off=j*4;
      const wet=a[k+5],fresh=a[k+7];
      if(wet+a[k]+a[k+1]+a[k+2]+a[k+3]+a[k+4]===0){
        rgb[off]=rgb[off+1]=rgb[off+2]=255;continue;
      }
      const yarn=((x^y)&1)?warp[j]:weft[j];
      const grain=(.27+.73*tooth[j])*(.94+.27*yarn+.054*(warp[j]+weft[j]-.84));
      const light=(1.50+level*.10)*grain*(1-.12*fresh+.15*wet);
      for(let c=0;c<4;c++)mix[c]=a[k+c];
      violet[0]=a[k+4];
      // Use a shared optical model for every pigment, regardless of medium.
      absorb(rgb,off,mix,violet,light,0);
      if(wet>0){
        const capillary=clamp(wet*3.1)*(.68+.22*(warp[j]+weft[j]));
        const rim=Math.max(0,1-Math.abs(wet-.113)*8.7);
        const tint=capillary*(10+7*wet)+5*rim;
        const shine=clamp((fresh-.2)*1.6)*Math.max(0,grain-1)*21;
        rgb[off]+=shine-tint;
        rgb[off+1]+=shine-.8*tint;
        rgb[off+2]+=shine-.62*tint;
      }
    }
    this.ctx.putImageData(image,0,0);
  }
}
