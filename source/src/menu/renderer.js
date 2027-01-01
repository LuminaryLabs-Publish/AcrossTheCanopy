import {cameraBasis,viewProjection} from '../providers/nexusgl-provider.js';
import {skyCache} from '../providers/sky-cache.js';
import {nativePipeline} from '../providers/native.js';
import {program} from '../providers/program.js';
import {sky,screen} from '../forest/sky.js';
import {makeConfig,nearestSite} from '../regions/atlas.js';
import {sunlight} from '../regions/skyline.js';
import {skyState,planet} from '../living/planet.js';
import {currentRecipe} from '../living/foundations.js';
import {streamCity} from '../city/stream.js';
import {flight} from './flight.js';

export function illustrate(canvas,scene,reduce){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL2 unavailable');
  const {profile:well,city,horizon}=scene.MenuLandscape;
  const config=makeConfig(well.world,currentRecipe),transmission=sunlight(config);
  const controls=new AbortController(),options={signal:controls.signal};
  let cityStream,raf,lost=false,paused=false,dirty=true,t=0,previous=0,turn=0,aim=0,approach=0;
  const packet={well,city,horizon,seconds:0,vy:0,origin:[0,0,0]};
  let air,vault,shadeMap,lastTile,pipeline,loc;
  function init(){
    cityStream=streamCity(gl,true);
    air=program(gl,screen,sky);
    vault=skyCache(gl,program,air);
    shadeMap=gl.createTexture();lastTile=null;
    const locations=new Map();
    loc=k=>{
      if(!locations.has(k))locations.set(k,gl.getUniformLocation(air,k));
      return locations.get(k);
    };
    gl.enable(gl.DEPTH_TEST);
  }
  function release(){
    cityStream.dispose();vault.dispose();pipeline?.dispose();pipeline=null;
    gl.deleteTexture(shadeMap);gl.deleteProgram(air);
  }
  function render(){
    const scale=Math.min(devicePixelRatio,3840/innerWidth,2160/innerHeight);
    const w=Math.max(1,Math.round(innerWidth*scale)),h=Math.max(1,Math.round(innerHeight*scale));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    if(pipeline&&(pipeline.info.width!==w||pipeline.info.height!==h)){
      pipeline.dispose();pipeline=null;
    }
    if(!pipeline&&gl.getExtension('EXT_color_buffer_float')){
      pipeline=nativePipeline(gl,program,{width:w,height:h,name:'menu'});
    }
    const cam=flight(scene,t,approach,reduce,w/h<1.15,turn);
    const elapsed=reduce?0:t;
    const vp=viewProjection(cam,w,h);
    for(let i=2;i<16;i+=4)vp[i]=vp[i]*2-vp[i+1];
    const {right,up,forward}=cameraBasis(cam),s=Math.tan(cam.fov*Math.PI/360);
    const basis=[...right.map(x=>x*s*w/h),...up.map(x=>x*s),...forward];
    const [x,y,z]=cam.position;
    const tile=transmission({x,y,z});
    const conditions=skyState(nearestSite(config,x,y,z),elapsed);
    const depth=Math.max(0,well.top-y);
    const light={center:[tile.x,tile.z,1+well.world%127],origin:packet.origin,
      cloudHeight:planet.climate.cloudHeight,conditions,daylight:Math.max(0,1-depth/planet.climate.sunLimit)};
    vault.update(packet,cam.position,elapsed);
    const jitter=pipeline?.begin(vp);
    gl.viewport(0,0,w,h);
    gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);
    gl.useProgram(air);
    gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,shadeMap);
    if(tile!==lastTile){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,tile.size,tile.size,0,gl.RED,gl.UNSIGNED_BYTE,tile.mask);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      lastTile=tile;
    }
    gl.uniform1i(loc('transmission'),9);
    gl.uniform1i(loc('grove'),6);
    gl.uniform3fv(loc('solarCenter'),light.center);
    gl.uniform3fv(loc('skyEye'),cam.position);
    gl.uniform4f(loc('atmosphere'),depth,conditions.humidity,.55,.4);
    gl.uniform4f(loc('weather'),conditions.cloud,0,.17,elapsed);
    gl.uniform4f(loc('pit'),well.x,well.z,well.radius,well.bottom);
    gl.uniform1f(loc('elevation'),y);
    gl.uniformMatrix3fv(loc('basis'),false,basis);
    vault.bind();gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
    const frame=cityStream.draw(packet,vp,cam.position,elapsed,{height:h,fov:cam.fov,hdr:!!pipeline,sky:light});
    pipeline?.present({vp,c:cam,basis,jitter,elapsed,sky:light,shadeMap,air:[1.5,.3,.5]});
    if(canvas.dataset.shot!==cam.stage){
      canvas.dataset.shot=cam.stage;
      canvas.dataset.instances=String(frame.instances);
      canvas.dataset.bands=String(frame.bands);
      canvas.dataset.format=pipeline?.info.format??'default';
      canvas.dataset.horizon=String(vault.faceSize);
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
    e.preventDefault();release();lost=true;canvas.dataset.status='lost';cancelAnimationFrame(raf);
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
      if(!lost)release();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}
