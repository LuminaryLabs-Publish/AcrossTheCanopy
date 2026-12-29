import {readBands} from '../source/src/living/forest-globe.js'

const vert=`#version 300 es
out vec2 uv;
void main(){
 vec2 p=vec2((gl_VertexID << 1)&2,gl_VertexID&2);
 uv=p*2.-1.;gl_Position=vec4(uv,0.,1.);
}`
const frag=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform vec2 view;
uniform vec2 rotation;
uniform float scale;
uniform sampler2D census;
float h(vec3 p){
 p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);
}
float noise(vec3 p){
 vec3 f=fract(p), i=floor(p);f=f*f*(3.-2.*f);
 vec3 s=vec3(0,1,0);
 return mix(mix(mix(h(i),h(i+s.yxx),f.x),mix(h(i+s.xyx),h(i+s.yyx),f.x),f.y),
  mix(mix(h(i+s.xxy),h(i+s.yxy),f.x),mix(h(i+s.xyy),h(i+1.),f.x),f.y),f.z);
}
float haze(vec3 p){
 return noise(p)*.52+noise(2.1*p)*.26+noise(4.3*p)*.135+noise(8.7*p)*.07+noise(p*18.)*.04;
}
mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
 vec2 xy=uv*view/min(view.x,view.y)/(.827*scale);
 float r=length(xy);
 vec3 light=normalize(vec3(-.83,.66,.64));
 float star=pow(h(vec3(floor(gl_FragCoord.xy*.74),.1)),780.);
 vec3 sky=vec3(.012,.019,.033)+.26*star+vec3(.014,.026,.033)*exp(-r*r);
 vec3 glow=vec3(.22,.54,.67)*exp(-abs(1.-r)*38.)*(.45+.53*dot(normalize(xy+.00001),light.xy));
 if(r>1.){color=vec4(sky+glow,1.);return;}
 vec3 n=vec3(xy,sqrt(max(0.,1.-r*r)));
 vec3 p=n;p.yz=spin(rotation.y)*p.yz;p.xz=spin(rotation.x)*p.xz;
 vec2 st=vec2(.5+atan(p.x,p.z)/6.2831853,.5+.5*p.y);
 float grain=noise(p*657.);
 float detail=haze(p*34.+haze(p*12.)*2.4);
 vec4 state=textureLod(census,st+.013*(vec2(detail,noise(p*23.))-.5),0.);
 float relief=state.r+.16*(detail-.45)+.032*(grain-.5);
 float water=state.g;
 float woods=state.b;
 vec3 umber=vec3(.54,.335,.171);
 vec3 land=mix(umber,vec3(.21,.226,.163),smoothstep(.37,.75,woods));
 land=mix(land,vec3(.84,.726,.48),smoothstep(.6,.84,relief));
 land=mix(land,vec3(.074,.23,.257),smoothstep(.69,.9,water+.47*(.44-relief)));
 land*=.66+.5*detail+.4*grain;
 land=mix(land,vec3(.81,.85,.83),smoothstep(.90,.99,abs(p.y)+.07*(detail-.5)));
 vec3 tangent=vec3(-dFdx(relief),-dFdy(relief),.073);
 float incidence=max(0.,dot(normalize(n+.41*normalize(tangent)),light));
 vec3 lit=land*(.11+1.23*incidence);
 lit+=vec3(1.,.24,.055)*smoothstep(.15,.47,state.a);
 float clouds=haze(p*6.2+vec3(detail,detail,0.)*1.45);
 float vapour=smoothstep(.56,.8,clouds+.08*(water-.5));
 lit=mix(lit,vec3(.96,.924,.87)*(.094+1.17*max(dot(n,light),0.)),vapour*.87);
 lit+=vec3(.21,.48,.56)*pow(1.-n.z,3.)*(.34+incidence);
 color=vec4(lit+glow*.67,1.);
}`
function mount(atlas,vertex,fragment,field){
 const $=id=>document.getElementById(id)
 const canvas=$('atlas'),gl=canvas.getContext('webgl2',{alpha:false,preserveDrawingBuffer:true})
 if(!gl)throw Error('WebGL 2 required')
 const pipeline=gl.createProgram()
 for(const [stage,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const sh=gl.createShader(stage)
   gl.shaderSource(sh,src);gl.compileShader(sh)
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
   gl.attachShader(pipeline,sh)
 }
 gl.linkProgram(pipeline)
 if(!gl.getProgramParameter(pipeline,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pipeline))
 gl.useProgram(pipeline)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 const loc=k=>gl.getUniformLocation(pipeline,k)
 let yaw=-.34,pitch=-.2,zoom=1
 function draw(){
   const ratio=Math.min(devicePixelRatio,3840/innerWidth,2160/innerHeight)
   const w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio)
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   gl.viewport(0,0,w,h)
   gl.uniform2f(loc('rotation'),yaw,pitch);gl.uniform2f(loc('view'),w,h);gl.uniform1f(loc('scale'),zoom)
   gl.drawArrays(gl.TRIANGLES,0,3)
   canvas.dataset.pose=JSON.stringify([yaw,pitch,zoom])
   canvas.dataset.source=atlas.hash;canvas.dataset.ready='true'
 }
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
 canvas.onpointermove=e=>{
   if(!canvas.hasPointerCapture(e.pointerId))return
   yaw+=e.movementX*.004;pitch=Math.max(-1.52,Math.min(1.52,pitch-e.movementY*.004));draw()
 }
 canvas.onwheel=e=>{e.preventDefault();zoom=Math.min(3.8,Math.max(.64,zoom*Math.exp(-e.deltaY*.0009)));draw()}
 const seek=$('when')
 seek.oninput=()=>{
   const f=atlas.epochs[Number(seek.value)]
   const pixels=Uint8Array.from(atob(f.map),c=>c.charCodeAt(0))
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,atlas.width,atlas.height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
   canvas.dataset.frame='Planet '+f.generation
   $('date').textContent='Generation '+f.generation+'   /   Year '+f.year.toLocaleString('en')
   $('stats').textContent=f.burning+' fire-affected cells'
   draw()
 }
 window.onresize=draw
 window.onkeydown=e=>{if(e.key.toLowerCase()==='h')document.body.classList.toggle('clean')}
 $('visit').onclick=()=>{
   const frame=$('survey')
   document.body.classList.remove('clean')
   document.body.classList.add('local')
   if(!frame.srcdoc)frame.srcdoc=field
   frame.focus()
 }
 $('back').onclick=()=>{
   document.body.classList.remove('local')
   $('survey').removeAttribute('srcdoc')
   $('visit').focus();draw()
 }
 seek.oninput()
}
export function planetPage(saved,grove){
 const {width,height,frames,records}=saved.globe
 const epochs=frames.map(f=>({generation:f.generation,year:f.generation*saved.stats.years/saved.generations,
   burning:records[f.generation-1].burning,map:readBands(f).toString('base64')}))
 const data={epochs,width,height,hash:saved.digest}
 const literal=JSON.stringify(grove).replaceAll('<','\\u003c')
 return `<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Across the Canopy • Planetary history</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#050810;color:#f9e9d3;font:15px/1.6 system-ui;overflow:hidden}
 canvas,iframe{position:fixed;inset:0;width:100%;height:100%;border:0;touch-action:none}canvas{cursor:grab}
 header,footer{position:fixed;left:4vw;right:4vw;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;text-shadow:0 1px 8px #000}
 header{top:4vh}footer{bottom:4vh}small{font-size:11px;text-transform:uppercase;letter-spacing:.22em;color:#e2c089}
 h1{font:normal clamp(24px,3.2vw,61px)/1.05 Georgia,serif;letter-spacing:-.035em;margin:.26em 0}
 button{font:600 14px/1.5 system-ui;border:1px solid #fff2;border-radius:25px;padding:12px 21px;background:#eed9b1;color:#21190f;cursor:pointer}
 input{display:block;width:min(390px,78vw);accent-color:#e1b371}#date{font-size:18px}#back{position:fixed;right:18px;top:19%;background:#161c1de6;color:white}
 .clean :is(header,footer),iframe,#back,.local :is(header,footer,canvas){display:none}.local :is(iframe,#back){display:block}
 @media(max-width:720px){header{top:16px}footer{bottom:16px}button{padding:8px 14px}body{font-size:12px}}</style>
 <canvas id=atlas aria-label="Planetary history, drag to rotate, scroll to zoom"></canvas>
 <header><div><small>Across the Canopy &nbsp; / &nbsp; Field atlas</small><h1>Planetary history</h1>32,768 equal-area cells · 6,100 km radius</div>
 <button id=visit>Fly through Rimwatch · Gen 160 ↗</button></header>
 <footer><label><span id=date></span><input id=when aria-label="History" type=range min=0 max=${epochs.length-1} value=${epochs.length-1} step=1></label>
 <div><div id=stats></div>Drag to rotate · Scroll to zoom · H to hide</div></footer>
 <iframe title="Rimwatch field study" id=survey allowfullscreen></iframe><button id=back>↖ Planet</button>
 <script>(${mount})(${JSON.stringify(data)},${JSON.stringify(vert)},${JSON.stringify(frag)},${literal})</script>`
}