'use strict';
// All pigment textures use top-left coordinates; flip only at the final display.
class GlassBath {
  constructor(canvas){
    const gl=this.gl=canvas.getContext('webgl2',{
      alpha:false, antialias:false, depth:false, stencil:false, preserveDrawingBuffer:false
    });
    if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw Error('Float targets unavailable');
    const vec=(c)=>'vec3('+c.map(k=>k.toFixed(1)).join(',')+')';
    const floor=floorMass.toFixed(5);
    this.move=this.program(`
      uniform sampler2D P,Q,A,B,grain;
      uniform float stepTime,age,drift;
      uniform vec2 texel;
      layout(location=0) out vec4 newP;
      layout(location=1) out vec4 newQ;

      float exposure(float t){return t*(.056+.944*t*t);}
      // Advect along the flow, carrying edges with it. Let quieter pigment bleed.
      vec4 carry(sampler2D dye,vec2 from,vec2 pixel,float blur){
        vec4 center=texture(dye,from);
        vec4 sides=texture(dye,from+vec2(pixel.x,0))+texture(dye,from-vec2(pixel.x,0));
        vec4 ends=texture(dye,from+vec2(0,pixel.y))+texture(dye,from-vec2(0,pixel.y));
        // Compensate the bilinear interpolation loss within the donor cell's
        // range. The limiter prevents generating new pigment at steep fronts.
        vec2 t=fract(from/pixel-.5);
        vec2 k=t*(1.-t)*.46;
        vec4 detail=center-k.x*(sides-2.*center)-k.y*(ends-2.*center);
        vec2 corner=from-t*pixel;
        vec4 a=texture(dye,corner),b=texture(dye,corner+pixel);
        vec4 c=texture(dye,corner+vec2(pixel.x,0)),d=texture(dye,corner+vec2(0,pixel.y));
        vec4 sharp=clamp(detail,min(min(a,b),min(c,d)),max(max(a,b),max(c,d)));
        return mix(sharp,.25*(sides+ends),blur);
      }
      void main(){
        vec4 f=texture(A,uv), g=texture(B,uv);
        vec2 d=texture(A,uv-f.xy*.42).xy;
        vec2 here=uv/texel;
        vec2 fiber=texture(grain,here/475.).xy-.5;
        vec2 from=uv-d+fiber*texel*stepTime*7.*drift;
        float fresh=texture(Q,from).g;
        float spread=clamp(stepTime*(2.4-2.17*min(1.,fresh)),0.,.38);
        vec4 p=carry(P,from,texel,spread);
        vec4 q=carry(Q,from,texel,spread);
        vec4 rates=vec4(${loss.slice(0,4).map(k=>k.toFixed(2))});
        // Exponential plus linear loss gives a finite lifetime even for deeply dyed areas.
        vec4 dep=vec4(f.zw,g.xy);
        float mass=dot(p,vec4(1.))+q.r;
        float previous=clamp((q.b+q.a)/max(.00001,mass),0.,1.);
        float t=min(1.,previous+age);
        float delta=(exposure(t)-exposure(previous))*${fadeRate.toFixed(6)};
        vec4 older=max(vec4(0.),(p+${floor})*exp(-delta*rates)-${floor});
        float oldV=max(0.,(q.r+${floor})*exp(-delta*${loss[4]})-${floor});
        if(t>=1.){older=vec4(0.);oldV=0.;}
        newP=min(older+dep,vec4(2.));
        float v=min(2.,oldV+g.z);
        // Keep a second half-float for the age remainder at 120 s / 60 fps.
        float weighted=t*(dot(older*newP/max(older+dep,vec4(.00001)),vec4(1.))
          +oldV*v/max(.00001,oldV+g.z));
        float high=unpackHalf2x16(packHalf2x16(vec2(weighted,0.))).x;
        newQ=vec4(v,min(1.,q.g*exp(-stepTime*.52)+g.w),high,weighted-high);
      }`);
    this.print=this.program(`
      uniform sampler2D P,Q,grain;
      uniform vec2 texel;
      out vec4 color;
      void main(){
        vec2 at=vec2(uv.x,1.-uv.y);
        vec2 pos=at/texel;
        vec3 threads=texture(grain,pos/320.).xyz-.5;
        vec3 fine=texture(grain,pos/135.).xyz-.5;
        vec2 focus=at+texel*(threads.xy*3.+fine.xy*1.3);
        vec4 p=texture(P,focus);
        float v=texture(Q,focus).r;
        float sum=dot(p,vec4(1.))+v;
        if(sum<.0002){color=vec4(1.);return;}
        p/=sum;v/=sum;
        vec3 tone=${vec(pigmentRGB[0])}*p.r+${vec(pigmentRGB[1])}*p.g+
          ${vec(pigmentRGB[2])}*p.b+${vec(pigmentRGB[3])}*p.a+${vec(pigmentRGB[4])}*v+
          ${vec(bends[0])}*p.r*p.b+${vec(bends[1])}*p.r*p.g+
          ${vec(bends[2])}*p.g*p.b+${vec(bends[3])}*p.r*p.a+${vec(bends[4])}*p.b*v;
        float m=sum*(1.+.55*threads.z+.32*fine.z);
        float depth=1.07-.19*min(1.,m*.72);
        color=vec4(mix(tone*depth/255.,vec3(1.),exp(-2.45*m)),1.);
      }`);
    this.copy=this.program(`
      uniform sampler2D P,Q;
      layout(location=0) out vec4 newP;
      layout(location=1) out vec4 newQ;
      uniform vec4 remap;
      void main(){
        vec2 d=uv-.5;
        vec2 src=.5+vec2(dot(remap.xy,d),dot(remap.zw,d));
        if(any(lessThan(src,vec2(0.)))||any(greaterThanEqual(src,vec2(1.)))){
          newP=vec4(0.);newQ=vec4(0.);return;
        }
        newP=texture(P,src);newQ=texture(Q,src);
      }`);
    const noise=new Uint8Array(512*512*4);
    for(let y=0,i=0;y<512;y++)for(let x=0;x<512;x++,i+=4){
      for(let c=0;c<3;c++){
        const u=x*2+153*c,v=y*2;
        noise[i+c]=255*clamp(.5+.155*n(u,v)+.137*n(u*4,v*4)+.16*n(u*14,v*14)+.16*(rand()-.5));
      }
    }
    this.grain=this.texture(512,512,noise,true);
  }
  program(source){
    const gl=this.gl,prog=gl.createProgram();
    const add=(type,code)=>{
      const s=gl.createShader(type);
      gl.shaderSource(s,'#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n'+code);
      gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog,s);gl.deleteShader(s);
    };
    add(gl.VERTEX_SHADER,`
      out vec2 uv;
      void main(){
        uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
        gl_Position=vec4(uv*2.-1.,0.,1.);
      }`);
    add(gl.FRAGMENT_SHADER,'in vec2 uv;\n'+source);
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    const loc={};
    for(const name of ['P','Q','A','B','grain','stepTime','age','drift','texel','remap']){
      loc[name]=gl.getUniformLocation(prog,name);
    }
    return {prog,loc};
  }
  texture(w,h,data=null,repeat=false){
    const gl=this.gl,t=gl.createTexture(),T=gl.TEXTURE_2D;
    gl.bindTexture(T,t);
    gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]){
      gl.texParameteri(T,wrap,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    }
    gl.texImage2D(T,0,repeat?gl.RGBA8:gl.RGBA16F,w,h,0,gl.RGBA,repeat?gl.UNSIGNED_BYTE:gl.FLOAT,data);
    return t;
  }
  pair(data=[null,null]){
    const gl=this.gl,fbo=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    const textures=data.map((d,i)=>{
      const t=this.texture(this.w,this.h,d);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0);
      return t;
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete pigment target');
    return {textures,fbo};
  }
  use({prog,loc},target,input){
    const gl=this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER,target?target.fbo:null);
    gl.viewport(0,0,target?this.w:gl.canvas.width,target?this.h:gl.canvas.height);
    gl.useProgram(prog);
    for(let i=0;i<2;i++){
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,input.textures[i]);
      gl.uniform1i(i===0?loc.P:loc.Q,i);
    }
    if(loc.grain){
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D,this.grain);
      gl.uniform1i(loc.grain,4);
      gl.uniform2f(loc.texel,1/this.w,1/this.h);
    }
  }
  resize(w,h,opening,flow,screenW,screenH){
    const gl=this.gl,old=this.ink,W=this.w,H=this.h;
    if(w>h)this.wideAngle=globalThis.screen?.orientation?.angle;
    gl.canvas.width=screenW;gl.canvas.height=screenH;
    this.w=w;this.h=h;
    const ink=this.pair(opening?seed(w,h):undefined);
    if(old&&!opening){
      this.use(this.copy,ink,old);
      gl.uniform4fv(this.copy.loc.remap,inkMap(W,H,w,h,this.wideAngle));
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    if(old){
      for(const pair of [old,this.next]){
        gl.deleteFramebuffer(pair.fbo);
        for(const t of pair.textures)gl.deleteTexture(t);
      }
      for(const t of this.source)gl.deleteTexture(t);
    }
    this.ink=ink;
    this.next=this.pair();
    this.source=[this.texture(flow.w,flow.h),this.texture(flow.w,flow.h)];
  }
  advance(flow,dt,age,quiet){
    const gl=this.gl,loc=this.move.loc;
    this.use(this.move,this.next,this.ink);
    for(let i=0;i<2;i++){
      gl.activeTexture(gl.TEXTURE2+i);
      gl.bindTexture(gl.TEXTURE_2D,this.source[i]);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,flow.w,flow.h,gl.RGBA,gl.FLOAT,i===0?flow.a:flow.b);
      gl.uniform1i(i===0?loc.A:loc.B,2+i);
    }
    gl.uniform1f(loc.stepTime,dt);
    gl.uniform1f(loc.age,age);
    gl.uniform1f(loc.drift,quiet?0:1);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const old=this.ink;this.ink=this.next;this.next=old;
  }
  show(){
    this.use(this.print,null,this.ink);
    this.gl.drawArrays(this.gl.TRIANGLES,0,3);
  }
  clear(){
    const gl=this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.ink.fbo);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
}
