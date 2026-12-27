"use strict";
const $=id=>document.getElementById(id),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const scene=$('scene');
let renderer,mesh,current=0,spin=0,yaw=0,pitch=.06,targetYaw=0,targetPitch=.06,enterAt=0;
const room=new T.Scene(),camera=new T.OrthographicCamera(-3,3,3,-3,.1,50),ray=new T.Raycaster();
camera.position.set(0,0,9);camera.updateMatrixWorld();
const marks=Array.from({length:10},()=>new T.Vector4(0,0,0,0));
const uniform={force:{value:0},damage:{value:0},hit:{value:new V()},zones:{value:marks},seed:{value:0}};
const candy=new T.ShaderMaterial({
 vertexColors:true,uniforms:uniform,
 vertexShader:`
 uniform float force;
 uniform vec3 hit;
 varying vec3 localP,worldN,pigment;
 void main(){
  localP=position;
  vec3 p=(modelMatrix*vec4(position,1.)).xyz;
  vec3 n=normalize(normalMatrix*normal);
  vec3 delta=p-hit;
  // Indent under the fingertip; the filling bulges around the contact patch.
  float rr=dot(delta,delta);
  float a=force*exp(-4.45*rr);
  float rim=force*exp(-21.*(rr-.37)*(rr-.37));
  float soft=force*exp(-1.1*rr);
  p.z+=.065*rim-a*.43;
  p.xy+=delta.xy*(.19*soft+.07*rim);
  p.x*=1.+force*.122;
  p.z*=1.+force*.074;
  p.y-=(p.y+1.72)*force*.173;
  n.xy-=delta.xy*(3.8*a-2.72*(rr-.37)*rim)*n.z;
  n.y*=1.+force*.23;
  worldN=normalize(n);
  pigment=color;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
 fragmentShader:`
 varying vec3 localP,worldN,pigment;
 uniform float damage,seed;
 uniform vec4 zones[10];
 vec3 rand3(vec3 p){
  p=fract(p*vec3(.1031,.11369,.13787));
  p+=dot(p,p.yxz+19.19);
  return fract((p.xxy+p.yxx)*p.zyx);
 }
 vec3 cells(vec3 p){
  vec3 i=floor(p),f=fract(p);
  float d1=10.,d2=10.,k=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
   vec3 n=vec3(float(x),float(y),float(z));
   vec3 r=rand3(i+n),v=n+.12+.76*r-f;
   float d=dot(v,v);
   if(d<d1){d2=d1;d1=d;k=r.y;}else d2=min(d2,d);
  }
  return vec3(sqrt(d2)-sqrt(d1),k,d1);
 }
 void main(){
  vec3 n=normalize(worldN), c=pigment;
  float split=0.,edge=0.,inside=0.,recess=0.;
  if(damage>.001){
   float spread=-10.;
   for(int j=0;j<10;j++){
    vec4 z=zones[j];
    if(z.w>.001)spread=max(spread,z.w-distance(z.xyz,localP));
   }
   if(spread>-.09){
    vec3 cellP=localP*4.45+seed;
    cellP+=.031*sin(cellP.zxy*6.7)+.042*sin(cellP.yzx*3.8);
    vec3 f=cells(cellP);
    float v=smoothstep(-.053,.14,spread+.082*(f.y-.5));
    float stress=smoothstep(.015,.68,spread);
    float w=.008+.028*stress;
    // Hairline shadow and a raised, reflective sugar edge. Angular chips
    // lift away first near the center, exposing a matte, porous filling.
    split=v*(1.-smoothstep(w,w+.033,f.x));
    edge=v*(1.-smoothstep(w+.013,w+.086,f.x));
    inside=v*smoothstep(.27,.41,spread-.55*f.y);
    recess=inside*(1.-smoothstep(.0,.21,f.x));
    n=normalize(n+v*(1.-inside)*vec3((f.y-.5)*.41,(f.z-.35)*.29,0.));
    vec3 crumb=rand3(floor(localP*139.));
    n=normalize(n+inside*(crumb-.5)*.16);
    c=mix(c,mix(c,vec3(1.,.89,.81),.38)+.068*(crumb.x-.5),inside);
    edge*=1.-inside;
    split*=1.-inside*.83;
   }
  }
  float ndl=dot(n,normalize(vec3(-.47,.76,.62)));
  float rim=pow(1.-clamp(n.z,0.,1.),2.);
  vec3 base=c*(vec3(.78,.71,.81)+.31*ndl+.055*n.y);
  base+=vec3(.065,.029,.042)*max(0.,-n.y);
  float a=max(0.,dot(n,normalize(vec3(-.32,.49,1.))));
  float b=max(0.,dot(n,normalize(vec3(.68,.32,.71))));
  float h=max(0.,dot(n,normalize(vec3(-.59,.27,.8))));
  vec3 gloss=vec3(1.,.95,.93)*(.19*pow(a,13.)+.64*pow(a,175.)+.28*pow(h,290.));
  gloss+=vec3(.82,.88,1.)*(.44*pow(b,99.)+.11*pow(b,16.));
  gloss+=rim*mix(vec3(.92,.42,.68),vec3(.55,.81,.96),n.x*.5+.5)*.77;
  gloss+=vec3(.63,.39,.59)*pow(max(n.y,0.),14.);
  // Long softbox reflection and a cool reflected edge from the skyline.
  vec3 refl=reflect(vec3(0.,0.,-1.),n);
  gloss+=vec3(.86,.94,1.)*.19*exp(-42.*pow(abs(refl.y-.49),2.)-6.*pow(abs(refl.x+.52),2.));
  float sheen=pow(max(0.,dot(n,normalize(vec3(.24,-.46,.88)))),24.);
  base+=vec3(.074,.035,.052)*sheen;
  vec3 outc=base+gloss*(1.-inside*.93);
  outc=mix(outc,vec3(1.,.945,.86),edge*.66);
  outc=mix(outc,c*vec3(.34,.19,.25),split*.92);
  outc*=1.-.25*recess;
  gl_FragColor=vec4(outc,1.);
 }`
});
let bits=[],clockTime=0,modelHeight=400,stageY=0;
const chips=Array.from({length:8},(_,j)=>{
 const rim=[],n=4+j%3;
 for(let k=0;k<n;k++){
  const phi=(k+.22*Math.random())*Math.PI*2/n,r=.64+.54*Math.random();
  rim.push(new T.Vector2(r*Math.cos(phi),r*Math.sin(phi)))
 }
 const geo=new T.ExtrudeGeometry(new T.Shape(rim),{depth:.115,bevelSize:.031,bevelThickness:.028,bevelSegments:1});
 geo.center();return geo
});
const shardMat=[0xfff1ce,0xffdae2,0xff91ca].map(color=>new T.MeshPhongMaterial({color,side:T.DoubleSide,flatShading:true,shininess:85}));
room.add(new T.HemisphereLight(0xfffaff,0xffb7df,2.2));const sun=new T.DirectionalLight(0xffffff,2.31);sun.position.set(-2,4,2);room.add(sun);
function scatter(p,count,weight){
 for(let i=0;i<count;i++){
  if(bits.length>=65)break;
  let mat=shardMat[Math.random()>.35?2:i%2];
  let shard=new T.Mesh(chips[i%chips.length],mat);
  shard.position.copy(p);shard.position.z+=.09;
  let r=(.018+.068*Math.random())*(.73+weight*.64),dir=Math.random()*6.283,s=.59+Math.random()*1.04;
  shard.scale.set(r,r*(.5+Math.random()*.57),r);
  shard.rotation.set(Math.random()*2,Math.random()*2,dir);
  let vel=new V(Math.cos(dir)*s,Math.sin(dir)*s*.53+.64+Math.random()*.58,.25+Math.random()*.85);
  room.add(shard);bits.push({shard,vel,age:0,roll:3+Math.random()*10,bounced:false})
 }
}
function clearBits(){for(let p of bits)room.remove(p.shard);bits=[]}
function resize(){
 if(!renderer)return;
 let w=innerWidth,h=innerHeight;
 renderer.setPixelRatio(Math.min(2,devicePixelRatio,1900/Math.max(w,h)));
 renderer.setSize(w,h,false);
 let base=$('base').getBoundingClientRect();
 // The stage is aligned to the CSS platform and the carousel controls.
 stageY=$('left').getBoundingClientRect().top+$('left').offsetHeight/2;
 modelHeight=Math.max(88,(base.top+base.height*.5-stageY)*2);
 let unit=3.46/modelHeight;
 Object.assign(camera,{left:-w/2*unit,right:w/2*unit,top:stageY*unit,bottom:(stageY-h)*unit});camera.updateProjectionMatrix();
}
function initEngine(){
 if(renderer)return true;
 try{renderer=new T.WebGLRenderer({canvas:scene,alpha:true,antialias:true,powerPreference:'high-performance'});}
 catch{notice('3D 画面需要 WebGL，请用开启硬件加速的浏览器打开');return false}
 resize();return true
}
let pressure=0,speed=0,cracks=0,pointer=null,held=false,space=false;
let presses=0,steps=0,nextCrunch=0,restoreAt=0,pressTime=0,activeMark=-1;
const radii=new Float32Array(10);
function resetShell(){
 cracks=presses=steps=restoreAt=nextCrunch=0;
 activeMark=-1;pointer=null;held=space=false;
 marks.forEach(m=>m.set(0,0,0,0));radii.fill(0);
 uniform.damage.value=uniform.force.value=pressure=speed=0;clearBits();
}
function showToy(id){
 resetShell();current=(id+cast.length)%cast.length;
 if(mesh){room.remove(mesh);mesh.geometry.dispose()}
 mesh=new T.Mesh(sculpture(current),candy);room.add(mesh);
 targetYaw=yaw=current===0?-.54:-.092;spin=0;targetPitch=pitch=.065;
 enterAt=performance.now();mesh.rotation.order='YXZ';
 shardMat[2].color.set('#'+cast[current][2]);
 const [name,en,,date,city]=cast[current];
 $('name').textContent=name;$('serial').textContent=(current?String(current).padStart(2,'0'):'★')+'  ·  '+en;
 $('birth').textContent=date+(city?'  /  '+city:'');
 try{localStorage.setItem('roman-id',current)}catch{}
}
function hitTest(x,y){
 if(!mesh)return;
 mesh.updateMatrixWorld();
 ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera);
 const touch=ray.intersectObject(mesh)[0];
 return touch?.point;
}
function squeeze(p){
 if(!p)return;
 const now=performance.now();
 if(!presses)uniform.seed.value=Math.random()*37;
 pressTime=now;held=true;steps=0;
 uniform.hit.value.copy(p);
 speed=Math.max(speed,1.45);
 if(presses>=10){restoreAt=now+3600;return}
 // Count releases, never timer ticks, towards full fracture.
 const pos=mesh.worldToLocal(p.clone());
 activeMark=presses++;
 marks[activeMark].set(pos.x,pos.y,pos.z,.001);
 cracks=presses/10;
 if(presses===10)restoreAt=now+4500;
 crunch(now);mark(current)
}
function crunch(now){
 steps++;
 nextCrunch=now+(steps===1?487:622);
 const last=activeMark,reach=.39+.128*last+.00383*last*last*last;
 radii[last]=reach+(steps-1)*.108;
 const intensity=clamp(.13+cracks*.63+.072*steps,0,1);
 noise(intensity);
 const p=uniform.hit.value.clone();
 p.y-=(p.y+1.72)*pressure*.173;p.x*=1+pressure*.122;
 scatter(p,Math.ceil(2+intensity*5),intensity);
 if(navigator.vibrate)navigator.vibrate(Math.round(intensity*11+4))
}
function tick(now,dt){
 if(!mesh||$('world').hidden)return;
 if(pointer&&!pointer.moved&&!pointer.pressed&&now-pointer.at>145){pointer.pressed=true;squeeze(pointer.hit)}
 if(held&&steps>0&&steps<3&&now>=nextCrunch)crunch(now);
 if(restoreAt&&now>=restoreAt&&!held){radii.fill(0);cracks=0;restoreAt=0;presses=0}
 let target=held?(.41+.29*Math.min(1,(now-pressTime)/1150)+.26*cracks):0;
 for(let i=0;i<5;i++){
  const spring=held?97:86,damping=held?17:12.5;
  speed+=((target-pressure)*spring-speed*damping)*dt/5;pressure+=speed*dt/5
 }
 uniform.force.value=pressure;
 uniform.damage.value+=(cracks-uniform.damage.value)*(1-Math.exp(-dt*6));
 for(let j=0;j<marks.length;j++){
  const m=marks[j];m.w+=(radii[j]-m.w)*(1-Math.exp(-dt*(radii[j]?5.25:3.2)))
 }
 if(!pointer&&!held){targetYaw+=spin*dt;spin*=Math.exp(-dt*5.7)}
 yaw+=(targetYaw-yaw)*(1-Math.exp(-dt*22));pitch+=(targetPitch-pitch)*(1-Math.exp(-dt*19));
 let t=Math.max(0,(now-enterAt)/1000);
 mesh.scale.setScalar(1-.46*Math.exp(-t*10)*Math.cos(t*12));
 mesh.rotation.set(pitch,yaw+.019*Math.sin(t*1.9),0,'YXZ');mesh.position.y=.022*Math.sin(t*2.81);
 $('base').firstElementChild.style.transform='scaleX('+(1+pressure*.28)+')';
 for(let i=bits.length-1;i>=0;i--){
  let p=bits[i];p.age+=dt;p.vel.y-=6.9*dt;p.shard.position.addScaledVector(p.vel,dt);
  if(p.shard.position.y< -1.722 && Math.abs(p.shard.position.x)<1.77){
   p.shard.position.y=-1.722;p.vel.y=p.bounced?0:-p.vel.y*.245;p.bounced=true;
   p.vel.x*=.66;p.vel.z*=.62;p.roll*=.5
  }
  p.shard.rotation.x+=dt*p.roll;p.shard.rotation.z+=dt*p.roll*.69;
  if(p.age>1.02)p.shard.scale.multiplyScalar(Math.exp(-dt*7));
  if(p.age>1.57){room.remove(p.shard);bits.splice(i,1)}
 }
 renderer.render(room,camera)
}
scene.onpointerdown=e=>{
 if(pointer||e.button!==0)return;
 unlockAudio();scene.setPointerCapture(e.pointerId);spin=0;
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.clientX,at:performance.now(),hit:hitTest(e.clientX,e.clientY),sy:targetYaw,sp:targetPitch}
};
scene.onpointermove=e=>{
 if(pointer?.id!==e.pointerId)return;
 let p=pointer,dx=e.clientX-p.x,dy=e.clientY-p.y;
 if(!p.pressed&&Math.hypot(dx,dy)>7)p.moved=true;
 if(p.moved||(!p.hit&&p.pressed)){
  targetYaw=p.sy+dx*5/modelHeight;targetPitch=clamp(p.sp+dy*4/modelHeight,-1.31,1.31);
  spin=clamp((e.clientX-p.last)*110/modelHeight,-4,4);p.last=e.clientX
 }else if(held&&p.hit){
  uniform.hit.value.x=p.hit.x+clamp(dx*3.46/modelHeight,-.32,.32);
  uniform.hit.value.y=p.hit.y-clamp(dy*3.46/modelHeight,-.32,.32);
 }
};
function lift(e){
 if(pointer?.id!==e.pointerId)return;
 if(!pointer.moved&&!pointer.pressed&&e.type==='pointerup'){squeeze(pointer.hit);if(pointer.hit)speed=6.8}
 pointer=null;held=false
}
scene.onpointerup=scene.onpointercancel=scene.onlostpointercapture=lift;
scene.oncontextmenu=e=>e.preventDefault();
window.addEventListener('blur',()=>{pointer=null;space=held=false});
window.addEventListener('resize',()=>{if(!$('world').hidden)resize()});
