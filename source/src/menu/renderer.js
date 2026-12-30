import {mesh,color} from './mesh.js';
import {paintLandscape} from './landscape.js';
import {paintVillage} from './village.js';
import {animate} from './animation.js';

// One static VBO, one small stream for articulated parts. Colours are artist
// chosen print tones in display space. No game buffers or simulation clock.
const vertex=`#version 300 es
layout(location=0) in vec3 p;
layout(location=1) in vec3 ink;
layout(location=2) in float kind;
uniform vec4 lens;
uniform vec4 camera;
uniform float time;
out vec3 pigment;
out vec3 place;
flat out float surface;
void main(){
  vec3 q=p;
  if(kind==1.){
    q.x+=.14*sin(time*1.7+p.y*.38+p.x*.23);
    q.y+=.07*sin(time*2.6+p.z*.71);
  }
  float d=dot(q.xz,vec2(-camera.y,camera.x));
  vec2 xy=vec2(dot(q.xz,camera.xy),dot(vec2(q.y,d),vec2(camera.z,-camera.w)));
  gl_Position=vec4((xy-lens.xy)*lens.zw,-(d*camera.z+q.y*camera.w)/550.,1.);
  pigment=ink;
  place=vec3(xy,q.z);
  surface=kind;
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 pigment;
in vec3 place;
flat in float surface;
uniform vec3 mist;
uniform vec3 paper;
uniform vec3 deep;
uniform float grain;
uniform float time;
out vec4 pixel;
float stipple(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
void main(){
  float sep=-place.z;
  float haze=smoothstep(4.,106.,sep);
  float sun=smoothstep(-14.,60.,place.y+6.*sin(place.x*.14));
  float ray=exp(-abs(place.x-14.-place.y*.29)*.044);
  vec3 fog=mix(vec3(.21,.57,.58),mist,clamp(.12+sun*.89+ray*.28,0.,1.));
  vec3 col=pigment;
  if(surface<0.)col=mix(col,paper,.24+.17*sin(2.*time+place.x));
  col=mix(col,deep,.4*smoothstep(14.,61.,place.z));
  col=mix(col,fog,.71*haze);
  float valley=smoothstep(-37.,35.,place.y);
  vec3 farInk=mix(vec3(.1,.315,.39),paper,valley);
  col=mix(col,farInk,.94*smoothstep(52.,183.,sep));
  col=mix(col,vec3(.07,.29,.30),.56*(1.-valley)*smoothstep(0.,62.,sep));
  col+=vec3(.12,.074,.024)*ray*(.1+sun+.43*haze);
  float streak=sin(place.x*.47-place.y*.19+sin(place.x*.1)+time*.12);
  col+=vec3(.028,.023,.016)*streak*sun;
  vec2 uv=gl_FragCoord.xy;
  float noise=stipple(uv)+.5*stipple(floor(uv*.5))-.75;
  float hatch=step(.84,fract((uv.x+uv.y*.55)*.186));
  col+=grain*(noise-.51*hatch*(1.-col.g));
  pixel=vec4(col,surface>=3.?clamp(surface-3.,.0,1.):1.);
}`;
function program(gl){
  const handle=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(handle,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(handle);
  if(!gl.getProgramParameter(handle,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(handle));
  gl.useProgram(handle);
  return handle;
}
function layer(gl,initial){
  const vao=gl.createVertexArray(),buf=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  let bytes=initial?.byteLength??0;
  if(initial)gl.bufferData(gl.ARRAY_BUFFER,initial,gl.STATIC_DRAW);
  for(const [i,n,off] of [[0,3,0],[1,3,12],[2,1,24]]){
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,28,off);
  }
  const count=initial?.length/7;
  return {
    draw(data){
      gl.bindVertexArray(vao);
      if(data){
        gl.bindBuffer(gl.ARRAY_BUFFER,buf);
        if(bytes<data.byteLength){
          bytes=data.byteLength*2;gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STREAM_DRAW);
        }
        gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
      }
      gl.drawArrays(gl.TRIANGLES,0,data?data.length/7:count);
    },
    close(){gl.deleteBuffer(buf);gl.deleteVertexArray(vao)}
  };
}

export function illustrate(canvas,scene,reduce){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL2 required');
  const {StorybookMaterials:c,IsometricCamera:cam,GameplayTransition:trip}=scene;
  const drawing=mesh(555000),moving=mesh(),smoke=mesh();
  paintLandscape(scene,drawing);
  const town=paintVillage(drawing,scene);
  const paper=color(c.paper);
  const controls=new AbortController(),options={signal:controls.signal};
  let fixed,live,vapour,handle,at,raf,lost=false,paused=false,dirty=true;
  let t=0,previous=0,aim=0,turn=0,approach=0;
  function init(){
    handle=program(gl);
    fixed=layer(gl,drawing.vertices());live=layer(gl);vapour=layer(gl);
    at=Object.fromEntries(['time','lens','camera','paper','deep','grain','mist'].map(k=>[k,gl.getUniformLocation(handle,k)]));
    gl.uniform3fv(at.mist,color(c.mist));gl.uniform3fv(at.paper,paper);
    gl.uniform3fv(at.deep,color(c.ink));gl.uniform1f(at.grain,c.grain);
    gl.enable(gl.DEPTH_TEST);gl.clearColor(...paper,1);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    canvas.dataset.triangles=String(drawing.vertices().length/21);
    dirty=true;
  }
  function render(){
    const scale=Math.min(devicePixelRatio,3840/innerWidth,2160/innerHeight);
    const w=Math.max(1,Math.round(innerWidth*scale)),h=Math.max(1,Math.round(innerHeight*scale));
    if(canvas.width!==w||canvas.height!==h){
      canvas.width=w;canvas.height=h;
    }
    gl.viewport(0,0,w,h);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const ratio=w/h,portrait=Math.max(0,Math.min(1,(1.34-ratio)*2));
    const height=Math.min(140,Math.max(71,cam.width/ratio))/(1+(trip.zoom-1)*approach);
    const cx=portrait*33+(trip.focus+21-33*portrait)*approach;
    const cy=portrait*(-18)+(5+18*portrait)*approach;
    const angle=cam.drift*(Math.sin(t*.27)+turn*1.7);
    gl.uniform4f(at.lens,cx,cy,2/(height*ratio),2/height);
    gl.uniform4f(at.camera,Math.cos(angle),Math.sin(angle),Math.cos(cam.pitch),Math.sin(cam.pitch));
    gl.uniform1f(at.time,t);
    fixed.draw();
    moving.reset();smoke.reset();
    animate(scene,town,t,moving,smoke);
    live.draw(moving.vertices());
    gl.enable(gl.BLEND);gl.depthMask(false);
    vapour.draw(smoke.vertices());
    gl.depthMask(true);gl.disable(gl.BLEND);
  }
  function frame(now){
    const dt=previous?Math.min(.08,(now-previous)*.001):0;
    previous=now;
    if(!lost&&!paused&&!document.hidden){
      if(!reduce){t+=dt;turn+=(aim-turn)*dt*2.5}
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
      fixed.close();live.close();vapour.close();gl.deleteProgram(handle);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}
