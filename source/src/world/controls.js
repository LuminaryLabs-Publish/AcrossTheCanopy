// Touch sources remain separate from keyboard state. A release affects one source.
export function gestures(root,canvas,jump,look,paused) {
  const down=new Map();
  const cancel=()=>{down.clear();root.querySelectorAll('.held').forEach(n=>n.classList.remove('held'));};
  function move(e) {
    const d=down.get(e.pointerId); if(!d||paused())return;
    const x=e.clientX-d.x,y=e.clientY-d.y;
    if(d.code==='look'){
      look(x,y);d.x+=x;d.y+=y;
    }
    if(d.code==='stick'){
      const size=Math.hypot(x,y);
      d.axes=size<9?[0,0]:[x/Math.max(size,32),-y/Math.max(size,32)];
      d.run=size>=46;
    }
  }
  function start(e) {
    if(paused()||e.button>0)return;
    const node=e.target.closest('[data-hold]')||(e.target===canvas&&canvas);
    if(!node)return;
    const code=node.dataset.hold||'look',r=node.getBoundingClientRect(),stick=code==='stick';
    if(code===' ')jump();
    node.classList.add('held');
    down.set(e.pointerId,{code,node,x:stick?r.x+r.width/2:e.clientX,y:stick?r.y+r.height/2:e.clientY});
    node.setPointerCapture(e.pointerId);
    move(e);
  }
  function up(e){
    const d=down.get(e.pointerId);
    if(d){down.delete(e.pointerId);d.node.classList.remove('held');}
  }
  root.addEventListener('pointerdown',start);
  root.addEventListener('pointermove',move);
  root.addEventListener('lostpointercapture',up);
  root.addEventListener('pointerup',up);
  return { cancel,held:k=>Array.from(down.values()).some(d=>d.code===k||(k==='shift'&&d.run)),axes:()=>Array.from(down.values()).find(d=>d.axes)?.axes||[0,0] };
}

export function settings(){
  const prefs={mute:false,ambient:true,effects:true,contrast:false,still:matchMedia('(prefers-reduced-motion:reduce)').matches,scale:false,fade:false,touch:navigator.maxTouchPoints>0};
  const apply=()=>{
    for(const [k,v] of Object.entries(prefs))document.documentElement.classList.toggle('lift-'+k,v);
  };
  try{
    const stored=JSON.parse(localStorage.getItem('atc-options'));
    for(const k in prefs)if(typeof stored?.[k]==='boolean')prefs[k]=stored[k];
  }catch{}
  apply();
  return {prefs,toggle(k){
    if(!Object.hasOwn(prefs,k))return;
    prefs[k]=!prefs[k];apply();
    try{localStorage.setItem('atc-options',JSON.stringify(prefs));}catch{}
  }};
}

