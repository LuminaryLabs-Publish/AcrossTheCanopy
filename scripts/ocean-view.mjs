const shaders={
common:`precision highp float;
uniform vec3 eye,front,side,up;
uniform float clock,aspect,halfWidth;
uniform sampler2D field;
uniform bool survey;
const vec3 lamp=vec3(.35,.46,-.815);
const float lens=1.78;
vec4 sampleAt(vec2 p){
  float n=float(textureSize(field,0).x);
  return textureLod(field,.5+p/(2.*halfWidth)*(1.-1./n),0.);
}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float fb(vec2 p){
  mat2 m=mat2(1.68,1.23,-1.23,1.68);
  return noise(p)*.53+noise(m*p)*.27+noise(m*m*p)*.13+noise(m*m*m*p)*.07;
}
vec4 project(vec3 p){
  vec3 d=p-eye;
  float w=dot(d,front);
  return vec4(lens*dot(d,side)/aspect,lens*dot(d,up),1.0001*w-.24,w);
}
`,
fsCommon:`in vec3 pos;
out vec4 color;
vec3 mist(vec3 ray){
  float sun=max(dot(ray,lamp),0.);
  float sky=smoothstep(-.28,.48,ray.y);
  vec3 a=mix(vec3(.007,.031,.068),vec3(.006,.011,.036),sky);
  a+=vec3(.012,.082,.083)*exp(-8.*abs(ray.y))+.009*sun;
  a+=vec3(.024,.14,.13)*pow(sun,9.)+vec3(.21,.39,.29)*pow(sun,54.);
  return a;
}
vec3 grade(vec3 c){
  c=max(c,vec3(0));
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  return pow(clamp(c,0.,1.),vec3(.48));
}
void finish(vec3 c){
  vec3 d=pos-eye;float dist=length(d);
  float haze=dist*(.00345-.00265*smoothstep(45.,480.,eye.y));
  haze*=.8+.5*(1.-smoothstep(0.,55.,pos.y));
  float edge=smoothstep(.8,1.,max(abs(pos.x),abs(pos.z))/halfWidth);
  vec3 ray=d/dist;
 float beam=fb((ray.xz-lamp.xz*.54)*16./(1.+max(-.4,ray.y)))*smoothstep(-.4,.3,ray.y);
 c=mix(c,mist(ray)*(.8+.7*beam),max(edge,1.-exp(-haze*haze*.48)));
  color=vec4(grade(c),1.);
}
`,
seaV:`layout(location=0) in vec2 p;
out vec3 pos;
void main(){
 vec4 f=sampleAt(p);float m=f.a;
 float wave=.19*sin(dot(p,vec2(.14,.29))+clock*.63)+.11*sin(dot(p,vec2(.43,-.1))+clock);
 pos=vec3(p.x,m*(3.5+12.*m)+wave*(1.-m)+m*(fb(p*.16)-.5)*2.,p.y);
 gl_Position=project(pos);
}`,
seaF:`uniform sampler2D shade;
// Adjacent cells meet at a continuous, warped network of hyphae.
float lace(vec2 p){
 vec2 i=floor(p),f=fract(p);
 float a=4.,b=4.;
 for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++){
   vec2 g=vec2(float(j),float(k)),d=g+.12+.76*vec2(hash(g+i),hash(g+i+45.))-f;
   float r=dot(d,d);b=min(b,max(a,r));a=min(a,r);
 }
 return sqrt(b)-sqrt(a);
}
float foam(vec2 p){
 return fb(p*vec2(.27,.84)+clock*vec2(.1,.3))+.39*fb(p*vec2(1.6,.72)-clock*.27);
}
void main(){
 vec2 p=pos.xz;
 vec4 f=sampleAt(p);
 vec2 vel=(f.rg-.5)*6.;
 float food=f.b,m=f.a;
 vec3 V=normalize(eye-pos);
 vec2 uv=p-.9*vel*sin(clock*.56);
 float cloud=fb(uv*.043+vel*.24);
 float grain=fb(uv*.56);
 float fine=fb(p*2.3);
 vec2 warp=vec2(cloud,fb(p*.044+18.))+grain*.17+fine*.046;
 float line=lace(.037*p+warp*1.17);
 float capillary=lace(.17*p+warp*2.);
 float veins=exp(-line*46.)+.35*exp(-line*11.);
 float silk=exp(-capillary*35.);
 float h=foam(uv);
 vec2 slope=vec2(h-foam(uv+vec2(.19,0)),h-foam(uv+vec2(0,.19)));
 slope*=1.6;
 float bank=smoothstep(.015,.17,m+(grain-.5)*.075);
 vec3 N=normalize(vec3(slope.x,1.,slope.y));
 float fres=pow(1.-clamp(dot(N,V),0.,1.),3.);
 vec3 R=reflect(-V,N);
 vec3 pool=mix(vec3(.001,.006,.024),vec3(.008,.125,.15),smoothstep(.29,.94,cloud)*food);
 pool+=mist(R)*(.04+.75*fres);
 pool+=vec3(.12,.31,.28)*pow(max(0.,dot(R,lamp)),78.)*2.3;
 vec3 glow=vec3(.02,.98,.81)*(.5+.5*sin(food*10.+cloud*4.)) + vec3(.035,.24,.46);
 float strand=(veins+silk*.46)*smoothstep(.32,.71,cloud+.13*food);
 float pulse=.7+.28*sin(dot(p,vel)*.12-clock*1.8+grain);
 pool+=glow*(strand*1.12+.19*cloud*cloud)*food*food*(1.-.68*fres)*pulse;
 vec3 dark=mix(vec3(.015,.014,.036),vec3(.24,.058,.046),cloud*cloud);
 dark*=.17+1.35*grain*grain+.65*fine*fine;
 dark+=mix(vec3(.06,.38,.43),vec3(.9,.31,.047),smoothstep(.35,.68,cloud))*
       (strand+silk*.21)*(.32+1.34*fine)*(.2+.85*m);
 float shelf=exp(-abs(m-.065+(grain-.5)*.05)*24.);
 vec3 c=mix(pool,dark,bank)+glow*shelf*(.04+.68*strand+.3*grain*grain);
 c+=vec3(.11,.65,.76)*pow(max(0.,1.-abs(cloud-.47)*4.),6.)*.08;
 vec3 shadow=texture(shade,.5+(p+slope*6.)/(2.*halfWidth)).rgb;
 c=c*(1.-shadow.r*.76)+vec3(.92,.195,.04)*shadow.g*.24+vec3(.01,.37,.46)*shadow.b*.24;
 if(survey){
   vec2 cell=floor(p/25.+.5)*25.,d=p-cell;
   vec2 dir=normalize(sampleAt(cell).rg-.5);
   vec2 s=vec2(dot(d,dir),dot(d,vec2(dir.y,-dir.x)));
   float shaft=max(abs(s.x)-7.,abs(s.y)-.48);
   float tip=max(abs(s.x-5.)-2.4,abs(abs(s.y)-abs(s.x-7.)*.84)-.6);
   c=mix(vec3(.002,.023,.044),vec3(.012,.53,.48),food*food);
   c=mix(c,vec3(1.,.36,.046),m);
   c+=1.5*(1.-smoothstep(0.,max(.22,length(dFdx(p))),min(shaft,tip)));
   color=vec4(grade(c),1.);return;
 }
 finish(c);
}`,
capV:`layout(location=0) in vec4 ring;
layout(location=1) in vec4 base;
layout(location=2) in vec4 genes;
out vec3 pos;
out vec4 uv;
out vec2 tint;
void main(){
 float a=ring.x,rad=ring.y,h=ring.z,t=ring.w;
 float phase=genes.w*6.283;
 vec2 d=vec2(cos(a),sin(a));
 float lobe=sin(a*3.+phase)+.57*sin(7.*a-phase)+.18*sin(a*15.+phase);
 vec2 dir=vec2(cos(genes.y),sin(genes.y));
 vec2 centre=base.xz+dir*(h*h*genes.x*.18);
 float ripple=sin(5.*a+phase)+.6*cos(10.*a+phase)+.3*sin(18.*a);
 vec2 q=rad*d*(1.+(.097*lobe+.07*sin(2.*a+phase))*rad);
 float height=base.y+h*genes.x+base.w*(.083*ripple*rad*rad+.21*dot(q,dir));
 pos=vec3(centre.x+base.w*q.x,height,centre.y+base.w*q.y);
 uv=vec4(q,h,t);tint=genes.zw;
 gl_Position=project(pos);
}`,
capF:`in vec4 uv;
in vec2 tint;
void main(){
 vec2 q=uv.xy;float a=atan(q.y,q.x),r=length(q),t=uv.w;
 vec3 V=normalize(eye-pos);
 vec3 N=normalize(cross(dFdx(pos),dFdy(pos)));
 float s=dot(N,lamp);
 float phase=tint.y*6.283;
 vec2 surface=q*4.+phase;
 float n=fb(surface),grit=fb(surface*16.+n);
 float radial=r+(.12*n+.036*grit);
 float folds=.5+.5*cos(66.*radial+1.78*sin(radial*21.+phase));
 float lip=exp(-abs(t-.57)*50.);
 float rings=.5+.5*sin(19.*radial+1.4*folds+phase);
 float dark=pow(smoothstep(0.,1.,n),2.);
 vec3 fluor=mix(vec3(1.,.264,.038),vec3(.02,.73,.86),smoothstep(.43,.59,tint.x));
 vec3 top=mix(vec3(.018,.012,.04),vec3(.29,.055,.03),dark);
 top=mix(top,fluor,(.055+.22*rings+.08*folds)*(.26+.88*grit));
 top*=.15+.91*max(s,0.)+.3*max(N.y,0.);
 top+=fluor*(.028+.18*rings*rings)*grit;
 float pores=smoothstep(.69,.78,noise(surface*25.))*smoothstep(.52,.66,n);
 top+=vec3(1.,.65,.28)*pores*1.6;
 float angle=a*47.+n*3.+phase;
 float gills=pow(.5+.5*cos(angle*2.),2.);
 vec3 under=fluor*(.17+1.1*gills+.42*sin(angle)*sin(angle))*(.25+.75*grit);
 under*=.21+.76*smoothstep(.21,1.,r);
 float ridge=.5+.5*sin(42.*a+uv.z*6.+n*5.);
 vec3 stem=vec3(.062,.048,.079)*(.45+.55*ridge)+fluor*pow(ridge,3.)*.23*uv.z*uv.z;
 vec3 c=mix(stem,under,smoothstep(.2,.31,t));
 c=mix(c,top,smoothstep(.56,.59,t));
 c+=fluor*lip*(1.1+.89*grit);
 c+=vec3(.3,.31,.24)*pow(max(dot(reflect(-lamp,N),V),0.),24.)*grit;
 float rim=pow(max(0.,1.-abs(dot(N,V))),3.);
 c+=fluor*(rim*.12+pow(ridge,10.)*.053)*smoothstep(.14,.69,uv.z);
 finish(c);
}`,
skyV:`out vec2 screen;
out vec3 pos;
void main(){
 pos=vec3(0.);
 screen=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
 gl_Position=vec4(screen,.99999,1.);
}`,
skyF:`in vec2 screen;
void main(){
 vec3 d=normalize(front*lens+side*screen.x*aspect+up*screen.y);
 vec2 cloud=d.xz/(.35+max(-.2,d.y));
 float n=fb(cloud*3.+clock*.007);
 float ray=fb((d.xz-lamp.xz*.54)*16./(1.+max(-.4,d.y)));
 vec3 c=mist(d);
 c*=1.+smoothstep(.012,.36,d.y)*(1.52*(n-.64)+.66*(ray-.4));
 c+=vec3(.04,.09,.087)*pow(ray,3.)*smoothstep(.0,.34,d.y);
 color=vec4(grade(c),1.);
}`
}

