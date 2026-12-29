export const trunkV=`layout(location=0) in vec2 uv;
layout(location=1) in vec4 base;
layout(location=2) in vec4 tip;
layout(location=3) in vec4 right0;
layout(location=4) in vec4 right1;
layout(location=5) in vec4 normal0;
layout(location=6) in vec4 normal1;
layout(location=7) in vec4 life;
layout(location=8) in vec4 section;
out vec2 condition;
uniform float strand;
out vec3 pos;
out vec3 normal;
out vec4 ring;
out vec4 status;
void main(){
 float u=uv.x,theta=uv.y,seed=life.x;
 vec4 q=mix(base,tip,u);
 condition=mix(section.xy,section.zw,u);
 float height=mix(normal0.w,normal1.w,u);
 float colonised=mix(right0.w,right1.w,u);
 vec3 X=normalize(mix(right0.xyz,right1.xyz,u));
 vec3 tangent=normalize(mix(normal0.xyz,normal1.xyz,u));
 vec3 Z=cross(tangent,X);
 float cord=seed+strand*2.401+.014*height+.43*sin(height*.065+strand)+.16*sin(.184*height+seed+strand);
 if(strand>0.)theta=cord;
 float turn=height*.008+seed+.2*sin(height*.075+seed);
 float a=theta+turn;
 float pulse=sin(6.*a)+.45*sin(12.*a+seed)+.3*sin(17.*a+.06*height);
 float groove=(.168*exp(-height*.029)+.047)*pulse+.043*sin(4.*a+.057*height+seed);
 float fungus=colonised*(.068+.05*sin(theta*9.+.21*height+seed)+.04*cos(a*6.-height*.095));
 vec3 radial=X*cos(theta)+Z*sin(theta);
 float split=sin(7.*theta+seed)+.6*cos(12.*theta)+.6*sin(theta*18.+seed);
 float cap=life.w;
 float breakage=life.y*smoothstep(life.z-11.,life.z,height);
 float loss=max(0.,condition.x);
 if(condition.x>3.9)loss=.05;
 else if(condition.x>1.9){
   loss=condition.x-2.;
   float bark=pow(max(0.,cos(a*9.+.12*height+seed)),6.);
   groove+=loss*bark*(.18+.12*sin(height*.21));
 }
 pos=q.xyz+radial*q.w*(1.+groove+fungus-loss*(.056+.05*sin(12.*a+height*.28)))+tangent*q.w*(breakage*.48+min(1.,exp(-height*.9))*life.y*.27)*split;
 normal=abs(cap)>.5?tangent*cap:normalize(radial+.32*cos(6.*a)*(X*sin(theta)-Z*cos(theta)));
 if(strand>0.){
   if((right0.w<=0.&&right1.w<=0.)||abs(cap)>.5){gl_Position=vec4(2.,2.,2.,1.);return;}
   float amount=smoothstep(.0,.65,colonised);
   vec3 axis=normalize(cross(tangent,radial));
   vec3 fibre=cos(uv.y)*radial+sin(uv.y)*axis;
   float width=q.w*(.035+.015*sin(.35*height+seed)+.017*cos(strand))*amount;
   pos+=width*fibre-radial*q.w*.024*(1.-amount);
   normal=fibre;
   colonised=1.1;
 }
 ring=vec4(a,height,seed,q.w);
 status=vec4(colonised,life.y,cap,pulse);
 gl_Position=project(pos);
}`
export const trunkF=`in vec3 normal;
in vec4 ring;
in vec4 status;
in vec2 condition;
void main(){
 vec3 delta=pos-eye;
 float a=ring.x,h=ring.y,seed=ring.z;
 vec2 f=vec2(cos(a),sin(a));
 vec2 p=f*8.+vec2(seed,.051*h);
 float folds=fb(p+.74*fb(p*.38));
 float knot=fb(f*18.+vec2(h*.24+seed,folds));
 float bark=fb(f*35.+vec2(h*.27,seed)+3.*folds+1.15*knot);
 float grit=fb(f*95.+vec2(h*1.72,seed)+2.*bark);
 float split=sin(47.*a+folds*14.+4.8*bark+.11*h+sin(.27*h));
 float crack=smoothstep(.36,.99,split)*(.27+knot);
 float wet=clamp((16.-pos.y)/16.,0.,1.);
 float amber=.48+.3*cos(seed)+.19*status.w;
 vec3 dry=mix(vec3(.058,.019,.009),vec3(.325,.125,.048),clamp(.57*bark+.63*amber,0.,1.));
 dry=mix(dry,vec3(.142,.096,.062)*(.46+folds),status.y*.87);
 float m=fb(pos.xz*.095+pos.y*vec2(.061,.158)+seed);
 vec3 wood=dry*(.3+bark*.95+grit*.53)*(.59+.66*folds)*(1.-.76*crack);
 wood+=vec3(.128,.073,.035)*smoothstep(.48,.82,knot)*grit;
 float fringe=smoothstep(.24,.53,status.x+.72*(m-.5)+.14*(bark-.5));
 float veil=clamp(status.x*.3+fringe*.65+.11*(m-.54),0.,1.);
 vec2 mesh=pos.xz*.38+pos.y*vec2(.19,-.28);
 float vein=exp(-abs(fb(mesh+fb(mesh*.48)*2.)-.5)*38.);
 float cord=pow(.5+.5*cos(19.*a+sin(h*.14)*2.6+.34*h+5.*m),8.);
 float fuzz=fb(mesh*5.+grit);
 vec3 felt=mix(vec3(.237,.128,.047),vec3(.91,.78,.54),clamp(1.26*m+.23*knot+.18*cord-.22,0.,1.));
 felt*=.29+.61*fuzz+.29*bark+.51*vein+.12*cord;
 if(status.x>1.)felt+=vec3(.23,.16,.1);
 if(abs(status.z)>.5){
    float circle=.5+.5*sin(10.*ring.w+2.*grit+4.*knot);
    wood=vec3(.38,.183,.065)*(.47+.35*circle+.43*grit)*(.52+.62*knot);
 }
 bool openWood=condition.x>1.9&&condition.x<3.9;
 if(openWood&&abs(status.z)<.5){
   float cut=cos(3.*a+.019*h)+.38*cos(7.*a-.047*h)+.31*sin(.45*h)+.39*grit;
   if(cut>2.45-1.66*(condition.x-2.))discard;
 }
 float erosion=smoothstep(.08,.85,condition.x+.36*(m-.55));
 float splitBark=smoothstep(.52,.95,crack+.22*erosion);
 wood=mix(wood,vec3(.075,.033,.014)*(.54+.75*grit),erosion*(.55+.44*splitBark));
 float mask=veil*(1.-erosion*(.37+.49*splitBark));
 vec3 skin=mix(wood,felt,mask);
 if(condition.x>3.9)skin=vec3(.052,.016,.005)*(.19+grit+folds);
 if(condition.y<0.){
   float strength=clamp(-condition.y*1.65,0.,1.);
   skin=mix(skin,vec3(.07,.83,.72)*(.74+.56*grit),strength);
 }
 if(condition.y>0.){
   float high=smoothstep(.07,.7,condition.y);
   vec3 tone=mix(vec3(.03,.32,.34),vec3(1.,.4,.06),high);
   skin=mix(skin,tone*(.57+.54*grit),.55);
 }
 if(condition.x>=6.)skin=mix(wood,vec3(.036,.021,.014)*(.44+grit+.27*folds),smoothstep(6.,6.69,condition.x));
 if(condition.x<-.1)skin=mix(vec3(.17,.075,.025),vec3(.85,.58,.28),knot*.52+grit*.51);
 if(condition.x< -1.5)skin*=.42;
 float lift=mix(folds+.54*grit-.45*crack,.55*vein+.44*fuzz+.35*cord,veil);
 vec3 N=normalize(normal),V=normalize(delta);
 vec3 T=cross(dFdy(pos),N),B=cross(N,dFdx(pos));
 float det=dot(dFdx(pos),T);
 vec3 grad=sign(det)*(T*dFdx(lift)+B*dFdy(lift))/max(.0001,abs(det));
 N=normalize(N-grad/(2.4+1.3*length(grad)));
 float key=max(0.,dot(N,lamp));
 vec3 c=skin*(vec3(.24,.25,.28)+vec3(1.27,1.12,.9)*key+.14*max(0.,N.y));
 float rim=pow(1.-abs(dot(N,V)),3.);
 c+=vec3(.13,.085,.04)*rim*(.25+.75*key);
 c+=vec3(.26,.148,.072)*pow(max(0.,dot(reflect(V,N),lamp)),21.)*(.43+wet)*bark;
 c*=.79+.28*smoothstep(10.,75.,pos.y);
 float haze=length(delta)*mix(.00265,.00076,smoothstep(25.,315.,max(eye.y,pos.y)));
 float edge=smoothstep(.84,1.,max(abs(pos.x),abs(pos.z))/halfWidth);
 color=vec4(grade(mix(c,mist(V),max(edge,1.-exp(-haze*haze*.43)))),1.);
}`
export const trunkStyle=`header,footer{padding:1.6vw 3vw}
header{background:linear-gradient(#09110ce0,transparent)}
h1{font-size:clamp(22px,2.65vw,44px);margin:.15em 0}
small{color:#f1d9a3}
nav,.timeline{background:rgba(20,23,19,.84);color:#f4eddc}
[aria-pressed=true],#play{background:#f6d693;color:#22261a}
.timeline{border:1px solid #fff2;position:fixed;bottom:5.5vw;left:50%;transform:translateX(-50%);width:min(780px,94vw);border-radius:14px;padding:13px 17px;box-shadow:0 2px 20px #0004}
.line{display:flex;align-items:center;gap:10px}
#years{flex:1;min-width:30px;accent-color:#f6d693}
#year{font-weight:600;min-width:74px;text-align:right;font-variant-numeric:tabular-nums}
#play{min-width:66px;font-weight:600}
.marks{display:flex;justify-content:space-between;align-items:center;margin-top:8px;flex-wrap:wrap}
#state{display:block;margin-top:.5em;color:#fff;letter-spacing:.01em;text-shadow:0 1px 5px #000}
.clean .timeline{display:none}
@media(max-width:980px){.timeline{bottom:80px}header,footer{padding:3vw}.marks button{padding:.5em .4em}}
@media(max-height:560px){footer{display:none}.timeline{bottom:10px;padding:8px 12px}.marks{margin-top:4px}}`
export const trunkControls=`<section class="timeline" aria-label="Trunk life cycle">
<div class="line"><button id="play">Play</button><input type="range" id="years" min="0" step="0.01" aria-label="Year"><b id="year"></b></div>
<div class="marks"><button data-time="start">Roots</button><button data-time="mature">Mature</button><button data-time="collapse">Collapse</button><button data-time="pile">Stack</button><button data-time="fallen">Fallen</button><button data-time="end">Reclaimed</button></div></section>`
export function mountTrunks({gl,grid,attr,program,shaders,half,cx,cz,canvas,ocean},stand,sample,line,windowFactory){
 const pipe=program(shaders.trunkV,shaders.fsCommon+shaders.trunkF)
 const {cos,sin,PI}=Math
 const stem=windowFactory?grid(1,36,(u,v)=>[u,v*PI*2/36]):grid(2,56,(u,v)=>[u/2,v*PI*2/56])
 const book=stand.book
 const count=ts=>ts.reduce((n,t)=>n+(t.path?.length??t.axis.length)+2,0)
 const data=new Float32Array((book?Math.max(...book.frames.map(f=>count(f.trees)*(f.stream?2:1))):count(stand.trees))*32)
 const gpu=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,gpu)
 gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW)
 for(let i=1;i<=8;i++)attr(i,4,128,(i-1)*16)
 const threads=windowFactory?grid(1,5,(u,v)=>[u,v*PI*2/5]):grid(2,6,(u,v)=>[u/2,v*PI/3])
 gl.bindBuffer(gl.ARRAY_BUFFER,gpu)
 for(let i=1;i<=8;i++)attr(i,4,128,(i-1)*16)
 const strand=gl.getUniformLocation(pipe,'strand')
 const normalize=v=>{const d=Math.hypot(...v)||1;return v.map(x=>x/d)}
 const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
 const shadow=document.createElement('canvas')
 shadow.width=shadow.height=1024
 const ctx=shadow.getContext('2d',{alpha:false})
 const tex=gl.createTexture()
 gl.activeTexture(gl.TEXTURE5)
 gl.bindTexture(gl.TEXTURE_2D,tex)
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
 for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
 gl.activeTexture(gl.TEXTURE0)
 const slider=document.querySelector('#years'),readout=document.querySelector('#year')
 const play=document.querySelector('#play'),stats=document.querySelector('#state')
 let year=stand.years.mature,playing=false,previous=-1,cursor=0
 let loads=!!book&&book.frames.length===1
 const isProof=()=>book?.frames[Math.floor(year)]?.label==='Validation'
 if(book){
   year=book.start??book.frames.length-1
   slider.step=.01
   const bar=document.querySelector('.marks')
   bar.replaceChildren()
   for(const [i,f] of book.frames.entries()){
     const button=document.createElement('button')
     button.dataset.time='wood'+i
     button.textContent=f.label
     bar.append(button)
     stand.years['wood'+i]=i
   }
   const mode=document.createElement('button')
   const label=()=>{mode.textContent=loads?'Natural':'Stress'}
   label()
   mode.id='stress'
   mode.onclick=()=>{loads=!loads;previous=-1;label()}
   bar.append(mode)
   stand.years.end=book.frames.length-1
   canvas.dataset.source=book.source
 }
 slider.max=stand.years.end
 function pause(){playing=false;play.textContent='Play'}
 function jump(t){pause();year=Number(t)}
 slider.oninput=()=>jump(slider.value)
 const marks=Array.from(document.querySelectorAll('[data-time]'))
 for(const m of marks)m.onclick=()=>jump(stand.years[m.dataset.time])
 play.onclick=()=>{
   if(playing)return pause()
   if(year>=stand.years.end)year=0
   playing=true;play.textContent='Pause'
 }
 function stroke(a,b,fade){
   const top=v=>Math.max(0,v[1]-16)
   const w=a[3]+b[3]
   const len=Math.min(1,Math.max(0,(a[1]-130)/400))
   ctx.strokeStyle='rgba(0,0,0,'+(fade*(1-len*.87))+')'
   ctx.lineWidth=w+2.
   ctx.beginPath()
   ctx.moveTo(a[0]-.76*top(a),a[2]+1.77*top(a))
   ctx.lineTo(b[0]-.76*top(b),b[2]+1.77*top(b))
   ctx.stroke()
 }
 const windows=new Map()
 let lastEye
 function update(dt,eye,dir){
   if(playing&&book){
     year=Math.min(stand.years.end,year+dt*(book.frames[Math.floor(year)+1]?.motion?.length ? .12:book.frames[Math.floor(year)+1]?.grow ? .2:.51))
     if(year>=stand.years.end)pause()
   }else if(playing){
     const near=stand.trees.some(t=>year>=t.fall-1.3&&year<=t.down)
     year=Math.min(stand.years.end,year+dt*(near?3.8:14))
     if(year>=stand.years.end)pause()
   }
   const frame=book?.frames[Math.floor(year)]
   const future=book?.frames[Math.floor(year)+1]
   const growth=future?.grow?(year%1):0
   const alive=growth>0?future:null
   const motion=book?.frames[Math.floor(year)+1]?.motion
   const elapsed=(year-Math.floor(year))*(motion?.length??0)
   const moving=elapsed>0?motion[Math.floor(elapsed)]:null
   const progress=(elapsed%1)**2
   let stream
   if(frame?.stream&&windowFactory&&eye){
     if(!windows.has(frame))windows.set(frame,windowFactory(frame.trees,[cx,ocean.datum,cz]))
     const velocity=eye.map((p,k)=>lastEye?(p-lastEye[k])/Math.max(.001,dt):0)
     lastEye=eye
     stream=windows.get(frame)(eye,velocity,dir)
     canvas.dataset.stream=JSON.stringify([stream.fine,stream.proxies,stream.forecast])
   }else lastEye=null
   if(previous===year&&!stream?.changed)return
   previous=year
   if(book)document.querySelector('#stress').textContent=isProof()?(loads?'Bearings':'Natural'):(loads?'Natural':'Stress')
   slider.value=year
   readout.textContent='Year '+Math.floor(alive?frame.year+growth*(alive.year-frame.year):frame?.year??year)
   for(const m of marks)m.setAttribute('aria-pressed',String(Math.abs(year-stand.years[m.dataset.time])<.01))
   let tall=0,dead=0,down=0,covered=0
   cursor=0
   const s=shadow.width/(half*2)
   ctx.setTransform(s,0,0,s,shadow.width/2,shadow.height/2)
   ctx.fillStyle='white';ctx.fillRect(-half,-half,half*2,half*2)
   ctx.lineCap='round'
   for(const t of (moving??alive?.trees??stream?.trees??frame?.trees??stand.trees)){
     const state=frame?{growth:1,phase:'fallen',rot:t.root?0:1}:sample(t,year)
     if(!state.growth)continue
     if(state.phase==='reclaimed')covered++
     else if(state.phase==='fallen')down++
     else if(state.phase==='dead'||state.phase==='falling')dead++
     else tall++
     let path=t.path
     if(t.root&&alive){
       const u=growth*growth*(3-2*growth)
       const p=t.start
       path=path.map(q=>[p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u,p[2]+(q[2]-p[2])*u,
         q[3]*Math.sqrt(u),...q.slice(4)])
     }
     const pts=(path??line(t,state)).map(([x,y,z,r,f,d,w,end])=>[x-cx,y+(moving?(end-y)*progress:0)-ocean.datum,z-cz,r,f,d??0,w??0])
     let last,axis
     function ring(a,b,cap){
       for(const q of [a.p,b.p,a.r,b.r,a.n,b.n]){
         data.set(q,cursor);cursor+=4
       }
       data.set([t.phase,state.rot,t.height,cap,...a.tr,...b.tr],cursor);cursor+=8
     }
     for(let i=0;i<pts.length;i++){
       const p=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)]
       const tangent=normalize([b[0]-a[0],b[1]-a[1],b[2]-a[2]])
       axis=normalize(cross(tangent,cross(axis??[sin(t.direction),0,-cos(t.direction)],tangent)))
       const cur={p:p.slice(0,4),r:[...axis,p[4]],n:[...tangent,t.path?i*t.height/(pts.length-1):t.axis[i][0]],tr:[p[5],(isProof()?!loads:loads)?p[6]:0]}
       const centre={...cur,p:[p[0],p[1],p[2],0]}
       if(i===0)ring(centre,cur,-1)
       if(last){
         ring(last,cur,0)
         if(i%3===0||i===pts.length-1)stroke(pts[i-1-((i-1)%3)],p,.41)
       }
       if(i===pts.length-1)ring(cur,centre,1)
       last=cur
     }
   }
   canvas.dataset.frame=frame?.label??''
   stats.textContent=frame?frame.note+(loads&&!isProof()?'  /  Teal to amber shows increasing stress':''):tall+' growing or standing   /   '+dead+' dead or falling   /   '+down+' fallen   /   '+covered+' reclaimed'
   canvas.dataset.year=String(year)
   canvas.dataset.stand=JSON.stringify([tall,dead,down,covered])
   gl.bindBuffer(gl.ARRAY_BUFFER,gpu)
   if(cursor)gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,cursor)
   gl.activeTexture(gl.TEXTURE5)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,shadow)
   gl.activeTexture(gl.TEXTURE0)
 }
 return {update,pause,draw(use){
   if(!cursor)return
   use(pipe)
   gl.uniform1f(strand,0)
   gl.bindVertexArray(stem.vao)
   gl.drawElementsInstanced(gl.TRIANGLES,stem.count,gl.UNSIGNED_INT,0,cursor/32)
   if(book||year>stand.trees[0].down){
     gl.bindVertexArray(threads.vao)
     for(let j=1;j<=(windowFactory?2:10);j++){
       gl.uniform1f(strand,j)
       gl.drawElementsInstanced(gl.TRIANGLES,threads.count,gl.UNSIGNED_INT,0,cursor/32)
     }
   }
 }}
}
