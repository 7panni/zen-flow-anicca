'use strict';
// Low-resolution shallow current. Positions and velocities here are in grid cells,
// dye advection receives a displacement in normalized screen coordinates.
class Current {
  constructor(w,h) {
    this.w=w; this.h=h; this.s=Math.min(w,h);
    const cells=()=>new Float32Array(w*h);
    this.u=cells(); this.v=cells(); this.tmpU=cells(); this.tmpV=cells();
    this.div=cells(); this.curl=cells(); this.p=cells(); this.tmpP=cells();
    // A = displacement xy, indigo, madder. B = gardenia, mugwort, gromwell, wetness.
    this.a=new Float32Array(4*w*h);
    this.b=new Float32Array(4*w*h);
    this.blooms=[]; this.eddies=[]; this.travel=0;
  }
  reset(){
    for(const a of [this.a,this.b,this.u,this.v,this.tmpU,this.tmpV,this.p,this.tmpP,this.curl])a.fill(0);
    this.blooms.length=this.eddies.length=this.travel=0;
  }
  // Integrate a stroke by arc length, not by the device's pointer event rate.
  stroke(x0,y0,x1,y1,hue,kind,strength=1){
    const {s,w,h,u,v,a,b}=this;
    const wet=hue===5, start=kind==='tap', hold=kind==='hold';
    const dx=(x1-x0)*w,dy=(y1-y0)*h;
    const length=Math.hypot(dx,dy);
    const steps=Math.max(1,Math.ceil(length/(s*.01)));
    const phase=Math.random()*630;
    const brush=s*(start ? .042:hold ? .034:.03);
    const reach=s*(wet ? .076:.054);
    if(start||hold){
      if(this.blooms.length>=20)this.blooms.shift();
      this.blooms.push({x:x1*w,y:y1*h,t:0,angle:phase,spin:Math.random()<.5?-1:1,
        power:wet ? .06:hold ? .22:1});
      // Clear water twists an existing boundary; it never deposits pigment.
      if(wet){
        this.eddies.push({x:x1*w,y:y1*h,r:s*(hold ? .072:.111),
          spin:hold?4.8:11.2,t:0});
      }
      const count=wet?(hold?0:3):(hold?3:6);
      for(let i=0;i<count;i++){
        const theta=phase+i*6.283/count;
        const r=s*(.057+.042*Math.random());
        const size=s*(.019+.045*Math.random());
        this.eddies.push({x:x1*w+Math.cos(theta)*r,y:y1*h+Math.sin(theta)*r,r:size,
          spin:(i%2?-1:1)*(hold?3.2:wet?6:13.6),t:0});
      }
    }else if(length>0){
      // A brush moving through shallow water sheds a pair of counter-rotating wakes.
      this.travel+=length;
      const interval=s*.083;
      while(this.travel>=interval){
        this.travel-=interval;
        const t=Math.min(1,this.travel/length);
        for(const sign of [-1,1]){
          const r=(.022+Math.random()*.018)*s;
          this.eddies.push({x:x1*w-dx*t-dy*sign*r/length,y:y1*h-dy*t+dx*sign*r/length,
            r:r*(wet?1.5:1.1),spin:sign*(wet?8:5.2)*strength,t:0});
        }
      }
    }
    if(this.eddies.length>38)this.eddies.splice(0,this.eddies.length-38);
    if(wet&&length===0)return;
    const mass=hold ? .54:start?1.62:length/(steps*brush)*.69;
    const force=(wet?4.35:2.05)*strength/steps;
    const radius=reach*1.9;
    for(let j=1;j<=steps;j++){
      const cx=x0*w+dx*j/steps-.5,cy=y0*h+dy*j/steps-.5;
      const xLo=Math.max(0,Math.floor(cx-radius)),xHi=Math.min(w-1,cx+radius);
      const yLo=Math.max(0,Math.floor(cy-radius)),yHi=Math.min(h-1,cy+radius);
      for(let y=yLo;y<=yHi;y++)for(let x=xLo;x<=xHi;x++){
        const i=y*w+x,k=i*4;
        const r2=(x-cx)**2+(y-cy)**2;
        const push=Math.exp(-r2/(reach*reach));
        u[i]+=dx*force*push; v[i]+=dy*force*push;
        if(wet||r2>brush*brush*4.5)continue;
        // A few capillary bands at the edge of a droplet.
        const r=Math.sqrt(r2)/brush+.135*n(phase+24*x,phase+24*y);
        const center=Math.exp(-r*r*3.9);
        const fringe=.42*Math.exp(-150*(r-.86)**2)+.15*Math.exp(-98*(r-1.28)**2);
        const amount=mass*(center+fringe)*(.92+.35*n(phase+43*x,phase+43*y));
        if(hue<2)a[k+2+hue]+=amount;
        else b[k+hue-2]+=amount;
        b[k+3]+=amount;
      }
    }
  }
  // Backtrace the velocity, reinforce small eddies and remove excess divergence.
  solve(dt){
    let {w,h,u,v,tmpU:U,tmpV:V,curl,div,p,tmpP:q,s}=this;
    const drag=Math.exp(-1.47*dt);
    for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
      const X=Math.max(0,Math.min(w-1.001,x-u[i]*dt));
      const Y=Math.max(0,Math.min(h-1.001,y-v[i]*dt));
      const a=X|0,b=Y|0,j=b*w+a,m=X-a,n=Y-b;
      U[i]=drag*((1-n)*((1-m)*u[j]+m*u[j+1])+n*((1-m)*u[j+w]+m*u[j+w+1]));
      V[i]=drag*((1-n)*((1-m)*v[j]+m*v[j+1])+n*((1-m)*v[j+w]+m*v[j+w+1]));
    }
    for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
      curl[i]=.5*(V[i+1]-V[i-1]-U[i+w]+U[i-w]);
    }
    for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
      const gx=Math.abs(curl[i+1])-Math.abs(curl[i-1]);
      const gy=Math.abs(curl[i+w])-Math.abs(curl[i-w]);
      const spin=dt*3.65*curl[i]/Math.sqrt(.0001+gx*gx+gy*gy);
      U[i]+=gy*spin;V[i]-=gx*spin;
    }
    for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
      div[i]=(U[i+1]-U[i-1]+V[i+w]-V[i-w])*.5;
      p[i]*=.68;
    }
    for(let pass=0;pass<8;pass++){
      for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
        q[i]=.25*(p[i-1]+p[i+1]+p[i-w]+p[i+w]-div[i]);
      }
      const old=p;p=q;q=old;
    }
    for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
      const vx=U[i]-.5*(p[i+1]-p[i-1]),vy=V[i]-.5*(p[i+w]-p[i-w]);
      const limit=Math.min(1,s*.84/Math.sqrt(.0001+vx*vx+vy*vy));
      u[i]=vx*limit; v[i]=vy*limit;
    }
  }
  vortex(cx,cy,r,omega){
    const {w,h,u,v}=this;
    for(let y=Math.max(1,Math.floor(cy-r*2));y<Math.min(cy+r*2,h-1);y++){
      for(let x=Math.max(1,Math.floor(cx-r*2));x<Math.min(cx+r*2,w-1);x++){
        const i=y*w+x,dx=x-cx,dy=y-cy;
        const t=omega*Math.exp(-(dx*dx+dy*dy)/(r*r));
        u[i]-=dy*t; v[i]+=dx*t;
      }
    }
  }
  step(dt,quiet){
    const {s,w,h,a,u,v}=this;
    const amount=quiet ? .13:1;
    for(const drop of this.blooms){
      const {x,y,t,angle,power,spin}=drop;
      const R=s*(.036+.095*(1-Math.exp(-t*2.9)));
      drop.radius=R;
      for(let i=0;i<7;i++){
        const theta=angle+6.283*i/7+.2*Math.sin(i*7.5+angle)+t*.5*spin;
        const r=R*(.9+.28*Math.sin(i*24+angle));
        const size=s*(.022+.013*(1+Math.cos(angle+13*i)));
        this.vortex(x+r*Math.cos(theta),y+r*Math.sin(theta),size,
          (i%2?-1:1)*spin*power*dt*22*Math.exp(-2*t)*amount);
      }
      this.vortex(x,y,s*.1,spin*power*dt*6*Math.exp(-1.8*t)*amount);
    }
    this.solve(dt);
    for(let i=0;i<u.length;i++){
      a[i*4]=dt*u[i]/w;a[i*4+1]=dt*v[i]/h;
    }
    // The first front displaces water as a drop lands; project only the
    // persistent motion, otherwise the pressure solve would cancel the bloom.
    for(const drop of this.blooms){
      const {x:cx,y:cy,t,radius:r,power,angle}=drop;
      const speed=power*dt*4.85*Math.exp(-3.3*t)*(quiet ? .55:1);
      for(let y=Math.max(0,Math.floor(cy-r*2));y<Math.min(h,cy+r*2);y++){
        for(let x=Math.max(0,Math.floor(cx-r*2));x<Math.min(w,cx+r*2);x++){
          const k=(y*w+x)*4,dx=x+.5-cx,dy=y+.5-cy;
          const wave=speed*Math.exp(-.65*(dx*dx+dy*dy)/(r*r))*(1+.33*n(x*19+angle,y*19));
          a[k]+=wave*dx/w;a[k+1]+=wave*dy/h;
        }
      }
      drop.t+=dt;
    }
    // Preserve sub-grid rotation lost to velocity interpolation. A localized
    // azimuthal field is divergence-free, and its angular speed falls off with time.
    for(const eddy of this.eddies){
      const {x:cx,y:cy,r,spin,t}=eddy;
      const rate=spin*dt*(quiet ? .27:1)*Math.exp(-1.37*t);
      for(let y=Math.max(0,Math.floor(cy-r*2));y<Math.min(h,cy+r*2);y++){
        for(let x=Math.max(0,Math.floor(cx-r*2));x<Math.min(w,cx+r*2);x++){
          const i=y*w+x,dx=x+.5-cx,dy=y+.5-cy;
          const amp=rate*Math.exp(-(dx*dx+dy*dy)/(r*r));
          a[i*4]-=amp*dy/w; a[i*4+1]+=amp*dx/h;
        }
      }
      eddy.t+=dt;
    }
    // Keep even the fastest gesture from evacuating the centre of a fresh mark.
    const max=s*dt*(quiet ? .26:.75);
    for(let i=0;i<a.length;i+=4){
      const x=a[i]*w,y=a[i+1]*h;
      const fraction=max/Math.sqrt(x*x+y*y+max*max);
      a[i]*=fraction; a[i+1]*=fraction;
    }
    this.eddies=this.eddies.filter(eddy=>eddy.t<2.5);
    this.blooms=this.blooms.filter(drop=>drop.t<1.6);
  }
  consume(){
    this.a.fill(0);this.b.fill(0);
  }
}