function explore({width,half,sites,field},ocean,shaders){
 const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:true})
 if(!gl)throw Error('Open with WebGL2 enabled')
 const {sin,cos,PI}=Math
 function program(v,f){
   const p=gl.createProgram()
   for(const [type,code] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
     const s=gl.createShader(type)
     gl.shaderSource(s,'#version 300 es\n'+shaders.common+code)
     gl.compileShader(s)
     if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
     gl.attachShader(p,s)
   }
   gl.linkProgram(p)
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
   return p
 }
 const sky=program(shaders.skyV,shaders.fsCommon+shaders.skyF)
 const sea=program(shaders.seaV,shaders.fsCommon+shaders.seaF)
 const caps=program(shaders.capV,shaders.fsCommon+shaders.capF)
 const tex=gl.createTexture()
 gl.bindTexture(gl.TEXTURE_2D,tex)
 const samples=Uint8Array.from(atob(field),c=>c.charCodeAt(0))
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,width,0,gl.RGBA,gl.UNSIGNED_BYTE,samples)
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
 for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
 function buffer(data,target=gl.ARRAY_BUFFER){
   gl.bindBuffer(target,gl.createBuffer());gl.bufferData(target,data,gl.STATIC_DRAW)
 }
 function attr(index,size,stride=0,offset=0){
   gl.enableVertexAttribArray(index)
   gl.vertexAttribPointer(index,size,gl.FLOAT,false,stride,offset)
   if(index)gl.vertexAttribDivisor(index,1)
 }
 function grid(nx,nz,vertex){
   const vao=gl.createVertexArray()
   gl.bindVertexArray(vao)
   const array=[],index=[]
   for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
     array.push(...vertex(i,j))
     if(i<nx&&j<nz){
       const a=i+(nx+1)*j,b=a+nx+1
       index.push(a,b,a+1,b,b+1,a+1)
     }
   }
   buffer(new Float32Array(array));attr(0,vertex(0,0).length)
   buffer(new Uint32Array(index),gl.ELEMENT_ARRAY_BUFFER)
   return {vao,count:index.length}
 }
 const n=width-1
 const sheet=grid(n,n,(x,z)=>[half*(2*x/n-1),half*(2*z/n-1)])
 // Continuous stalk, underside, rolled lip and upper surface.
 const profile=[[.16,-.25,0],[.108,.16,.06],[.082,.49,.13],[.12,.64,.19],[.24,.73,.25],
    [.47,.77,.36],[.76,.75,.46],[.96,.72,.54],[1,.733,.57],[.96,.772,.6],
    [.81,.82,.66],[.64,.87,.73],[.39,.935,.81],[.2,.97,.89],[.08,.98,.95],[0,.975,1]]
 const shade=new Uint8Array(width*width*4)
 const bodies=[],[cx,cz]=ocean.centre
 for(const f of sites){
   const x=f.x-cx,z=f.z-cz
   // Bake soft contact and throw a partial shadow away from the shaft light.
   const r=f.span
   const pix=n/(2*half)
   const centreX=n/2+x*pix,centreZ=n/2+z*pix
   for(let j=Math.max(0,Math.floor(centreZ-r*pix*3));j<=Math.min(n,centreZ+r*pix*6);j++)
    for(let i=Math.max(0,Math.floor(centreX-r*pix*4));i<=Math.min(n,centreX+r*pix*3);i++){
     const a=(j*width+i)*4
     const u=(i-centreX)/(pix*r),v=(j-centreZ)/(pix*r)
     const shadeWeight=Math.exp(-.38*((u+.82)**2+(v-1.76)**2))+.83*Math.exp(-1.4*(u*u+v*v))
     shade[a]=Math.min(255,shade[a]+213*shadeWeight)
     const light=a+(f.hue>.51?2:1)
     shade[light]=Math.min(255,shade[light]+86*Math.exp(-.7*(u*u+v*v)))
    }
   bodies.push(x,f.at-ocean.datum,z,f.span,f.rise,f.heading,f.hue,f.phase)
   for(let j=0;j<5;j++){
     const a=f.phase*9+j*2.39,r=f.span*(.45+j*.16),scale=.17+.36*(.5+.5*sin(a*17))
     const X=x+r*cos(a),Z=z+r*sin(a)
     const i=Math.round((X/half+1)*n/2),k=Math.round((Z/half+1)*n/2)
     if(i<0||i>n||k<0||k>n)continue
     const mat=samples[(k*width+i)*4+3]/255
     if(mat<.09)continue
     bodies.push(X,mat*(3.5+12*mat),Z,f.span*scale,f.rise*(.29+scale*.62),a,f.hue,f.phase+.1*j)
   }
 }
 gl.activeTexture(gl.TEXTURE1)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,width,0,gl.RGBA,gl.UNSIGNED_BYTE,shade)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 gl.activeTexture(gl.TEXTURE0)
 // Use full gills close to the eye. Keep the lip silhouette at a distance.
 const colonies=[56,24,12].map((sides,lod)=>{
   const rings=lod===0?profile:[0,2,4,7,8,10,12,15].map(j=>profile[j])
   const mesh=grid(sides,rings.length-1,(i,j)=>[i*2*PI/sides,...rings[j]])
   const data=new Float32Array(bodies.length)
   buffer(data);attr(1,4,32);attr(2,4,32,16)
   return {...mesh,data,instances:gl.getParameter(gl.ARRAY_BUFFER_BINDING)}
 })
 let lastEye
 function select(){
   if(lastEye&&Math.hypot(x-lastEye[0],y-lastEye[1],z-lastEye[2])<9)return
   lastEye=[x,y,z]
   for(const batch of colonies)batch.size=0
   for(let i=0;i<bodies.length;i+=8){
     const dist=Math.hypot(x-bodies[i],y-bodies[i+1],z-bodies[i+2])
     const size=bodies[i+3]/Math.max(dist,1)
     const batch=colonies[size>.082?0:size>.023?1:2]
     for(let j=0;j<8;j++)batch.data[batch.size++]=bodies[i+j]
   }
   for(const batch of colonies){
     gl.bindBuffer(gl.ARRAY_BUFFER,batch.instances)
     if(batch.size)gl.bufferSubData(gl.ARRAY_BUFFER,0,batch.data,0,batch.size)
   }
 }
 gl.bindVertexArray(null)
 gl.enable(gl.DEPTH_TEST)
 let x,y,z,yaw,pitch,survey=false,paused=location.hash.includes('still'),clock=0
 const views=[[0,487,0,0,-PI/2],[-125,62,46,.36,-.27],[-76,6,-39,-.46,.142],[0,487,0,0,-PI/2]]
 const buttons=[...document.querySelectorAll('button')]
 function view(i){
   ;[x,y,z,yaw,pitch]=views[i];survey=i===3
   buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 }
 buttons.forEach((b,i)=>b.onclick=()=>view(i))
 view(1)
 const keys=new Set()
 function hud(){document.body.classList.toggle('clean')}
 onkeydown=e=>{
   if(e.repeat)return
   if('1234'.includes(e.key))view(Number(e.key)-1)
   if(e.code==='KeyH')hud()
   if(e.code==='Space'){e.preventDefault();paused=!paused}
   keys.add(e.code)
 }
 onkeyup=e=>keys.delete(e.code)
 onblur=()=>keys.clear()
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
 canvas.onpointermove=e=>{
   if(canvas.hasPointerCapture(e.pointerId)){
     yaw+=e.movementX*.004
     pitch=Math.max(-PI/2,Math.min(.61,pitch-e.movementY*.004))
   }
 }
 canvas.onwheel=e=>{y=Math.min(620,Math.max(4,y*Math.exp(e.deltaY*.001)))}
 let last=performance.now()
 function draw(now){
   const dt=Math.min(.09,(now-last)/1000);last=now
   if(!paused)clock+=dt
   const scale=Math.min(window.devicePixelRatio,3840/innerWidth,2160/innerHeight)
   const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
   const speed=dt*(22+y*.43)*(keys.has('ShiftLeft')?3:1)
   const axis=(a,b)=>speed*(Number(keys.has('Key'+a))-Number(keys.has('Key'+b)))
   const dx=axis('D','A'),dz=axis('W','S')
   const clamp=v=>Math.max(-half*.67,Math.min(half*.67,v))
   x=clamp(x+dx*cos(yaw)+dz*sin(yaw));z=clamp(z+dx*sin(yaw)-dz*cos(yaw))
   y=Math.max(4,Math.min(620,y+axis('E','Q')))
   const u=Math.round((x/half+1)*n/2),v=Math.round((z/half+1)*n/2)
   const mat=samples[(v*width+u)*4+3]/255
   y=Math.max(y,mat*(3.5+12*mat)+3)
   function use(p){
     gl.useProgram(p)
     const loc=name=>gl.getUniformLocation(p,name)
     gl.uniform3f(loc('eye'),x,y,z)
     gl.uniform3f(loc('front'),sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch))
     gl.uniform3f(loc('side'),cos(yaw),0,sin(yaw))
     gl.uniform3f(loc('up'),-sin(yaw)*sin(pitch),cos(pitch),cos(yaw)*sin(pitch))
     gl.uniform1i(loc('shade'),1)
     gl.uniform1f(loc('clock'),clock);gl.uniform1f(loc('aspect'),w/h)
     gl.uniform1f(loc('halfWidth'),half);gl.uniform1i(loc('survey'),survey)
   }
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   gl.bindVertexArray(null);use(sky);gl.drawArrays(gl.TRIANGLES,0,3)
   gl.bindVertexArray(sheet.vao);use(sea);gl.drawElements(gl.TRIANGLES,sheet.count,gl.UNSIGNED_INT,0)
   if(!survey){
     select();use(caps)
     for(const colony of colonies){
       gl.bindVertexArray(colony.vao)
       gl.drawElementsInstanced(gl.TRIANGLES,colony.count,gl.UNSIGNED_INT,0,colony.size/8)
     }
   }
   document.querySelector('output').textContent=survey?'Arrows   current     /     Teal   food     /     Amber   mat':Math.round(x+cx)+' X   /   '+Math.round(z+cz)+' Z   /   '+Math.round(y)+' m above datum'
   if(gl.isContextLost()||gl.getError())throw Error('GPU inspection failed')
   canvas.dataset.ready='true'
   requestAnimationFrame(draw)
 }
 requestAnimationFrame(draw)
}