// The engine owns cue descriptors. Web Audio renders original tones locally.
// Absolute airspeed drives pressure. Vertical air velocity colours the
// whistle separately so updrafts remain audible during level flight.
export function flightMix(p) {
  const clamp=n=>Math.min(1,Math.max(0,n));
  const pressure=clamp((p.airspeed-4)/35), lift=clamp(p.windY/12);
  const dive=p.gliding ? 1-p.wings : 0;
  const flutter=p.gliding ? clamp((11-p.airspeed)/6)*p.wings : 0;
  const braking=p.brace||0;
  return { frequency:240+840*pressure+430*lift+370*dive+170*braking,
    gain:(.032+.17*pressure+.038*lift+.044*braking)*(1+.25*flutter*Math.sin(38*p.elapsed)),
    resonance:.65+lift*.8+dive*.38 };
}
export function sound(prefs,notes){
  let ctx,air,gain,filter,nextBell=0,nextPop=0;
  // Opening the OS audio device can block the first gameplay key for
  // several frames. Build the silent graph during boot, but never start
  // playback or request a resume until an actual input arrives.
  let activated=false;
  function prepare(){
    if(ctx||!window.AudioContext)return;
    try{
      ctx=new window.AudioContext();
      const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
      const a=buffer.getChannelData(0);
      for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
      air=ctx.createBufferSource();air.buffer=buffer;air.loop=true;
      filter=ctx.createBiquadFilter();filter.type='bandpass';filter.frequency.value=280;
      gain=ctx.createGain();gain.gain.value=0;
      air.connect(filter).connect(gain).connect(ctx.destination);
    }catch{
      // A browser may require a gesture even for construction. A denied
      // device must never prevent the player from jumping.
      ctx?.close?.()?.catch(()=>{});
      ctx=null;
    }
  }
  function unlock(){
    prepare();
    if(!ctx)return;
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    if(!activated){
      air.start();
      activated=true;
    }
  }
  for(const type of ['keydown','pointerdown'])addEventListener(type,unlock,{capture:true});
  function hush(){if(ctx)gain.gain.setTargetAtTime(0,ctx.currentTime,.025);}
  function atmosphere(p){
    if(!activated)return;
    if(prefs.mute||!prefs.ambient||document.hidden)return hush();
    if(Number.isFinite(p.windY)){
      const mix=flightMix(p), t=ctx.currentTime;
      if(Number.isInteger(p.district)&&p.grounded&&t>=nextBell){
        const d=p.district, works=[1,6,8,10].includes(d);
        const o=ctx.createOscillator(),env=ctx.createGain();
        const root=[392,147,330,440,587,493,98,294,196,659,131,523,220,165][d];
        o.type=works?'triangle':'sine';
        o.frequency.setValueAtTime(root*(Math.floor(p.elapsed/4)%2?1.5:1),t);
        o.frequency.exponentialRampToValueAtTime(root*(works?.49:1.008),t+.2);
        env.gain.setValueAtTime(.0001,t);
        env.gain.exponentialRampToValueAtTime(works?.024:.014,t+.012);
        env.gain.exponentialRampToValueAtTime(.0001,t+(works?.23:1.35));
        o.connect(env).connect(ctx.destination);o.start(t);o.stop(t+1.4);
        nextBell=t+(works?.87:4.1)+.19*(d%3);
      }
      if(p.fire&&t>=nextPop&&prefs.effects){
        const src=ctx.createBufferSource(),tone=ctx.createBiquadFilter(),env=ctx.createGain();
        src.buffer=air.buffer;tone.type='bandpass';
        const pulse=Math.sin(p.elapsed*17)**2;
        tone.frequency.value=385+2200*pulse;
        env.gain.setValueAtTime(.055+.13*pulse,t);
        env.gain.exponentialRampToValueAtTime(.0001,t+.19);
        src.connect(tone).connect(env).connect(ctx.destination);src.start(t,pulse);src.stop(t+.21);
        nextPop=t+.046+.13*pulse;
      }
      const weather=Math.min(1,(p.rain??0)*.75+(p.windSpeed??0)*.025);
      filter.frequency.setTargetAtTime(mix.frequency+weather*780,t,.12);
      filter.Q.setTargetAtTime(mix.resonance,t,.12);
      gain.gain.setTargetAtTime(mix.gain+weather*.032+(p.fire?.058:0),t,.05);
      return;
    }
    filter.frequency.setTargetAtTime(p.gliding?(p.vy>0?940:545):205+p.y,ctx.currentTime,.2);
    gain.gain.setTargetAtTime((p.gliding?.108:.043)*(p.y<34?.32:1),ctx.currentTime,.15);
  }
  function cue(name){
    if(!activated||prefs.mute||!prefs.effects||document.hidden)return;
    // Brief filtered fabric bursts share the existing noise buffer.
    if(name==='fold'||name==='brake'||name==='spread'){
      const source=ctx.createBufferSource(), tone=ctx.createBiquadFilter(), env=ctx.createGain();
      const t=ctx.currentTime, opening=name==='spread';
      source.buffer=air.buffer;
      tone.type='bandpass';
      tone.frequency.setValueAtTime(opening?360:1900,t);
      tone.frequency.exponentialRampToValueAtTime(opening?2100:390,t+.16);
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(name==='brake'?.16:.24,t+.024);
      env.gain.exponentialRampToValueAtTime(.001,t+.26);
      source.connect(tone).connect(env).connect(ctx.destination);
      source.start(t);source.stop(t+.27);
      return;
    }
    notes[name].forEach((hz,i)=>{
      const o=ctx.createOscillator(),v=ctx.createGain(),t=ctx.currentTime+i*.089;
      o.type=hz<250?'triangle':'sine';
      o.frequency.setValueAtTime(hz,t);
      o.frequency.exponentialRampToValueAtTime(hz*(hz<250?.53:1.01),t+.11);
      v.gain.setValueAtTime(.001,t);v.gain.exponentialRampToValueAtTime(.095,t+.006);
      v.gain.exponentialRampToValueAtTime(.001,t+(hz<250?.078:.34));
      o.connect(v).connect(ctx.destination);o.start(t);o.stop(t+.36);
    });
  }
  return {prepare,hush,atmosphere,cue};
}
