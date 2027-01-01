import {viewProjection} from '../providers/nexusgl-provider.js';
import {streamCity} from '../city/stream.js';
import {flight} from './flight.js';

export function illustrate(canvas,scene,reduce){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL2 unavailable');
  const {MenuLandscape:{profile:well,city},StorybookMaterials:paint}=scene;
  const controls=new AbortController(),options={signal:controls.signal};
  let cityStream,raf,lost=false,paused=false,dirty=true,t=0,previous=0,turn=0,aim=0,approach=0;
  const packet={well,city,seconds:0,vy:0,origin:[0,0,0]};
  function init(){
    cityStream=streamCity(gl,true);
    gl.enable(gl.DEPTH_TEST);
  }
  function render(){
    const scale=Math.min(devicePixelRatio,3840/innerWidth,2160/innerHeight);
    const w=Math.max(1,Math.round(innerWidth*scale)),h=Math.max(1,Math.round(innerHeight*scale));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h);
    const cam=flight(scene,t,approach,reduce,w/h<1.15,turn);
    const sun=Math.max(0,Math.min(1,(cam.position[1]-465)/220));
    const ink=parseInt(paint.mist.slice(1),16);
    gl.clearColor((ink>>16)/255+sun*.89,((ink>>8)&255)/255+sun*.59,(ink&255)/255+sun*.32,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const vp=viewProjection(cam,w,h);
    for(let i=2;i<16;i+=4)vp[i]=vp[i]*2-vp[i+1];
    const frame=cityStream.draw(packet,vp,cam.position,reduce?0:t);
    if(canvas.dataset.shot!==cam.stage){
      canvas.dataset.shot=cam.stage;
      canvas.dataset.instances=String(frame.instances);
      canvas.dataset.bands=String(frame.bands);
    }
  }
  function frame(now){
    const dt=previous?Math.max(0,Math.min(.08,(now-previous)*.001)):0;
    previous=now;
    if(!lost&&!paused&&!document.hidden){
      if(!reduce&&!approach){t+=dt;turn+=(aim-turn)*dt*2.5}
      if(dirty||!reduce){render();dirty=false}
    }
    if(!reduce&&!lost&&!paused&&!document.hidden)raf=requestAnimationFrame(frame);
  }
  function refresh(){
    cancelAnimationFrame(raf);dirty=true;previous=0;
    raf=requestAnimationFrame(frame);
  }
  addEventListener('pointermove',e=>{aim=e.clientX*2/innerWidth-1},options);
  addEventListener('resize',refresh,options);
  document.addEventListener('visibilitychange',refresh,options);
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();lost=true;canvas.dataset.status='lost';cancelAnimationFrame(raf);
  },options);
  canvas.addEventListener('webglcontextrestored',()=>{
    init();lost=false;canvas.dataset.status='ready';refresh();
  },options);
  init();frame(performance.now());canvas.dataset.status='ready';
  return {
    still(x){reduce=x;refresh()},
    approach(x){approach=x;dirty=true},
    pause(x){paused=x;refresh()},
    dispose(){
      controls.abort();cancelAnimationFrame(raf);
      cityStream.dispose();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}
