'use strict';
// Ambient and gesture recordings have independent volume buses. Only decode
// the chosen ambience; a later selection supersedes an in-flight decode.
class Creek {
  constructor(){
    this.on=false;
    this.last=-1;
    this.index=2;
    this.serial=0;
    this.touched=new Set();
    this.cache=new Map();
  }
  setup(){
    const ctx=this.ctx=new (window.AudioContext||window.webkitAudioContext)();
    this.output=ctx.createGain();
    this.environment=ctx.createGain();
    this.output.gain.value=0;
    this.environment.gain.value=0;
    this.output.connect(ctx.destination);
    this.environment.connect(ctx.destination);
  }
  levels(){
    const a=Number(byId('ambVolume').value)/100,b=Number(byId('touchVolume').value)/100;
    return [this.on?a*.85:0,this.on?b*1.25:0];
  }
  volumes(){
    if(!this.ctx)return;
    const [ambient,touch]=this.levels();
    this.environment.gain.setTargetAtTime(ambient,this.ctx.currentTime,.09);
    this.output.gain.setTargetAtTime(touch,this.ctx.currentTime,.06);
  }
  decode(id){
    if(!this.cache.has(id)){
      const raw=id<3?recordings[id]:ambience[id-3];
      const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
      this.cache.set(id,this.ctx.decodeAudioData(bytes.buffer).catch(e=>{this.cache.delete(id);throw e}));
    }
    return this.cache.get(id);
  }
  loop(buffer,level,rate,dest){
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
    source.buffer=buffer;
    source.playbackRate.value=rate;
    source.loop=true;
    gain.gain.value=level;
    source.connect(gain).connect(dest);
    source.start();
    return {source,gain};
  }
  async select(index){
    const request=++this.serial;
    if(index===this.index)return true;
    if(index!==2){
      if(!this.ctx)this.setup();
      const ctx=this.ctx;
      if(ctx.state!=='running')await ctx.resume();
      const [current,splash,drops]=await Promise.all([this.decode([0,3][index]),this.decode(1),this.decode(2)]);
      if(request!==this.serial)return false;
      this.drops=drops;
      if(!this.near){
        const filter=this.filter=ctx.createBiquadFilter();
        filter.frequency.value=2000;
        filter.connect(this.output);
        this.near=this.loop(splash,0,.87,filter);
      }
      const next=this.loop(current,0,1,this.environment);
      this.endTrack();
      next.gain.gain.setTargetAtTime([.87,1.04][index],ctx.currentTime,.34);
      this.far=next;
    }else{
      this.endTrack();
      this.rest();
      if(this.near){
        this.near.source.stop(this.ctx.currentTime+.65);
        this.near=null;
      }
    }
    this.index=index;
    this.on=index!==2;
    this.volumes();
    return true;
  }
  endTrack(){
    if(!this.far)return;
    const now=this.ctx.currentTime;
    this.far.gain.gain.setTargetAtTime(0,now,.32);
    this.far.source.stop(now+2);
    this.far=null;
  }
  contact(id,x,water,fabric){
    if(!this.on)return;
    const ctx=this.ctx,t=ctx.currentTime;
    this.touched.add(id);
    if(t-(this.previous??-1)>.09){
      this.previous=t;
      const index=(this.last+1+Math.floor(Math.random()*5))%6;
      this.last=index;
      const drop=ctx.createBufferSource(),g=ctx.createGain();
      drop.buffer=this.drops;
      drop.playbackRate.value=(.93+Math.random()*.11)*(fabric ? .87:1);
      const level=(water ? .65:fabric ? .33:.51)*(.86+Math.random()*.14);
      g.gain.setValueAtTime(0,t);
      g.gain.linearRampToValueAtTime(level,t+.018);
      g.gain.setTargetAtTime(0,t+.12,.078);
      const filter=ctx.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=fabric?2150:4000;
      drop.connect(filter).connect(g);
      if(ctx.createStereoPanner){
        const pan=ctx.createStereoPanner();pan.pan.value=(x-.5)*.72;
        g.connect(pan).connect(this.output);
      }else g.connect(this.output);
      drop.start(t,index*.5,.47);
    }
    this.motion(0,fabric);
  }
  motion(speed,fabric){
    if(!this.on||!this.touched.size)return;
    const t=this.ctx.currentTime,v=Math.min(1,Math.sqrt(speed*.55));
    const g=this.near.gain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime((.28+1.05*v)*(fabric ? .62:1),t,v ? .042:.23);
    g.setTargetAtTime(fabric ? .17:.3,t+.14,.14);
    this.near.source.playbackRate.setTargetAtTime(.72+.4*v,t,.1);
    this.filter.frequency.setTargetAtTime((fabric?1300:1950)+v*3200,t,.08);
  }
  rest(id){
    if(id===undefined)this.touched.clear();
    else this.touched.delete(id);
    if(this.touched.size||!this.near)return;
    const now=this.ctx.currentTime;
    this.near.gain.gain.cancelScheduledValues(now);
    this.near.gain.gain.setTargetAtTime(0,now,.15);
  }
  visibility(){
    if(!this.ctx||!this.on)return;
    if(document.hidden)this.ctx.suspend();
    else this.ctx.resume().catch(()=>{});
  }
}