export function oceanPage({ocean},patch){
 return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fungal Ocean | Across the Canopy</title>
<style>
*{box-sizing:border-box}body{background:#001523;margin:0;color:#faf7ec;font:14px system-ui}
canvas{display:block;width:100vw;height:100dvh;touch-action:none;cursor:grab}
canvas:active{cursor:grabbing}
header,footer{position:fixed;inset:0 0 auto;pointer-events:none;padding:3vw 4vw;background:linear-gradient(#02121fcc,transparent)}
header{display:flex;justify-content:space-between;gap:18px;align-items:flex-start;flex-wrap:wrap}
footer{inset:auto 0 0;background:linear-gradient(transparent,#02121fd9);display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap}
h1{font:normal clamp(28px,3.2vw,58px) Georgia,serif;letter-spacing:-.045em;margin:.2em 0}
small{font-weight:600;font-size:11px;letter-spacing:.17em;color:#a7efdb}
output{white-space:pre;font-variant-numeric:tabular-nums}nav{pointer-events:auto;border-radius:2em;background:#041421ac;padding:4px}
button{cursor:pointer;border:0;border-radius:2em;background:none;font:inherit;color:inherit;padding:.6em 1em}
[aria-pressed=true]{color:#082926;background:#c4f3db}
.clean :is(header,footer){display:none}
@media(max-width:680px){body{font-size:11px}button{padding:.5em .7em}}
</style><canvas aria-label="Fungal ocean, drag to look around"></canvas>
<header><div><small>01 &nbsp; / &nbsp; ACROSS THE CANOPY</small><h1>Fungal Ocean</h1>
Seed ${ocean.seed} &nbsp; / &nbsp; ${patch.sites.length} colonies &nbsp; / &nbsp; ${-ocean.datum} m below zero</div>
<nav><button>Above</button><button>Channel</button><button>Surface</button><button>Currents</button></nav></header>
<footer><output></output><span>Drag to look &nbsp; WASD to fly &nbsp; Q/E altitude &nbsp; Space pause &nbsp; H hide</span></footer>
<script>(${explore})(${JSON.stringify(patch)},${JSON.stringify(ocean)},${JSON.stringify(shaders)})</script></html>`
}
