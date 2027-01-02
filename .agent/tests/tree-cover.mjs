// Reproject the fixed Pass 01 crown targets. Each pair uses identical
// branch geometry, view direction, alpha cutout and 72% inner-crown mask.
// Excludes sky, flight corridors, trunks, weather and neighbouring trees.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {local} from '../app/store.mjs'
import {growthSlots} from '../../source/src/regions/woven.js'
import {foliageTemplate} from '../../source/src/regions/foliage-instances.js'
import {makeConfig,siteAt} from '../../source/src/regions/atlas.js'
import {currentRecipe} from '../../source/src/living/foundations.js'
import {createTerrain} from '../../source/src/regions/routes.js'
import {planCanopy,canopyMesh} from '../../source/src/regions/dense.js'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const atlas=readFileSync('source/src/forest/fronds.js','base64')
const ref=local('references/tree-views.json')
const cfg=makeConfig(ref.seed,currentRecipe),ter=createTerrain(cfg)
const directory='evidence/tree-pass02/'
const rows=[],templates=[0,1,2].map(i=>foliageTemplate(i,0))
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH})
try{
  const page=await browser.newPage()
  await page.evaluate(async file=>{
    const {frondMap}=await import('data:text/javascript;base64,'+file)
    const canvas=document.createElement('canvas'),n=512
    canvas.width=canvas.height=n
    const gl=canvas.getContext('webgl2',{antialias:false})
    const p=gl.createProgram()
    for(const [type,src] of [[gl.VERTEX_SHADER,`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 tile;
out vec3 v;
void main(){gl_Position=vec4(pos.xy,0.,1.);v=tile;}`],
      [gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;
in vec3 v;
out vec4 color;
uniform sampler2D leaves;
void main(){
 vec2 t=(vec2(mod(v.z,2.),floor(v.z*.5))+clamp(v.xy,.003,.997))*.5;
 if(texture(leaves,t).a<.32)discard;
 color=vec4(1.);
}`]]){
      const shader=gl.createShader(type)
      gl.shaderSource(shader,src);gl.compileShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(p,shader)
    }
    gl.linkProgram(p);gl.useProgram(p)
    frondMap(gl)
    gl.uniform1i(gl.getUniformLocation(p,'leaves'),10)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    for(const i of [0,1]){
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)
    }
    gl.viewport(0,0,n,n)
    const mask=[]
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      if((x+.5-n/2)**2+(y+.5-n/2)**2<(n*.36)**2)mask.push((y*n+x)*4)
    }
    const pixels=new Uint8Array(n*n*4)
    window.coverage=parts=>{
      gl.clear(gl.COLOR_BUFFER_BIT)
      const gaps=parts.map(part=>{
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(part),gl.STREAM_DRAW)
        gl.drawArrays(gl.TRIANGLES,0,part.length/6)
        gl.readPixels(0,0,n,n,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
        if(gl.getError()||gl.isContextLost())throw Error('Alpha projection failed')
        return mask.reduce((sum,i)=>sum+(pixels[i]===0),0)
      })
      return {pixels:mask.length,before:gaps[0],after:gaps[1]}
    }
  },atlas)
  for(const row of ref.rows){
    const id=row.target?.id
    if(!id||!/^[-\d]+:[-\d]+:[-\d]+\//.test(id))continue
    const site=siteAt(cfg,...id.split('/')[0].split(':').map(Number))
    const plan=planCanopy(site,ter.terrain(site,1).stand)
    const b=plan.buds.find(v=>v.id===id)
    if(!b)continue
    const [x,y,z]=b.at
    const dx=x+site.x-row.pose[0],dy=y+site.y-row.pose[1],dz=z+site.z-row.pose[2]
    const flat=Math.hypot(dx,dz)||1,l=Math.hypot(dx,dy,dz)
    const parts=[[],[]]
    function add(out,m,at=[0,0,0],size=1,yaw=0){
      const c=Math.cos(yaw),s=Math.sin(yaw)
      for(let i=0;i<m.length;i+=10){
        if(m[i+8]<31||m[i+8]>34)continue
        const X=at[0]+size*(c*m[i]+s*m[i+2])-x
        const Y=at[1]+size*m[i+1]-y
        const Z=at[2]+size*(c*m[i+2]-s*m[i])-z
        out.push((X*dz-Z*dx)/(flat*b.r),(Y*flat-(X*dx+Z*dz)*dy/flat)/(l*b.r),0,
          m[i+6],m[i+7],m[i+8]-31)
      }
    }
    add(parts[0],canopyMesh({...plan,buds:[b],weave:null},0))
    const slots=growthSlots({...plan.weave,fans:plan.weave.fans.filter(f=>f.id===id),links:[],beds:[]})
    for(let j=0;j<slots.length;j+=7)add(parts[1],templates[slots[j+6]],slots.subarray(j,j+3),slots[j+3],slots[j+4])
    rows.push({n:row.n,id,r:b.r,slots:slots.length/7,...await page.evaluate(p=>window.coverage(p),parts)})
  }
}finally{await browser.close()}
assert.ok(rows.length>=3)
const sum=k=>rows.reduce((a,b)=>a+b[k],0)
const total={views:rows.length,pixels:sum('pixels'),before:sum('before'),after:sum('after'),gapReduction:1-sum('after')/sum('before')}
console.log(total)
writeFileSync(directory+'coverage.json',JSON.stringify({total,rows},null,2)+'\n')
assert.ok(total.gapReduction>=.4,'Unintended inner crown gaps')
