
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

const isMobile=/Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&innerWidth<1200);
const MAP=480,PARAMS=new URLSearchParams(location.search);
let FACE_FLIP=(localStorage.getItem('gty_face')??'1')==='1';
const IS_ULTRA=(()=>{try{return localStorage.getItem('gty_q')==='ultra';}catch(e){return false;}})();
const FOG_FAR=IS_ULTRA?215:178,CULL=FOG_FAR;
const PLANT={x:620,z:0,w:46,d:34};
const YH={x:-150,z:-100},SET={x:-150,z:-92},TRIPOD={x:-150,z:-86};
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rand=(a,b)=>a+Math.random()*(b-a);
const lerp=(a,b,t)=>a+(b-a)*t;
let _s=987654321;const R=()=>((_s=Math.imul(_s,1664525)+1013904223)>>>0)/4294967296;
const tmpV=new THREE.Vector3(),tmpV2=new THREE.Vector3(),tmpV3=new THREE.Vector3(),tmpE=new THREE.Euler(),tmpQ=new THREE.Quaternion();
const loader=new GLTFLoader();
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const inForest=(x,z)=>x<-136&&z<-136;
const inPlant=(x,z)=>Math.abs(x-PLANT.x)<42&&Math.abs(z-PLANT.z)<34;

(function(){const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');
 const im=g.createImageData(96,96);for(let i=0;i<im.data.length;i+=4){const v=Math.random()*255|0;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255;}
 g.putImageData(im,0,0);const d=document.createElement('div');d.id='grain';d.style.backgroundImage=`url(${c.toDataURL()})`;document.body.appendChild(d);
 const v=document.createElement('div');v.id='vignette';document.body.appendChild(v);})();

/* ============ RENDER ============ */
const TIERS={
 low :{pr:.8 ,shadow:0   ,post:false,parts:.45,rain:420 ,trees:100,npc:12,traffic:4 ,parked:9 ,motes:0  ,flare:false},
 med :{pr:1.15,shadow:1024,post:true ,parts:.75,rain:820 ,trees:145,npc:18,traffic:5 ,parked:12,motes:180,flare:true},
 high:{pr:Math.min(devicePixelRatio||1,2),shadow:2048,post:true,parts:1,rain:1500,trees:190,npc:24,traffic:6,parked:14,motes:420,flare:true},
 ultra:{pr:Math.min(Math.max(devicePixelRatio||1,1)*1.35,2.5),shadow:4096,post:true,parts:1.4,rain:2600,trees:270,npc:28,traffic:7,parked:14,motes:700,flare:true}};
function autoTier(){const cores=navigator.hardwareConcurrency||4,mem=navigator.deviceMemory||4;
 if(isMobile)return (cores<=4||mem<=3)?'low':'med';return (cores<=4||mem<=4)?'med':'high';}
let tierName=(localStorage.getItem('gty_q')||'auto');
let Q=TIERS[tierName==='auto'?autoTier():tierName]||TIERS.med;
function resolveTier(){const t=tierName==='auto'?autoTier():tierName;Q=TIERS[t]||TIERS.med;return t;}
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',stencil:false});
renderer.setPixelRatio(Q.pr);renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
renderer.shadowMap.enabled=Q.shadow>0;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const ANISO=Math.min(tierName==='ultra'?16:(Q.shadow?8:2),renderer.capabilities.getMaxAnisotropy());
const scene=new THREE.Scene();
const fogCol=new THREE.Color(0xe9e2c9);
scene.fog=new THREE.Fog(fogCol,34,FOG_FAR);
const camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.1,1600);camera.position.set(0,6,12);
const sun=new THREE.DirectionalLight(0xfff1d6,3.3);sun.position.set(60,95,40);
if(Q.shadow){sun.castShadow=true;sun.shadow.mapSize.set(Q.shadow,Q.shadow);
 const s=sun.shadow.camera;s.left=-64;s.right=64;s.top=64;s.bottom=-64;s.near=20;s.far=300;
 sun.shadow.bias=-.0004;sun.shadow.normalBias=.05;}
scene.add(sun,sun.target);
const hemi=new THREE.HemisphereLight(0xa8c8ff,0x8a7a66,.5);scene.add(hemi);
const moon=new THREE.DirectionalLight(0x9fc4ff,0);moon.position.set(-60,70,-40);scene.add(moon,moon.target);
const rim=new THREE.DirectionalLight(0x88bbff,.6);rim.position.set(-50,30,-60);scene.add(rim);
const flashLight=new THREE.PointLight(0xffd08a,0,30,2);scene.add(flashLight);
const blasts=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
const Grade={uniforms:{tDiffuse:{value:null},uWet:{value:0},uNight:{value:0},uTime:{value:0},
 uAspect:{value:innerWidth/innerHeight},uSharp:{value:0},uRes:{value:new THREE.Vector2(innerWidth,innerHeight)},uB0:{value:blasts[0]},uB1:{value:blasts[1]},uB2:{value:blasts[2]},uGrain:{value:.045}},
vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
fragmentShader:`varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uWet,uNight,uTime,uAspect,uGrain,uSharp;uniform vec2 uRes;
uniform vec3 uB0,uB1,uB2;
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
 vec2 uv=vUv;vec3 B[3];B[0]=uB0;B[1]=uB1;B[2]=uB2;
 for(int i=0;i<3;i++){float s=B[i].z;
  if(s>0.002){vec2 d=(uv-B[i].xy)*vec2(uAspect,1.0);float r=length(d);
   float w=exp(-r*7.0)*s;uv+=normalize(d+1e-5)*sin(r*54.0-uTime*15.0)*w*0.022;}}
 vec2 q=uv-0.5;float ca=dot(q,q)*(0.0045+uWet*0.004+0.004*uNight);
 vec3 c;
 c.r=texture2D(tDiffuse,uv+q*ca).r;c.g=texture2D(tDiffuse,uv).g;c.b=texture2D(tDiffuse,uv-q*ca).b;
 if(uSharp>0.0){vec2 px=1.0/uRes;vec3 bl=(texture2D(tDiffuse,uv+vec2(px.x,0.0)).rgb+texture2D(tDiffuse,uv-vec2(px.x,0.0)).rgb+texture2D(tDiffuse,uv+vec2(0.0,px.y)).rgb+texture2D(tDiffuse,uv-vec2(0.0,px.y)).rgb)*0.25;
  c+=clamp(c-bl,-0.12,0.12)*uSharp;}
 float l=dot(c,vec3(.299,.587,.114));
 c=mix(vec3(l),c,1.15+uNight*.14);c=(c-0.5)*1.075+0.5;
 c+=vec3(.014,.017,.032)*(1.0-l);c+=vec3(.026,.017,.004)*l;
 c=mix(c,c*vec3(.84,.9,1.1),uNight*.5);c+=vec3(.0,.018,.045)*uWet*uNight;
 float v=smoothstep(1.05,.32,length(q*vec2(1.0,1.12)));c*=mix(.62,1.0,v);
 c+=(hs(uv*vec2(1024.0,768.0)+fract(uTime))-.5)*uGrain;
 gl_FragColor=vec4(c,1.0);}`};
let composer=null,gradePass=null;
const PPK=()=>tierName==='ultra'?Q.pr:1;
function buildComposer(){
 if(composer){try{composer.dispose();}catch(e){}composer=null;gradePass=null;}
 if(!Q.post)return;
 const ul=tierName==='ultra',k=ul?Q.pr:1;
 const rt=new THREE.WebGLRenderTarget(Math.round(innerWidth*k),Math.round(innerHeight*k),{samples:ul?4:0,type:THREE.HalfFloatType});
 composer=new EffectComposer(renderer,rt);
 composer.addPass(new RenderPass(scene,camera));
 composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth*k,innerHeight*k),ul?.55:(tierName==='high'?.5:.34),ul?.72:.66,ul?.8:.78));
 gradePass=new ShaderPass(Grade);composer.addPass(gradePass);
 gradePass.uniforms.uSharp.value=ul?.7:0;gradePass.uniforms.uRes.value.set(innerWidth*k,innerHeight*k);if(ul)gradePass.uniforms.uGrain.value=.03;
 composer.addPass(new OutputPass());}
buildComposer();

/* ============ CIELO ============ */
const OCT=isMobile?3:(tierName==='ultra'?5:4);
const skyUni={uSun:{value:new THREE.Vector3(.45,.78,.32)},uTime:{value:0},uFog:{value:fogCol},uDay:{value:1},uRain:{value:0}};
const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:skyUni,
vertexShader:'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
fragmentShader:`varying vec3 vD;uniform vec3 uSun;uniform float uTime,uDay,uRain;uniform vec3 uFog;
float h21(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.5);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
float a=h21(i),b=h21(i+vec2(1,0)),c=h21(i+vec2(0,1)),d=h21(i+vec2(1,1));return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<${OCT};i++){v+=a*vn(p);p*=2.03;a*=.5;}return v;}
void main(){vec3 d=normalize(vD);float h=clamp(d.y,0.,1.);
float dusk=smoothstep(.34,.0,abs(uSun.y));
vec3 zen=mix(vec3(.014,.024,.07),vec3(.20,.43,.86),uDay);
vec3 hor=mix(vec3(.05,.07,.15),vec3(.91,.90,.83),uDay);
zen=mix(zen,vec3(.20,.15,.42),dusk*.85);hor=mix(hor,vec3(1.,.43,.15),dusk*.9);
vec3 c=mix(hor,zen,pow(h,.55));
float s=max(dot(d,uSun),0.);
c+=vec3(1.,.93,.74)*pow(s,900.)*9.*smoothstep(-.08,.05,uSun.y);
c+=vec3(1.,.62,.3)*pow(s,10.)*.36*(uDay+dusk);
c+=vec3(1.,.85,.6)*pow(s,2.2)*.06*uDay;
vec3 md=-uSun;float m=max(dot(d,md),0.);
c+=vec3(.88,.92,1.)*pow(m,1800.)*7.*(1.-uDay);
c+=vec3(.34,.42,.62)*pow(m,42.)*.14*(1.-uDay);
if(uDay<.4&&d.y>0.){vec2 sp=d.xz/(d.y+.32)*46.;float st=h21(floor(sp));
 float tw=.55+.45*sin(uTime*2.2+st*60.);c+=vec3(.92,.96,1.)*step(.9963,st)*tw*(1.-uDay/.4)*1.7;}
if(d.y>.015){vec2 uv=d.xz/(d.y+.14)*1.5+vec2(uTime*.006,uTime*.003);
 float f=fb(uv*1.15);float f2=fb(uv*2.6+7.0);
 float cov=smoothstep(.50-uRain*.24,.74-uRain*.2,f*.75+f2*.25)*smoothstep(.015,.16,d.y);
 vec3 lit=mix(vec3(.09,.11,.19),vec3(1.,.99,.97),uDay);
 lit=mix(lit,vec3(1.,.55,.3),dusk*.7);lit=mix(lit,vec3(.19,.21,.26),uRain*.78);
 float rim2=pow(clamp(f-.5,0.,1.)*2.,2.)*.4*uDay;
 c=mix(c,lit+rim2,cov*(.92+uRain*.08));}
c=mix(c,vec3(.23,.26,.31)*(.22+.78*uDay),uRain*.42);
c=mix(uFog,c,smoothstep(-.02,.22,d.y));
gl_FragColor=vec4(c,1.);}`});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(850,32,18),skyMat));
let envRT=null;
function bakeEnv(){try{
 const es=new THREE.Scene();
 es.add(new THREE.Mesh(new THREE.SphereGeometry(50,16,10),skyMat));
 const g=new THREE.Mesh(new THREE.CircleGeometry(45,20),new THREE.MeshBasicMaterial({color:0x6b6252}));
 g.rotation.x=-Math.PI/2;g.position.y=-.5;es.add(g);
 for(let i=0;i<7;i++){const b=new THREE.Mesh(new THREE.BoxGeometry(3,rand(4,10),3),new THREE.MeshBasicMaterial({color:0xd8dde6}));
  const a=i/7*Math.PI*2;b.position.set(Math.cos(a)*22,3,Math.sin(a)*22);es.add(b);}
 const pm=new THREE.PMREMGenerator(renderer);const rt=pm.fromScene(es,.02);
 if(envRT)envRT.dispose();envRT=rt;scene.environment=rt.texture;pm.dispose();}catch(e){}}

/* ============ HELPERS ============ */
const GIG=new THREE.Color(.52,.42,.31),GIS=new THREE.Color(.55,.7,.92);
function gi(m,k=.6){if(!m.isMeshStandardMaterial)return m;
 m.onBeforeCompile=sh=>{sh.uniforms.g={value:GIG};sh.uniforms.s={value:GIS};sh.uniforms.k={value:k};
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vN;varying vec3 vP;')
   .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
    mat4 M=modelMatrix;
    #ifdef USE_INSTANCING
      M=modelMatrix*instanceMatrix;
    #endif
    vN=normalize(mat3(M)*objectNormal);vP=(M*vec4(transformed,1.)).xyz;`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vN;varying vec3 vP;\nuniform vec3 g;uniform vec3 s;uniform float k;')
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    {vec3 n=normalize(vN);float fd=clamp(-n.y,0.,1.),fu=clamp(n.y,0.,1.);
     float hA=exp(-max(vP.y,0.)*.13);
     reflectedLight.indirectDiffuse+=g*fd*k*(.4+.85*hA);
     reflectedLight.indirectDiffuse+=s*fu*k*.22;}`);};
 m.needsUpdate=true;return m;}
function std(o){const{giK,noGI,...r}=o;const m=new THREE.MeshStandardMaterial(r);
 m.envMapIntensity=o.envMapIntensity??.45;if(!noGI)gi(m,giK??.6);return m;}
function solid(src){const m=src.clone();m.transparent=false;m.opacity=1;m.alphaTest=0;m.depthWrite=true;
 m.blending=THREE.NormalBlending;m.side=THREE.DoubleSide;m.vertexColors=false;m.envMapIntensity=.55;
 for(const k of['map','normalMap','roughnessMap','metalnessMap','emissiveMap'])if(m[k])m[k].anisotropy=ANISO;
 return gi(m,.6);}
function tint(base,hex){const m=base.clone();m.color.set(hex);return gi(m,.6);}
function h2(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);}
function vn2(x,y){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
 const a=h2(xi,yi),b=h2(xi+1,yi),c=h2(xi,yi+1),d=h2(xi+1,yi+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
function fbm(x,y,o=4){let v=0,a=.5,f=1;for(let i=0;i<o;i++){v+=a*vn2(x*f,y*f);f*=2;a*=.5;}return v;}
function iTex(n,fill,post){const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');
 const im=g.createImageData(n,n),d=im.data;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4,p=fill(x/n,y/n);d[i]=p[0];d[i+1]=p[1];d[i+2]=p[2];d[i+3]=p[3]??255;}
 g.putImageData(im,0,0);if(post)post(g,n);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=ANISO;return t;}
function dTex(n,fill){const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');
 const im=g.createImageData(n,n),d=im.data;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4,p=fill(x/n,y/n);d[i]=p[0];d[i+1]=p[1];d[i+2]=p[2];d[i+3]=255;}
 g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;
 t.colorSpace=THREE.NoColorSpace;t.anisotropy=ANISO;return t;}
function nTex(n,hf,st=2.2){const h=new Float32Array(n*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)h[y*n+x]=hf(x/n,y/n);
 const at=(x,y)=>h[((y+n)%n)*n+((x+n)%n)];
 return dTex(n,(u,v)=>{const x=Math.floor(u*n),y=Math.floor(v*n);
  const dx=(at(x+1,y)-at(x-1,y))*st,dy=(at(x,y+1)-at(x,y-1))*st;
  let a=-dx,b=-dy,c=1;const l=Math.hypot(a,b,c);return[(a/l*.5+.5)*255,(b/l*.5+.5)*255,(c/l*.5+.5)*255];});}
function rTex(n,f){return dTex(n,(u,v)=>{const r=clamp(f(u,v),0,1)*255;return[r,r,r];});}
function chTex(ch,n=128){const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');
 g.font=`${n*.7}px serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(ch,n/2,n/2+n*.05);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function txTex(s,bg,fg,w=512,h=128,f=64){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
 if(bg){g.fillStyle=bg;g.fillRect(0,0,w,h);}
 g.font=`bold ${f}px Arial`;g.textAlign='center';g.textBaseline='middle';
 g.strokeStyle='rgba(0,0,0,.85)';g.lineWidth=f/7;g.strokeText(s,w/2,h/2);g.fillStyle=fg;g.fillText(s,w/2,h/2);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=ANISO;return t;}
function radTex(stops){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
 const r=g.createRadialGradient(32,32,1,32,32,31);for(const[o,col]of stops)r.addColorStop(o,col);
 g.fillStyle=r;g.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function streakTex(){const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d');
 const gr=g.createLinearGradient(0,0,0,256);
 gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.25,'rgba(255,255,255,.45)');
 gr.addColorStop(.65,'rgba(255,255,255,.14)');gr.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle=gr;g.fillRect(0,0,64,256);
 const gx=g.createLinearGradient(0,0,64,0);
 gx.addColorStop(0,'rgba(0,0,0,1)');gx.addColorStop(.5,'rgba(0,0,0,0)');gx.addColorStop(1,'rgba(0,0,0,1)');
 g.globalCompositeOperation='destination-out';g.fillStyle=gx;g.fillRect(0,0,64,256);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function smokeTex(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
 const im=g.createImageData(128,128),d=im.data;
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const u=x/128-.5,v=y/128-.5,r=Math.hypot(u,v)*2;
  const n=fbm(x/128*5,y/128*5,4);
  const a=clamp((1-r)*1.5,0,1)*(.45+n*.85);
  const i=(y*128+x)*4,l=200+n*55;
  d[i]=l;d[i+1]=l;d[i+2]=l;d[i+3]=clamp(a,0,1)*255;}
 g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function fireTex(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
 const im=g.createImageData(128,128),d=im.data;
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const u=x/128-.5,v=y/128-.5,r=Math.hypot(u,v)*2;
  const n=fbm(x/128*6+3,y/128*6,4);
  const core=clamp(1-r*1.15+n*.35,0,1);
  const i=(y*128+x)*4;
  d[i]=255;d[i+1]=clamp(90+core*185,0,255);d[i+2]=clamp(core*core*180,0,255);
  d[i+3]=clamp(core*1.4,0,1)*255;}
 g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function tagTex(name,id,color){const c=document.createElement('canvas');c.width=320;c.height=96;const g=c.getContext('2d');
 g.textAlign='center';g.font='bold 34px Arial';g.lineWidth=7;g.strokeStyle='rgba(0,0,0,.9)';
 g.strokeText(name,160,36);g.fillStyle=color;g.fillText(name,160,36);
 g.font='bold 20px ui-monospace,monospace';g.lineWidth=5;g.strokeText('#'+id,160,70);g.fillStyle='#ffd400';g.fillText('#'+id,160,70);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function paint(g,hex){const c=new THREE.Color(hex),n=g.attributes.position.count,a=new Float32Array(n*3);
 for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));return g;}
function box(w,h,d,x=0,y=0,z=0,ry=0){const g=new THREE.BoxGeometry(w,h,d);if(ry)g.rotateY(ry);g.translate(x,y,z);return g;}
const worldTargets=[];
function merge(list,mat,shadow=true){const m=new THREE.Mesh(BGU.mergeGeometries(list,false),mat);
 m.receiveShadow=shadow;if(Q.shadow)m.castShadow=shadow;scene.add(m);worldTargets.push(m);return m;}
function plane(w,l,x,z,mat,ry=0,y=.03){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,l),mat);
 m.rotation.set(-Math.PI/2,0,ry);m.position.set(x,y,z);m.receiveShadow=true;scene.add(m);worldTargets.push(m);return m;}
const AABB=[],CIRC=[];
const addBox=(x,z,hx,hz)=>AABB.push({x,z,hx,hz});
function blocked(x,z,r=1){for(const b of AABB){if(Math.abs(x-b.x)<b.hx+r&&Math.abs(z-b.z)<b.hz+r)return true;}return false;}
function collide(px,pz,r){let x=px,z=pz;
 for(const b of AABB){const cx=clamp(x,b.x-b.hx,b.x+b.hx),cz=clamp(z,b.z-b.hz,b.z+b.hz);
  const dx=x-cx,dz=z-cz,d2=dx*dx+dz*dz;if(d2<r*r){const d=Math.sqrt(d2)||.001;x=cx+dx/d*r;z=cz+dz/d*r;}}
 for(const c of CIRC){if(c.car)continue;const dx=x-c.x,dz=z-c.z,d=Math.hypot(dx,dz),rr=r+c.r;
  if(d<rr&&d>.001){x=c.x+dx/d*rr;z=c.z+dz/d*rr;}}
 return[x,z];}
function sprite(tex,x,y,z,s){const p=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));
 p.position.set(x,y,z);p.scale.setScalar(s);scene.add(p);return p;}
function blob(parent,s=1.5){const b=new THREE.Mesh(new THREE.PlaneGeometry(s,s),M.blob);
 b.rotation.x=-Math.PI/2;b.position.y=.02;parent.add(b);return b;}

/* ============ TEXTURAS ============ */
const TS=tierName==='ultra'?1536:(tierName==='high'?1024:(isMobile?384:768)),T2=512,NS=isMobile?192:384;
const TX={},HF={
asphalt:(u,v)=>fbm(u*26,v*26,5)*.7+fbm(u*110,v*110,3)*.3,
dirt:(u,v)=>fbm(u*12,v*12,5)*.8+fbm(u*48,v*48,3)*.2,
grass:(u,v)=>fbm(u*16,v*16,4)*.6+h2(u*700|0,v*700|0)*.4,
walk:(u,v)=>{const a=u*4%1,b=v*4%1;return(a<.05||b<.05?0:.55)+fbm(u*22,v*22,4)*.45;},
brick:(u,v)=>{const r=(v*10)|0,o=r%2?.5:0,x=(u+o)%1,c=x*5%1;return(v*10%1<.09||c<.06?0:.7)+fbm(u*40,v*40,3)*.3;},
chapa:(u,v)=>(Math.sin(u*Math.PI*30)*.5+.5)*.75+fbm(u*10,v*50,3)*.25,
conc:(u,v)=>fbm(u*11,v*11,5)*.75+fbm(u*60,v*60,3)*.25,
wood:(u,v)=>{const p=(v*6)|0,y=v*6%1;return(y<.07?0:.6)+fbm(u*4+p*9,v*60,4)*.4;},
plaza:(u,v)=>{const a=u*8%1,b=v*8%1;return(a<.06||b<.06?0:.7)+fbm(u*26,v*26,3)*.3;},
cont:(u,v)=>(Math.sin(u*Math.PI*32)*.5+.5)*.8+fbm(u*12,v*8,3)*.2,
roof:(u,v)=>fbm(u*28,v*28,4)};
const beaterCache=new Map();
function beaterTex(hex){
 if(beaterCache.has(hex))return beaterCache.get(hex);
 const base=new THREE.Color(hex);
 const t=iTex(256,(u,v)=>{
  const n=fbm(u*9,v*9,4),rust=fbm(u*5+3.7,v*5+1.2,5),chip=fbm(u*26,v*26,3),dirt=clamp((v-.55)*2.2,0,1);
  let r=base.r*255,g=base.g*255,b=base.b*255;const fade=.72+n*.5;r*=fade;g*=fade;b*=fade;
  if(rust>.60){const k=clamp((rust-.60)*3.4,0,1);r=r*(1-k)+(120+n*90)*k;g=g*(1-k)+(58+n*44)*k;b=b*(1-k)+(28+n*22)*k;}
  if(chip>.72){const k=(chip-.72)*3;r+=k*120;g+=k*118;b+=k*112;}
  const d=dirt*.35;r*=1-d*.4;g*=1-d*.45;b*=1-d*.5;
  return[clamp(r,0,255),clamp(g,0,255),clamp(b,0,255)];},
  (g,n)=>{g.strokeStyle='rgba(230,230,225,.35)';g.lineWidth=1;
   for(let i=0;i<26;i++){g.beginPath();const x=R()*n,y=R()*n;g.moveTo(x,y);g.lineTo(x+rand(-24,24),y+rand(-6,6));g.stroke();}
   g.fillStyle='rgba(60,40,25,.35)';
   for(let i=0;i<12;i++){g.beginPath();g.ellipse(R()*n,R()*n,rand(3,11),rand(2,7),R()*3,0,7);g.fill();}});
 beaterCache.set(hex,t);return t;}
function plateTex(txt){return iTex(128,(u,v)=>{const b=u<.05||u>.95||v<.1||v>.9;return b?[24,24,26]:[236,236,230];},
 (g,n)=>{g.fillStyle='#15171c';g.font='bold 40px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,n/2,n/2+2);});}
function buildTextures(){
 TX.asphalt=iTex(TS,(u,v)=>{const n=HF.asphalt(u,v),s=h2(u*600|0,v*600|0);let b=34+n*44+(s>.965?62:0)-(s<.03?16:0);return[b,b*1.01,b*1.06];},
  (g,n)=>{g.strokeStyle='rgba(16,16,18,.55)';g.lineWidth=n/512*1.6;
   for(let i=0;i<10;i++){g.beginPath();let x=R()*n,y=R()*n;g.moveTo(x,y);for(let j=0;j<6;j++){x+=(R()-.5)*n*.09;y+=(R()-.5)*n*.09;g.lineTo(x,y);}g.stroke();}});
 TX.dirt=iTex(TS,(u,v)=>{const n=HF.dirt(u,v),s=h2(u*520|0,v*520|0)>.985?64:0;return[108+n*62+s,82+n*48+s,54+n*32+s];});
 TX.grass=iTex(TS,(u,v)=>{const n=fbm(u*12,v*12,5),q=fbm(u*60+2,v*60,3),d=h2(u*800|0,v*800|0);
  let r=52+n*32+q*10,g=92+n*50+q*14,b=40+n*24;if(d>.93){r+=28;g+=32;b+=12;}return[r,g,b];});
 TX.forest=iTex(T2,(u,v)=>{const n=fbm(u*14,v*14,5),q=fbm(u*70,v*70,3);return[38+n*26+q*8,66+n*40+q*12,32+n*20];});
 TX.plaza=iTex(T2,(u,v)=>{const gx=(u*8)|0,gy=(v*8)|0,a=u*8%1,b=v*8%1,e=(a<.05||b<.05)?-42:0,n=fbm(u*22+gx,v*22+gy,3),t=(gx+gy)%2?0:14;
  return[168+n*26+t+e,120+n*20+t+e,96+n*16+e];});
 TX.walk=iTex(TS,(u,v)=>{const n=HF.walk(u,v),g=126+n*62;return[g,g*.99,g*.95];});
 TX.brick=iTex(TS,(u,v)=>{const r=(v*10)|0,o=r%2?.5:0,x=(u+o)%1,c=x*5%1;
  if(v*10%1<.08||c<.05)return[166,158,146];const n=fbm(u*36,v*36,4),t=h2(r,(x*5)|0)*28;return[148+n*32+t,72+n*20+t*.5,56+n*16];});
 TX.chapa=iTex(TS,(u,v)=>{const s=HF.chapa(u,v)*70-24,ru=fbm(u*6+9,v*6+3,5);let r=146+s,g=148+s,b=154+s;
  if(ru>.6){const k=(ru-.6)*3;r+=k*126;g-=k*22;b-=k*64;}return[r,g,b];});
 TX.rust=iTex(T2,(u,v)=>{const n=fbm(u*7,v*7,5),m=fbm(u*26+3,v*26,4),k=clamp(n*1.2+m*.3-.2,0,1);return[90+k*132,52+k*72,34+k*32];});
 TX.conc=iTex(TS,(u,v)=>{const n=HF.conc(u,v),s=fbm(u*3,v*44,4),g=148+n*44-(s>.72?28:0);return[g,g*.98,g*.94];});
 TX.roof=iTex(T2,(u,v)=>{const n=HF.roof(u,v),g=48+n*36;return[g,g,g+4];});
 TX.wood=iTex(T2,(u,v)=>{const g=HF.wood(u,v)*54;return[118+g,80+g*.7,48+g*.4];});
 TX.cont=iTex(T2,(u,v)=>{const s=HF.cont(u,v)*70-26;let r=232+s,g=232+s,b=236+s;const e=Math.min(u,1-u);
  if(e<.06){r-=70;g-=70;b-=70;}const ru=fbm(u*9+2,v*3,4);if(ru>.66&&e<.25){r+=10;g-=40;b-=70;}return[r,g,b];});
 {const n=512,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');
  const ce=document.createElement('canvas');ce.width=ce.height=n;const ge=ce.getContext('2d');
  ge.fillStyle='#000';ge.fillRect(0,0,n,n);g.fillStyle='#8f959e';g.fillRect(0,0,n,n);
  const cols=6,rows=8,cw=n/cols,ch=n/rows;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const px=x*cw+cw*.16,py=y*ch+ch*.18,w=cw*.68,h=ch*.6,lit=R()<.34;
   g.fillStyle=lit?'#ffd98a':'#16324a';g.fillRect(px,py,w,h);g.fillStyle='rgba(255,255,255,.12)';g.fillRect(px,py,w,h*.3);
   if(lit){ge.fillStyle='#ffca6e';ge.fillRect(px,py,w,h);}}
  TX.facade=new THREE.CanvasTexture(c);TX.facadeE=new THREE.CanvasTexture(ce);
  for(const t of[TX.facade,TX.facadeE]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=ANISO;}}
 TX.graffiti=iTex(T2,()=>[0,0,0,0],(g,n)=>{const cols=['#ff3d7f','#3dd6ff','#ffd400','#7CFF6B','#c04dff'];
  for(let i=0;i<6;i++){g.strokeStyle=cols[(R()*cols.length)|0];g.lineWidth=6+R()*10;g.lineCap='round';g.globalAlpha=.85;
   g.beginPath();let x=R()*n,y=n*.3+R()*n*.5;g.moveTo(x,y);
   for(let j=0;j<5;j++){x+=(R()-.3)*60;y+=(R()-.5)*46;g.quadraticCurveTo(x+(R()-.5)*30,y+(R()-.5)*30,x,y);}g.stroke();}
  g.globalAlpha=.9;g.fillStyle='#fff';g.font='bold 30px Arial';g.fillText('YEYE',n*.3,n*.85);});
 TX.lines=iTex(64,()=>[0,0,0,0],(g,n)=>{g.fillStyle='#e8c93f';g.fillRect(n*.44,0,n*.12,n*.55);});
 TX.nA=nTex(NS,HF.asphalt,2.7);TX.nD=nTex(NS,HF.dirt,2.4);TX.nG=nTex(NS,HF.grass,1.5);
 TX.nW=nTex(NS,HF.walk,2.9);TX.nB=nTex(NS,HF.brick,3.5);TX.nC=nTex(NS,HF.chapa,3.2);
 TX.nK=nTex(NS,HF.conc,2.3);TX.nWo=nTex(NS,HF.wood,2.6);TX.nP=nTex(NS,HF.plaza,3);
 TX.nCo=nTex(NS,HF.cont,3);TX.nR=nTex(NS,HF.roof,2);
 TX.rA=rTex(NS,(u,v)=>.78+fbm(u*30,v*30,4)*.22);TX.rB=rTex(NS,(u,v)=>.7+fbm(u*30,v*30,3)*.3);
 TX.rC=rTex(NS,(u,v)=>{const r=fbm(u*6+9,v*6+3,5);return r>.6?.85:.32+fbm(u*20,v*20,3)*.25;});
 TX.rK=rTex(NS,(u,v)=>.72+fbm(u*18,v*18,4)*.28);TX.rWo=rTex(NS,(u,v)=>.6+fbm(u*8,v*40,3)*.35);
 TX.mC=rTex(NS,(u,v)=>fbm(u*6+9,v*6+3,5)>.62?.25:.85);
 TX.sign=txTex('TIENDA 24H â€¢ LO DE VITAX','#101d3d','#ffd400',512,128,44);
 TX.pajero=txTex('PAJERO','#ffd400','#111',512,128,96);
 TX.gun=txTex('ðŸ”« ARMERÃA EL YEYE','#2a0d0d','#ff5f5f',512,128,52);
 TX.store=txTex('ðŸ›’ ALMACÃ‰N 24H','#0d2a14','#7CFF6B',512,128,56);
 TX.forestSign=txTex('ðŸŒ² BOSQUE DE LOS YEYES','#0d2a14','#9fe89f',512,128,42);
 TX.facSign=txTex('â˜¢ PLANTA NUCLEAR YEYE','#0d2416','#57ff9a',512,128,40);
 TX.exitSign=txTex('SALIDA / EXIT','#062a10','#7CFF6B',256,64,34);
 TX.panelSign=txTex('BARRA DE CONTROL Â· REACTOR 7','#08170f','#57ff9a',384,64,24);
 TX.radSign=txTex('â˜¢ RADIACIÃ“N Â· NIVEL 4','#2a2408','#ffd400',384,64,28);
 TX.calz=txTex('ðŸŽ¬ SET CALZOSKI','#160d20','#ff3d7f',384,64,30);
 TX.mate=chTex('ðŸ§‰');TX.mark=chTex('â—');TX.heart=chTex('ðŸ’›');TX.crate=chTex('ðŸ“¦');TX.wrench=chTex('ðŸ”§');TX.door=chTex('ðŸšª');TX.rad=chTex('â˜¢');TX.cam=chTex('ðŸŽ¥');
 TX.blob=radTex([[0,'rgba(0,0,0,.6)'],[.55,'rgba(0,0,0,.24)'],[1,'rgba(0,0,0,0)']]);
 TX.smoke=smokeTex();TX.fire=fireTex();
 TX.spark=radTex([[0,'rgba(255,255,240,1)'],[.28,'rgba(255,208,110,.95)'],[.7,'rgba(255,140,30,.32)'],[1,'rgba(255,120,0,0)']]);
 TX.ember=radTex([[0,'rgba(255,240,200,1)'],[.4,'rgba(255,150,50,.7)'],[1,'rgba(255,90,0,0)']]);
 TX.flash=radTex([[0,'rgba(255,255,255,1)'],[.18,'rgba(255,246,214,.9)'],[.5,'rgba(255,190,90,.35)'],[1,'rgba(255,150,40,0)']]);
 TX.glow=radTex([[0,'rgba(255,240,200,.85)'],[.4,'rgba(255,220,150,.32)'],[1,'rgba(255,200,120,0)']]);
 TX.sunGlow=radTex([[0,'rgba(255,250,225,.9)'],[.25,'rgba(255,225,160,.35)'],[.6,'rgba(255,190,110,.1)'],[1,'rgba(255,170,90,0)']]);
 TX.decal=radTex([[0,'rgba(10,8,6,.95)'],[.5,'rgba(18,14,10,.62)'],[1,'rgba(28,22,16,0)']]);
 TX.streak=streakTex();
 TX.ring=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  const gr=g.createRadialGradient(64,64,40,64,64,62);
  gr.addColorStop(0,'rgba(255,220,160,0)');gr.addColorStop(.6,'rgba(255,236,196,.95)');gr.addColorStop(1,'rgba(255,180,90,0)');
  g.fillStyle=gr;g.beginPath();g.arc(64,64,62,0,7);g.fill();
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;})();
 TX.plate=plateTex('YEYE 3D');TX.plate2=plateTex('SNC 392');}
let M={},PMAT=null,PGUN=null,BMAT=null;
const wetMats=[];
function buildMaterials(){
 M.asphalt=std({map:TX.asphalt,normalMap:TX.nA,normalScale:new THREE.Vector2(1.2,1.2),roughnessMap:TX.rA,roughness:1,metalness:.02,envMapIntensity:.3,giK:.5});
 M.dirt=std({map:TX.dirt,normalMap:TX.nD,normalScale:new THREE.Vector2(1.2,1.2),roughness:1,envMapIntensity:.15,giK:.55});
 M.grass=std({map:TX.grass,normalMap:TX.nG,normalScale:new THREE.Vector2(.7,.7),roughness:1,envMapIntensity:.15,giK:.6});
 M.forest=std({map:TX.forest,normalMap:TX.nG,normalScale:new THREE.Vector2(.9,.9),roughness:1,envMapIntensity:.12,giK:.7});
 M.plaza=std({map:TX.plaza,normalMap:TX.nP,roughness:.9,envMapIntensity:.35,giK:.55});
 M.walk=std({map:TX.walk,normalMap:TX.nW,roughness:.92,envMapIntensity:.3,giK:.5});
 M.brick=std({map:TX.brick,normalMap:TX.nB,normalScale:new THREE.Vector2(1.6,1.6),roughnessMap:TX.rB,roughness:1,envMapIntensity:.3,giK:.6});
 M.chapa=std({map:TX.chapa,normalMap:TX.nC,normalScale:new THREE.Vector2(1.6,1.6),roughnessMap:TX.rC,metalnessMap:TX.mC,roughness:1,metalness:1,vertexColors:true,envMapIntensity:1,giK:.55});
 M.rust=std({map:TX.rust,normalMap:TX.nK,roughness:.85,metalness:.4,envMapIntensity:.5,giK:.5});
 M.conc=std({map:TX.conc,normalMap:TX.nK,roughnessMap:TX.rK,roughness:1,envMapIntensity:.32,giK:.6});
 M.roof=std({map:TX.roof,normalMap:TX.nR,roughness:.95,envMapIntensity:.25,giK:.4});
 M.wood=std({map:TX.wood,normalMap:TX.nWo,roughnessMap:TX.rWo,roughness:1,envMapIntensity:.28,giK:.55});
 M.cont=std({map:TX.cont,normalMap:TX.nCo,normalScale:new THREE.Vector2(1.4,1.4),roughness:.5,metalness:.65,envMapIntensity:1,giK:.5});
 M.facade=std({map:TX.facade,emissiveMap:TX.facadeE,emissive:0xffffff,emissiveIntensity:.2,roughness:.28,metalness:.62,envMapIntensity:1.1,giK:.45});
 M.glass=std({color:0x0e1a24,roughness:.05,metalness:.96,envMapIntensity:2,noGI:true});
 M.carGlass=std({color:0x172230,roughness:.04,metalness:.65,envMapIntensity:2.2,noGI:true});
 M.dustGlass=std({color:0x5a6058,roughness:.55,metalness:.2,envMapIntensity:.6,noGI:true});
 M.water=std({color:0x2f8fb5,roughness:.05,metalness:.18,envMapIntensity:2.1,noGI:true});
 M.chrome=std({color:0xd8dde4,roughness:.14,metalness:1,envMapIntensity:1.9,noGI:true});
 M.dullChrome=std({color:0x9aa0a6,roughness:.55,metalness:.9,envMapIntensity:.8,noGI:true});
 M.alloy=std({color:0xc8ced6,roughness:.22,metalness:1,envMapIntensity:1.6,noGI:true});
 M.blackTrim=std({color:0x14171c,roughness:.6,metalness:.28,envMapIntensity:.55,noGI:true});
 M.tire=std({color:0x121418,roughness:.96,metalness:0,noGI:true});
 M.dustTire=std({color:0x4a4038,roughness:1,metalness:0,noGI:true});
 M.headlight=std({color:0xfff6e0,emissive:0xfff0cc,emissiveIntensity:.4,roughness:.18,metalness:.3,noGI:true});
 M.drl=std({color:0xffffff,emissive:0xdfefff,emissiveIntensity:.7,roughness:.2,noGI:true});
 M.taillight=std({color:0x8a1418,emissive:0xff2020,emissiveIntensity:.5,roughness:.3,noGI:true});
 M.lamp=std({color:0xfff2c0,emissive:0xffe9a0,emissiveIntensity:.2,roughness:.6,noGI:true});
 M.trunk=std({color:0x6e4a2f,normalMap:TX.nWo,roughness:.95,giK:.5});
 M.leaf=std({color:0xffffff,roughness:.9,giK:.7});
 M.dark=std({color:0x1b1e24,roughness:.75,metalness:.2,giK:.3});
 M.graffiti=std({map:TX.graffiti,transparent:true,roughness:.8,giK:.4});
 M.blob=new THREE.MeshBasicMaterial({map:TX.blob,transparent:true,depthWrite:false});
 M.gunMetal=std({color:0x2b2f36,roughness:.32,metalness:.96,envMapIntensity:1.5,noGI:true});
 M.gunGrip=std({color:0x14161a,roughness:.72,metalness:.15,envMapIntensity:.5,noGI:true});
 M.gunWood=std({color:0x6b4426,roughness:.6,metalness:.05,envMapIntensity:.4,noGI:true});
 M.brass=std({color:0xc9a227,roughness:.26,metalness:1,envMapIntensity:1.6,noGI:true});
 M.machine=std({color:0x5a6470,roughness:.5,metalness:.75,envMapIntensity:.9,giK:.5});
 M.hazard=std({color:0xd8a415,roughness:.6,metalness:.4,envMapIntensity:.6,giK:.5});
 M.alarm=std({color:0xff2020,emissive:0xff1010,emissiveIntensity:.2,roughness:.4,noGI:true});
 M.reactor=std({color:0x0d3a24,emissive:0x39ff9a,emissiveIntensity:.9,roughness:.3,metalness:.4,noGI:true});
 PMAT=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.92,envMapIntensity:.2});
 PGUN=new THREE.MeshStandardMaterial({color:0x23262c,flatShading:true,roughness:.6,metalness:.6});
 BMAT=std({vertexColors:true,roughness:.78,metalness:.04,envMapIntensity:.45,giK:.65,side:THREE.DoubleSide});
 wetMats.length=0;
 for(const m of[M.asphalt,M.walk,M.plaza,M.conc,M.dirt])wetMats.push({m,r0:m.roughness,e0:m.envMapIntensity});}

/* ============ VFX ============ */
const VFX={sp:[],em:[],sm:[],fi:[],fl:[],db:[],dc:[],rg:[],tr:[],mo:[],idx:{}};
function pool(a,n,tex,bl,key){VFX.idx[key]=0;
 for(let i=0;i<n;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,blending:bl}));
  s.visible=false;scene.add(s);a.push({s,v:new THREE.Vector3(),t:0,life:1,g:0,sc:1,rot:0});}}
function vfxInit(){const k=Q.parts;
 pool(VFX.sp,Math.round(110*k),TX.spark,THREE.AdditiveBlending,'sp');
 pool(VFX.em,Math.round(90*k),TX.ember,THREE.AdditiveBlending,'em');
 pool(VFX.sm,Math.round(80*k),TX.smoke,THREE.NormalBlending,'sm');
 pool(VFX.fi,Math.round(56*k),TX.fire,THREE.AdditiveBlending,'fi');
 pool(VFX.fl,Math.round(10*k),TX.flash,THREE.AdditiveBlending,'fl');
 pool(VFX.rg,Math.round(12*k),TX.ring,THREE.AdditiveBlending,'rg');
 const dg=new THREE.BoxGeometry(.09,.09,.16);
 for(let i=0;i<Math.round(34*k);i++){const m=new THREE.Mesh(dg,M.dark);m.visible=false;scene.add(m);
  VFX.db.push({m,v:new THREE.Vector3(),rv:new THREE.Vector3(),t:0,life:1,ember:false});}
 VFX.idx.db=0;
 const dc=new THREE.PlaneGeometry(.5,.5);
 for(let i=0;i<Math.round(28*k);i++){const m=new THREE.Mesh(dc,new THREE.MeshBasicMaterial({map:TX.decal,transparent:true,depthWrite:false,opacity:0}));
  m.visible=false;scene.add(m);VFX.dc.push({m,t:0,life:11});}
 VFX.idx.dc=0;
 const tg=new THREE.BoxGeometry(.04,.04,1);
 for(let i=0;i<20;i++){const m=new THREE.Mesh(tg,new THREE.MeshBasicMaterial({color:0xffd9a0,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
  m.visible=false;scene.add(m);VFX.tr.push({m,t:0,life:.08});}
 VFX.idx.tr=0;
 if(Q.motes){
  const g=new THREE.BufferGeometry(),pos=new Float32Array(Q.motes*3);
  for(let i=0;i<Q.motes;i++){pos[i*3]=rand(-30,30);pos[i*3+1]=rand(.4,14);pos[i*3+2]=rand(-30,30);}
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const mm=new THREE.Points(g,new THREE.PointsMaterial({size:.075,map:TX.ember,color:0xffe6c0,transparent:true,
   opacity:.35,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true}));
  mm.frustumCulled=false;scene.add(mm);VFX.motes=mm;VFX.motePos=pos;}}
function spark(x,y,z,c,sc,life,vx,vy,vz,g=9){const p=VFX.sp[VFX.idx.sp=(VFX.idx.sp+1)%VFX.sp.length];
 p.s.visible=true;p.s.material.color.set(c);p.s.material.opacity=1;p.s.position.set(x,y,z);
 p.v.set(vx,vy,vz);p.t=0;p.life=life;p.g=g;p.sc=sc;p.s.scale.setScalar(sc);}
function ember(x,y,z,sc,life,vx,vy,vz){const p=VFX.em[VFX.idx.em=(VFX.idx.em+1)%VFX.em.length];
 p.s.visible=true;p.s.material.color.set(0xffffff);p.s.material.opacity=1;p.s.position.set(x,y,z);
 p.v.set(vx,vy,vz);p.t=0;p.life=life;p.g=-1.6;p.sc=sc;p.s.scale.setScalar(sc);}
function smoke(x,y,z,c,sc,life,vy,g=-.4){const p=VFX.sm[VFX.idx.sm=(VFX.idx.sm+1)%VFX.sm.length];
 p.s.visible=true;p.s.material.color.set(c);p.s.material.opacity=.8;p.s.position.set(x,y,z);
 p.v.set(rand(-.6,.6),vy,rand(-.6,.6));p.t=0;p.life=life;p.g=g;p.sc=sc;
 p.s.material.rotation=rand(0,6.28);p.s.scale.setScalar(sc*.4);}
function fire(x,y,z,sc,life,vy=2){const p=VFX.fi[VFX.idx.fi=(VFX.idx.fi+1)%VFX.fi.length];
 p.s.visible=true;p.s.material.color.set(0xffffff);p.s.material.opacity=1;p.s.position.set(x,y,z);
 p.v.set(rand(-1.2,1.2),vy,rand(-1.2,1.2));p.t=0;p.life=life;p.g=-1.4;p.sc=sc;
 p.s.material.rotation=rand(0,6.28);p.s.scale.setScalar(sc*.45);}
function flashFx(x,y,z,sc,life){const p=VFX.fl[VFX.idx.fl=(VFX.idx.fl+1)%VFX.fl.length];
 p.s.visible=true;p.s.material.opacity=1;p.s.position.set(x,y,z);p.t=0;p.life=life;p.sc=sc;p.v.set(0,0,0);
 p.s.scale.setScalar(sc);}
function ringFx(x,y,z,sc,life){const p=VFX.rg[VFX.idx.rg=(VFX.idx.rg+1)%VFX.rg.length];
 p.s.visible=true;p.s.material.opacity=.95;p.s.position.set(x,y,z);p.t=0;p.life=life;p.sc=sc;}
function debris(x,y,z,mat,k=1,em=false){const p=VFX.db[VFX.idx.db=(VFX.idx.db+1)%VFX.db.length];
 p.m.material=mat;p.m.visible=true;p.m.position.set(x,y,z);p.ember=em;
 p.v.set(rand(-3.4,3.4)*k,rand(3,7)*k,rand(-3.4,3.4)*k);
 p.rv.set(rand(-16,16),rand(-16,16),rand(-16,16));p.t=0;p.life=2.2;}
function decal(pt,n){const p=VFX.dc[VFX.idx.dc=(VFX.idx.dc+1)%VFX.dc.length];
 p.m.visible=true;p.m.material.opacity=.95;p.t=0;
 p.m.position.copy(pt).addScaledVector(n,.014);p.m.lookAt(tmpV.copy(pt).add(n));p.m.scale.setScalar(rand(.7,1.4));}
function tracer(a,b){const p=VFX.tr[VFX.idx.tr=(VFX.idx.tr+1)%VFX.tr.length];
 const d=tmpV.copy(b).sub(a),l=d.length();
 p.m.visible=true;p.m.material.opacity=.95;p.t=0;p.m.position.copy(a).addScaledVector(d,.5);p.m.scale.set(1,1,l);p.m.lookAt(b);}
function registerBlast(pos,strength){
 tmpV3.copy(pos).project(camera);
 if(tmpV3.z>1)return;
 const sx=tmpV3.x*.5+.5,sy=tmpV3.y*.5+.5;
 let slot=0,min=Infinity;
 for(let i=0;i<3;i++)if(blasts[i].z<min){min=blasts[i].z;slot=i;}
 blasts[slot].set(sx,sy,strength);}
function muzzleFx(pos,dir){spark(pos.x,pos.y,pos.z,0xffe6b0,.9,.06,dir.x*2,dir.y*2+.3,dir.z*2,0);
 flashFx(pos.x+dir.x*.16,pos.y+dir.y*.16,pos.z+dir.z*.16,.85,.07);
 fire(pos.x+dir.x*.22,pos.y+dir.y*.22,pos.z+dir.z*.22,.5,.11,1);
 smoke(pos.x+dir.x*.3,pos.y+.05,pos.z+dir.z*.3,0xbfbfbf,.4,.55,.8,-.3);
 flashLight.position.copy(pos);flashLight.intensity=Q.shadow?26:0;
 state.shake=Math.max(state.shake,.16);state.fov=1;}
function impactFx(pt,n,metal){for(let i=0;i<Math.round((metal?8:6)*Q.parts);i++)
  spark(pt.x,pt.y,pt.z,metal?0xfff0c0:0xffc060,rand(.12,.28),rand(.2,.5),n.x*rand(1,4)+rand(-2.4,2.4),n.y*rand(1,4)+rand(1,4.5),n.z*rand(1,4)+rand(-2.4,2.4),12);
 smoke(pt.x,pt.y,pt.z,0xa89880,.34,.6,.9,-.2);decal(pt,n);}
function bloodFx(pt){for(let i=0;i<Math.round(10*Q.parts);i++)
 spark(pt.x,pt.y,pt.z,0xc41f2e,rand(.12,.26),rand(.25,.55),rand(-3,3),rand(1,4),rand(-3,3),13);}
function punchFx(pt){for(let i=0;i<7;i++)spark(pt.x,pt.y,pt.z,0xfff0c0,rand(.1,.22),rand(.15,.32),rand(-2.4,2.4),rand(1,3.4),rand(-2.4,2.4),11);
 smoke(pt.x,pt.y,pt.z,0xdddddd,.28,.32,.7,-.2);}
function leafFx(pt){for(let i=0;i<5;i++)spark(pt.x,pt.y,pt.z,0x6faa4a,rand(.1,.2),rand(.4,.8),rand(-1.5,1.5),rand(.5,2),rand(-1.5,1.5),4);}
function explode(x,y,z,scale=1,opt={}){
 const k=Q.parts,s=scale;
 flashFx(x,y+.7*s,z,7*s,.1);flashFx(x,y+1.4*s,z,13*s,.055);
 flashLight.position.set(x,y+1.2*s,z);flashLight.intensity=(Q.shadow?150:0)*s;flashLight.distance=60*s;
 ringFx(x,.12,z,13*s,.5);ringFx(x,y+.8*s,z,9*s,.34);
 for(let i=0;i<Math.round(9*k*s);i++){
  const a=Math.random()*6.28,r=Math.random()*1.5*s;
  fire(x+Math.cos(a)*r,y+rand(.2,2.4)*s,z+Math.sin(a)*r,rand(2.6,5.2)*s,rand(.45,.95),rand(1.5,5));}
 for(let i=0;i<Math.round(26*k*s);i++)
  spark(x+rand(-.7,.7)*s,y+rand(0,1.4)*s,z+rand(-.7,.7)*s,i%3?0xffb040:0xfff4d0,rand(.4,1.5)*s,rand(.3,.85),rand(-11,11)*s,rand(3,16)*s,rand(-11,11)*s,15);
 for(let i=0;i<Math.round(22*k*s);i++)
  ember(x+rand(-1.4,1.4)*s,y+rand(.3,2.6)*s,z+rand(-1.4,1.4)*s,rand(.14,.4)*s,rand(1.2,2.8),rand(-3.2,3.2)*s,rand(1.5,5)*s,rand(-3.2,3.2)*s);
 for(let i=0;i<Math.round(14*k*s);i++)
  smoke(x+rand(-1.8,1.8)*s,y+rand(.3,3)*s,z+rand(-1.8,1.8)*s,i%3?0x2b2b2b:0x6e6e6e,rand(2.4,4.6)*s,rand(1.8,3.4),rand(1.4,4.2),-.55);
 for(let i=0;i<Math.round(11*k*s);i++)debris(x,y+.7*s,z,i%4===0?M.brass:M.dark,2.4*s,i%4===0);
 for(let i=0;i<Math.round(4*k);i++){
  const a=Math.random()*6.28,r=rand(.6,2.6)*s;
  fire(x+Math.cos(a)*r,.35,z+Math.sin(a)*r,rand(1.4,2.6)*s,rand(1.6,3.2),rand(.4,1.2));}
 decal(new THREE.Vector3(x,.03,z),new THREE.Vector3(0,1,0));
 registerBlast(new THREE.Vector3(x,y+1,z),clamp(.85*s,0,1.5));
 state.shake=Math.max(state.shake,clamp(1.05*s,0,1.8));
 state.fov=Math.max(state.fov,.8*s);
 $('flash').style.background='#fff';
 $('flash').style.opacity=String(clamp(.34*s,0,.7));setTimeout(()=>$('flash').style.opacity='0',85);
 sfxBoom(s);
 if(!opt.noSecond&&s>=.9){
  const n=1+(Math.random()*2|0);
  for(let i=0;i<n;i++)setTimeout(()=>explode(x+rand(-3.5,3.5)*s,y+rand(0,2),z+rand(-3.5,3.5)*s,s*.45,{noSecond:true}),160+i*220);}}
function vfxUpdate(dt){
 for(const p of VFX.sp){if(!p.s.visible)continue;p.t+=dt;if(p.t>=p.life){p.s.visible=false;continue;}
  p.v.y-=p.g*dt;p.v.multiplyScalar(1-dt*1.4);p.s.position.addScaledVector(p.v,dt);
  const k=p.t/p.life;p.s.scale.setScalar(p.sc*(1-k*.8));p.s.material.opacity=1-k*k;}
 for(const p of VFX.em){if(!p.s.visible)continue;p.t+=dt;if(p.t>=p.life){p.s.visible=false;continue;}
  p.v.y-=p.g*dt;p.v.x+=Math.sin(state.t*3+p.sc*40)*dt*.8;p.v.z+=Math.cos(state.t*2.4+p.sc*30)*dt*.8;
  p.v.multiplyScalar(1-dt*.6);p.s.position.addScaledVector(p.v,dt);
  const k=p.t/p.life;p.s.scale.setScalar(p.sc*(1-k*.5));
  p.s.material.opacity=(1-k)*(.6+.4*Math.sin(state.t*22+p.sc*90));}
 for(const p of VFX.sm){if(!p.s.visible)continue;p.t+=dt;if(p.t>=p.life){p.s.visible=false;continue;}
  p.v.y-=p.g*dt;p.v.multiplyScalar(1-dt*.55);p.s.position.addScaledVector(p.v,dt);
  p.s.material.rotation+=p.rot*dt*.5;
  const k=p.t/p.life;p.s.scale.setScalar(p.sc*(.35+k*1.9));p.s.material.opacity=.8*(1-k)*(k<.12?k/.12:1);}
 for(const p of VFX.fi){if(!p.s.visible)continue;p.t+=dt;if(p.t>=p.life){p.s.visible=false;continue;}
  p.v.y-=p.g*dt;p.v.multiplyScalar(1-dt*1.1);p.s.position.addScaledVector(p.v,dt);
  p.s.material.rotation+=dt*1.6;
  const k=p.t/p.life;p.s.scale.setScalar(p.sc*(.35+k*1.35));p.s.material.opacity=1-k*k;
  p.s.material.color.setRGB(1,lerp(1,.42,k),lerp(1,.12,k));}
 for(const p of VFX.fl){if(!p.s.visible)continue;p.t+=dt;if(p.t>=p.life){p.s.visible=false;continue;}
  const k=p.t/p.life;p.s.scale.setScalar(p.sc*(.5+k*1.3));p.s.material.opacity=(1-k)*(1-k);}
 for(const p of VFX.rg){if(!p.s.visible)continue;p.t+=dt;if(p.t>=p.life){p.s.visible=false;continue;}
  const k=p.t/p.life;p.s.scale.setScalar(p.sc*(.15+k*1.25));p.s.material.opacity=.95*(1-k)*(1-k);}
 for(const p of VFX.db){if(!p.m.visible)continue;p.t+=dt;if(p.t>=p.life){p.m.visible=false;continue;}
  p.v.y-=19*dt;p.m.position.addScaledVector(p.v,dt);
  if(p.m.position.y<.05){p.m.position.y=.05;p.v.y*=-.32;p.v.x*=.55;p.v.z*=.55;
   if(p.ember&&Math.random()<.3)ember(p.m.position.x,.1,p.m.position.z,.16,.7,rand(-1,1),rand(.6,2),rand(-1,1));}
  p.m.rotation.x+=p.rv.x*dt;p.m.rotation.y+=p.rv.y*dt;p.m.rotation.z+=p.rv.z*dt;}
 for(const p of VFX.dc){if(!p.m.visible)continue;p.t+=dt;if(p.t>=p.life){p.m.visible=false;continue;}
  p.m.material.opacity=.95*clamp(1-(p.t-p.life+2.5)/2.5,0,1);}
 for(const p of VFX.tr){if(!p.m.visible)continue;p.t+=dt;if(p.t>=p.life){p.m.visible=false;continue;}
  p.m.material.opacity=.95*(1-p.t/p.life);}
 if(VFX.motes){const a=VFX.motePos,c=camera.position;
  for(let i=0;i<a.length;i+=3){
   a[i]+=Math.sin(state.t*.3+i)*dt*.35;a[i+1]+=dt*.18;a[i+2]+=Math.cos(state.t*.24+i)*dt*.35;
   if(a[i+1]>16)a[i+1]=.4;
   if(Math.abs(a[i]-c.x)>32)a[i]=c.x+rand(-30,30);
   if(Math.abs(a[i+2]-c.z)>32)a[i+2]=c.z+rand(-30,30);}
  VFX.motes.geometry.attributes.position.needsUpdate=true;
  VFX.motes.material.opacity=.14+.24*(1-world.day);}
 for(const b of blasts)b.z=Math.max(0,b.z-dt*1.5);
 flashLight.intensity*=Math.max(0,1-dt*10);if(flashLight.intensity<.05)flashLight.intensity=0;}

/* ============ HONGO ATÃ“MICO ============ */
let NUKE=null;
function startNuke(x,z){
 disposeNuke();
 NUKE={t:0,x,z,g:new THREE.Group(),cap:[],stem:[],base:[],core:null,flash:null,light:null};
 scene.add(NUKE.g);
 const core=new THREE.Sprite(new THREE.SpriteMaterial({map:TX.fire,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
 core.position.set(x,6,z);NUKE.g.add(core);NUKE.core=core;
 const fl=new THREE.Sprite(new THREE.SpriteMaterial({map:TX.flash,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
 fl.position.set(x,12,z);NUKE.g.add(fl);NUKE.flash=fl;
 const li=new THREE.PointLight(0xff8a3c,0,500,1.5);li.position.set(x,34,z);NUKE.g.add(li);NUKE.light=li;
 const nCap=tierName==='low'?14:26;
 for(let i=0;i<nCap;i++){
  const isFire=i%2===0;
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:isFire?TX.fire:TX.smoke,transparent:true,depthWrite:false,
   blending:isFire?THREE.AdditiveBlending:THREE.NormalBlending}));
  const a=Math.random()*6.283,r=3+Math.random()*5,yy=14+Math.random()*8;
  s.position.set(x+Math.cos(a)*r,yy,z+Math.sin(a)*r);
  s.material.rotation=Math.random()*6.283;
  NUKE.cap.push({s,a,r,yy,sp:.6+Math.random()*.8,rot:rand(-.6,.6),isFire});NUKE.g.add(s);}
 const nStem=tierName==='low'?8:14;
 for(let i=0;i<nStem;i++){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:TX.smoke,transparent:true,depthWrite:false}));
  s.position.set(x,2+i*3,z);s.material.rotation=Math.random()*6.283;
  NUKE.stem.push({s,f:i/(nStem-1),rot:rand(-.8,.8)});NUKE.g.add(s);}
 const nBase=tierName==='low'?6:12;
 for(let i=0;i<nBase;i++){
  const a=i/nBase*6.283;
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:TX.smoke,transparent:true,depthWrite:false}));
  s.position.set(x+Math.cos(a)*4,1.6,z+Math.sin(a)*4);
  NUKE.base.push({s,a});NUKE.g.add(s);}
 ringFx(x,1,z,70,1.6);
 registerBlast(new THREE.Vector3(x,24,z),1.6);
 state.shake=2.0;state.fov=1.5;
 world.nukeT=1;
 $('flash').style.background='radial-gradient(circle at 50% 62%, #fff8e0 0%, #ffc46a 30%, #ff6a1f 62%, rgba(255,60,10,0) 100%)';
 $('flash').style.opacity='.95';setTimeout(()=>$('flash').style.opacity='0',260);
 sfxBoom(2.6);setTimeout(()=>sfxBoom(1.7),380);setTimeout(()=>sfxBoom(1.2),950);setTimeout(()=>sfxBoom(.9),1700);}
function updateNuke(dt){
 if(!NUKE)return;
 const t=NUKE.t+=dt;
 const rise=e=>1-Math.pow(1-clamp(e,0,1),3);
 const capY=16+rise(t/5.5)*62;
 const capR=6+rise(t/3.4)*22;
 const heat=clamp(1-t/6,0,1);
 const cs=t<1.4?lerp(10,52,t/1.4):lerp(52,0,clamp((t-1.4)/1.8,0,1));
 NUKE.core.scale.setScalar(Math.max(.01,cs));
 NUKE.core.material.opacity=t<2.6?1:0;
 NUKE.core.position.y=6+rise(t/2)*12;
 NUKE.flash.scale.setScalar(t<.55?lerp(40,110,t/.55):.01);
 NUKE.flash.material.opacity=t<.55?1:0;
 NUKE.light.intensity=(Q.shadow||tierName==='med')&&t<3.4?lerp(900,0,t/3.4):0;
 for(const c of NUKE.cap){
  const e=clamp((t-.3*c.sp)/4.5,0,1);
  const rr=capR*(.45+.55*c.r/8);
  c.a+=c.rot*dt*.3;
  c.s.position.set(NUKE.x+Math.cos(c.a)*rr*.82,
   capY+(c.yy-18)*.55+Math.sin(t*1.3+c.a)*1.4,
   NUKE.z+Math.sin(c.a)*rr*.82);
  c.s.scale.setScalar(lerp(7,28,e)*(.7+c.sp*.4));
  c.s.material.rotation+=c.rot*dt;
  const op=clamp(e*3,0,1);
  if(c.isFire){
   c.s.material.color.setRGB(1,lerp(.9,.42,1-heat),lerp(.72,.14,1-heat));
   c.s.material.opacity=op*lerp(1,.18,clamp((t-5)/6,0,1));
  }else{
   const g=lerp(.98,.3,clamp((t-2)/8,0,1));
   c.s.material.color.setRGB(g*1.18,g*.82,g*.62);
   c.s.material.opacity=op*lerp(1,.8,clamp((t-10)/12,0,1));}}
 for(const s of NUKE.stem){
  const y=2+s.f*(capY-8);
  const waist=2.6+Math.sin(s.f*Math.PI)*2.2;
  s.s.position.set(NUKE.x+Math.sin(t*.7+s.f*9)*1.3,y,NUKE.z+Math.cos(t*.6+s.f*7)*1.3);
  s.s.scale.setScalar(lerp(8,15,s.f)+waist);
  s.s.material.rotation+=s.rot*dt;
  const g=lerp(.92,.32,clamp((t-2)/8,0,1));
  s.s.material.color.setRGB(g*1.2,g*.82,g*.6);
  s.s.material.opacity=clamp(t*1.5,0,1)*lerp(1,.72,clamp((t-10)/10,0,1));}
 for(const b of NUKE.base){
  const r=4+rise(t/3)*34;
  b.s.position.set(NUKE.x+Math.cos(b.a)*r,1.7+Math.sin(t+b.a)*.4,NUKE.z+Math.sin(b.a)*r);
  b.s.scale.setScalar(lerp(6,16,clamp(t/3,0,1)));
  const g=lerp(.85,.36,clamp(t/4,0,1));
  b.s.material.color.setRGB(g*1.1,g*.85,g*.7);
  b.s.material.opacity=clamp(t*2,0,1)*lerp(1,0,clamp((t-7)/6,0,1));}
 world.nukeT=Math.max(0,(world.nukeT||0)-dt*.1);
 if(t>28)disposeNuke();}
function disposeNuke(){if(!NUKE)return;
 NUKE.g.traverse(o=>{if(o.material)o.material.dispose();});
 scene.remove(NUKE.g);NUKE=null;}

/* ============ CIUDAD ============ */
function buildGround(){
 plane(900,900,0,0,M.grass);TX.grass.repeat.set(60,60);TX.nG.repeat.set(60,60);
 plane(210,210,-140,140,M.dirt,0,.012);TX.dirt.repeat.set(22,22);TX.nD.repeat.set(22,22);
 plane(210,210,140,140,M.conc,0,.012);TX.conc.repeat.set(26,26);TX.nK.repeat.set(26,26);TX.rK.repeat.set(26,26);
 plane(420,190,0,-145,M.walk,0,.01);TX.walk.repeat.set(56,26);TX.nW.repeat.set(56,26);}
function buildRoads(){
 plane(13,MAP,44,0,M.asphalt);plane(13,MAP,-44,0,M.asphalt);
 plane(MAP,13,0,44,M.asphalt,Math.PI/2);plane(MAP,13,0,-44,M.asphalt,Math.PI/2);
 for(const x of[86,128,170,212])plane(8,190,x,-145,M.asphalt);
 for(const z of[-86,-128,-170,-212])plane(190,8,145,z,M.asphalt,Math.PI/2);
 for(const x of[-86,-128,-170,-212])plane(8,190,x,-145,M.asphalt);
 for(const z of[86,128,170,212])plane(190,7,-145,z,M.dirt,Math.PI/2,.028);
 for(const x of[-86,-128,-170])plane(7,190,x,145,M.dirt,0,.028);
 for(const z of[96,150,204])plane(190,9,145,z,M.conc,Math.PI/2,.028);
 for(const x of[96,150,204])plane(9,190,x,145,M.conc,0,.028);
 const lm=new THREE.MeshStandardMaterial({map:TX.lines,transparent:true,roughness:.9});TX.lines.repeat.set(1,60);
 for(const[x,z,w,l]of[[44,0,1.1,MAP],[-44,0,1.1,MAP],[0,44,MAP,1.1],[0,-44,MAP,1.1]]){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,l),lm);m.rotation.x=-Math.PI/2;m.position.set(x,.045,z);scene.add(m);}
 for(const s of[1,-1])merge([box(MAP,.14,3,0,.07,s*51.5),box(3,.14,100,s*51.5,s*100)],M.walk);}
function buildCentro(){
 const gs=[],rf=[],plots=[];
 for(let bx=58;bx<232;bx+=42)for(let bz=-238;bz<-56;bz+=42)plots.push([bx+12,bz+12]);
 for(const[px,pz]of plots){const n=1+(R()*2|0);
  for(let i=0;i<n;i++){const w=rand(10,17),d=rand(10,17),h=Math.max(10,rand(14,46)*(1-Math.hypot(px,pz)/600));
   const x=px+rand(-6,6),z=pz+rand(-6,6),g=new THREE.BoxGeometry(w,h,d),uv=g.attributes.uv;
   for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*w/6,uv.getY(k)*h/6);
   g.translate(x,h/2,z);gs.push(g);rf.push(box(w+.6,.5,d+.6,x,h+.25,z));addBox(x,z,w/2+.3,d/2+.3);}}
 merge(gs,M.facade);merge(rf,M.roof);}
function buildResidencial(){
 const wa=[],rf=[],wo=[],gl=[],dr=[];
 for(let i=0;i<34;i++){const x=rand(-228,-58),z=rand(-228,-58);
  if(Math.abs(x+44)<15||Math.abs(z+44)<15)continue;if(inForest(x,z))continue;
  if(Math.hypot(x-YH.x,z-YH.z)<26)continue;
  const w=rand(8,11),d=rand(7,9),h=rand(3.4,4.2),two=R()<.45,ry=(R()*4|0)*Math.PI/2;
  const sw=(ry===Math.PI/2||ry===3*Math.PI/2),H=two?h*1.85:h;
  const add=(l,g)=>{if(ry)g.rotateY(ry);g.translate(x,0,z);l.push(g);};
  add(wa,box(w,H,d,0,H/2,0));
  const rg=new THREE.CylinderGeometry(.02,Math.max(w,d)*.8,2.4,4,1);rg.rotateY(Math.PI/4);
  rg.scale(1,1,(d+1.4)/(w+1.4));rg.translate(0,H+1.1,0);add(rf,rg);
  if(R()<.6)add(rf,box(.6,1.8,.6,w*.3,H+1.4,-d*.22));
  add(wo,box(w*.55,.12,1.7,0,2.55,d/2+.85));add(wo,box(.14,2.5,.14,-w*.22,1.25,d/2+1.5));add(wo,box(.14,2.5,.14,w*.22,1.25,d/2+1.5));
  add(dr,box(1,2.1,.12,0,1.05,d/2+.07));add(gl,box(1.2,1.1,.08,-w*.28,1.7,d/2+.07));add(gl,box(1.2,1.1,.08,w*.28,1.7,d/2+.07));
  if(two){add(gl,box(1.4,1.1,.08,0,h+1.5,d/2+.07));add(wo,box(w*.7,.1,.9,0,h+.2,d/2+.45));
   for(let b=-1;b<=1;b++)add(wo,box(.08,.7,.08,b*w*.28,h+.55,d/2+.8));}
  addBox(x,z,(sw?d:w)/2+.5,(sw?w:d)/2+.5);}
 merge(wa,M.brick);merge(rf,M.roof);merge(wo,M.wood);merge(gl,M.glass,false);merge(dr,M.wood,false);}
const MHOUSE={x:-100,z:100};
function buildVilla(){
 const wa=[],rf=[],pr=[],gl=[],dr=[],sh=[];
 const barrel=(x,z)=>{const g=new THREE.CylinderGeometry(.42,.42,1,10);paint(g,new THREE.Color().setHSL(R(),.6,.4));g.translate(x,.5,z);return g;};
 for(let i=0;i<54;i++){const x=rand(-228,-58),z=rand(58,228);
  if(Math.abs(x+44)<11||Math.abs(z-44)<11)continue;
  if([86,128,170,212].some(v=>Math.abs(z-v)<6))continue;
  if([86,128,170].some(v=>Math.abs(x+v)<6))continue;
  if(Math.hypot(x-MHOUSE.x,z-MHOUSE.z)<14)continue;
  if(sh.some(s=>Math.hypot(s[0]-x,s[1]-z)<9))continue;sh.push([x,z]);
  const w=rand(4.5,7.5),d=rand(4,6.5),h=rand(2.4,3),ry=rand(0,Math.PI);
  const add=(l,g)=>{g.rotateY(ry);g.translate(x,0,z);l.push(g);};
  add(wa,paint(box(w,h,d,0,h/2,0),new THREE.Color().setHSL(R(),R()<.5?.5:.08,.42+R()*.2)));
  const rg=paint(box(w+.8,.12,d+.9),new THREE.Color().setHSL(.07,.5,.35+R()*.2));rg.rotateZ(rand(-.14,.14));add(rf,rg);
  if(R()<.6){const t=new THREE.CylinderGeometry(.5,.5,.9,8);paint(t,0x334455);add(rf,t.translate(w*.25,h+.6,d*.2));}
  add(dr,box(.9,1.9,.1,0,.95,d/2+.06));if(R()<.7)add(gl,box(.8,.7,.08,w*.25,1.6,d/2+.06));
  addBox(x,z,Math.max(w,d)/2+.25,Math.max(w,d)/2+.25);
  if(R()<.3)pr.push(barrel(x+rand(-3,3),z+rand(-3,3)));}
 {const x=MHOUSE.x,z=MHOUSE.z,w=8,d=7,h=3.2;
  wa.push(paint(box(w,h,d,x,h/2,z),0x9a6a4a));
  const rg=paint(box(w+1,.14,d+1,x,h+.3,z),0x6a3a2a);rg.rotateZ(-.1);rf.push(rg);
  dr.push(box(1,2,.12,x,1,z+d/2+.07));gl.push(box(1.1,.9,.08,x-2,1.7,z+d/2+.07));
  const t=new THREE.CylinderGeometry(.6,.6,1.1,8);paint(t,0x334455);t.translate(x+2.5,h+1,z-1.5);rf.push(t);
  pr.push(barrel(x-4.5,z+2),barrel(x-4.2,z+3));addBox(x,z,w/2+.4,d/2+.4);}
 const gr=[];
 for(let i=0;i<10&&sh.length;i++){const s=sh[(R()*sh.length)|0];
  const g=new THREE.PlaneGeometry(3,1.8);g.translate(0,1.6,1.28);g.rotateY(R()*Math.PI*2);g.translate(s[0],0,s[1]);gr.push(g);}
 merge(wa,M.chapa);merge(rf,M.chapa);if(pr.length)merge(pr,M.chapa);
 if(gr.length)merge(gr,M.graffiti,false);merge(gl,M.glass,false);merge(dr,M.wood,false);}
const smokeSrc=[];
function buildIndustrial(){
 const wa=[];
 for(const[wx,wz,wr]of[[96,80,0],[160,80,0],[96,190,Math.PI/2],[205,150,Math.PI/2]]){
  const W=26,D=14,H=9,g=box(W,H,D);g.rotateY(wr);g.translate(wx,H/2,wz);wa.push(g);
  const rg=new THREE.CylinderGeometry(.02,1,3.4,3,1);rg.rotateZ(Math.PI/2);rg.scale(1,1,W/2.2);rg.rotateY(wr);rg.translate(wx,H+1.2,wz);wa.push(rg);
  addBox(wx,wz,(wr?D:W)/2+.4,(wr?W:D)/2+.4);}
 merge(wa,M.conc);
 const inst=new THREE.InstancedMesh(new THREE.BoxGeometry(6,2.6,2.4),M.cont,48);
 const d=new THREE.Object3D(),col=new THREE.Color();let ci=0,tr=0;
 while(ci<48&&tr<4000){tr++;const x=rand(70,225),z=rand(110,225);
  if([96,150,204].some(v=>Math.abs(x-v)<7||Math.abs(z-v)<7))continue;
  const lv=1+(R()*3|0);
  for(let l=0;l<lv&&ci<48;l++){d.position.set(x,1.3+l*2.6,z);d.rotation.y=(R()<.5?0:Math.PI/2)+rand(-.06,.06);
   d.updateMatrix();inst.setMatrixAt(ci,d.matrix);inst.setColorAt(ci,col.setHSL(R(),.62,.45));ci++;}
  addBox(x,z,3.4,3.4);}
 inst.castShadow=Q.shadow>0;scene.add(inst);worldTargets.push(inst);
 const prof=[];
 for(let i=0;i<=12;i++){const t=i/12,y=t*26;
  const r=7.5-4.4*Math.sin(t*Math.PI*.82)+t*1.6;prof.push(new THREE.Vector2(Math.max(2.6,r),y));}
 for(const[tx,tz]of[[132,58],[190,58]]){
  const tower=new THREE.Mesh(new THREE.LatheGeometry(prof,16),M.conc);
  tower.position.set(tx,0,tz);tower.castShadow=Q.shadow>0;tower.receiveShadow=true;scene.add(tower);worldTargets.push(tower);
  addBox(tx,tz,7,7);smokeSrc.push(new THREE.Vector3(tx,27,tz));}
 for(const[x,z]of[[120,120],[210,90],[110,210],[215,215]]){
  const c=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.5,18,10),M.rust);c.position.set(x,9,z);
  c.castShadow=Q.shadow>0;scene.add(c);worldTargets.push(c);addBox(x,z,1.6,1.6);smokeSrc.push(new THREE.Vector3(x,18,z));}
 merge([box(1.4,26,1.4,215,13,70),box(24,1.2,1.2,215,25,70),box(.4,10,.4,206,20,70)].map(g=>paint(g,0xd8a415)),M.chapa);
 addBox(215,70,1.2,1.2);
 const f=[];for(let i=-228;i<226;i+=6){if(i>40&&i<70)continue;f.push(box(5.6,1.6,.25,i+3,.8,52.5));f.push(box(.25,1.6,5.6,52.5,.8,i+3));}
 merge(f,M.conc,false);
 const sign=new THREE.Mesh(new THREE.PlaneGeometry(12,2.6),std({map:TX.facSign,emissiveMap:TX.facSign,emissive:0xffffff,emissiveIntensity:.5,roughness:.7,noGI:true}));
 sign.position.set(160,7.4,72.7);scene.add(sign);
 NEONS.push({x:160,z:70,c:0x57ff9a,s:2,mat:sign.material});}
let treeSpots=[];
function buildPlaza(){
 const disc=new THREE.Mesh(new THREE.CircleGeometry(40,42),M.grass);
 disc.rotation.x=-Math.PI/2;disc.position.y=.02;disc.receiveShadow=true;scene.add(disc);worldTargets.push(disc);
 const rg=new THREE.Mesh(new THREE.RingGeometry(10,14,40),M.plaza);rg.rotation.x=-Math.PI/2;rg.position.y=.04;scene.add(rg);
 TX.plaza.repeat.set(6,6);TX.nP.repeat.set(6,6);
 for(const a of[0,Math.PI/2,Math.PI,Math.PI*1.5]){const p=new THREE.Mesh(new THREE.PlaneGeometry(4,26),M.plaza);
  p.rotation.set(-Math.PI/2,0,a);p.position.set(Math.sin(a)*24,.035,Math.cos(a)*24);scene.add(p);}
 const b=new THREE.Mesh(new THREE.CylinderGeometry(4.4,4.8,1,20),M.conc);b.position.y=.5;scene.add(b);worldTargets.push(b);
 const w=new THREE.Mesh(new THREE.CircleGeometry(4,20),M.water);w.rotation.x=-Math.PI/2;w.position.y=1.02;scene.add(w);
 const c=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,2.2,10),M.conc);c.position.y=1.8;scene.add(c);
 CIRC.push({x:0,z:0,r:5});
 const gold=std({color:0xffc53d,roughness:.2,metalness:.98,envMapIntensity:1.9,noGI:true});
 const st=merge([box(2,1.6,2,0,.8,0),box(.7,2.2,.45,0,2.7,0)],gold);st.position.set(18,0,-18);CIRC.push({x:18,z:-18,r:1.6});
 treeSpots=[];
 for(let i=0;i<16;i++){const a=i/16*Math.PI*2;treeSpots.push([Math.sin(a)*30,Math.cos(a)*30]);}
 for(let i=0;i<8;i++)treeSpots.push([rand(-34,34),rand(-34,34)]);
 for(let i=0;i<20;i++){const s=[1,-1][(R()*2)|0];treeSpots.push([s*rand(56,220),rand(-225,225)]);treeSpots.push([rand(-225,225),s*rand(56,220)]);}
 const be=[];for(let i=0;i<8;i++){const a=i/8*Math.PI*2+.3,x=Math.sin(a)*12,z=Math.cos(a)*12;
  be.push(box(2.4,.14,.6,x,.55,z,a),box(2.4,.5,.1,x,1,z,a));}
 merge(be,M.wood,false);}
function buildForest(){
 plane(108,108,-190,-190,M.forest,0,.016);TX.forest.repeat.set(14,14);
 merge([box(5,.06,104,-190,.05,-190),box(104,.06,5,-190,.05,-190)],M.dirt,false);
 const n=Math.round(Q.trees*.62);
 for(let i=0;i<n;i++){const x=rand(-240,-140),z=rand(-240,-140);
  if(Math.abs(x+190)<4.5||Math.abs(z+190)<4.5)continue;treeSpots.push([x,z]);}
 const belt=Math.round(Q.trees*.4);
 for(let i=0;i<belt;i++){const s=(R()*4)|0,t=rand(-238,238),o=rand(233,247);
  treeSpots.push(s===0?[o,t]:s===1?[-o,t]:s===2?[t,o]:[t,-o]);}
 const lg=[],rk=[];
 for(let i=0;i<14;i++){const x=rand(-236,-144),z=rand(-236,-144);
  if(Math.abs(x+190)<5||Math.abs(z+190)<5)continue;
  const g=new THREE.CylinderGeometry(.34,.4,rand(2,4),7);g.rotateZ(Math.PI/2);g.rotateY(R()*3);g.translate(x,.36,z);
  lg.push(g);CIRC.push({x,z,r:.7});}
 for(let i=0;i<16;i++){const x=rand(-236,-144),z=rand(-236,-144);
  rk.push(new THREE.IcosahedronGeometry(rand(.4,1),0).translate(x,.3,z));CIRC.push({x,z,r:.8});}
 if(lg.length)merge(lg,M.wood,false);merge(rk,M.conc,false);
 const sg=new THREE.Mesh(new THREE.PlaneGeometry(6,1.5),std({map:TX.forestSign,emissiveMap:TX.forestSign,emissive:0xffffff,emissiveIntensity:.5,roughness:.7,noGI:true}));
 sg.position.set(-190,2.4,-138);scene.add(sg);
 merge([box(.16,2.4,.16,-192.6,1.2,-138),box(.16,2.4,.16,-187.4,1.2,-138)],M.wood,false);}
const TIENDA={x:30,z:60},ARMORY={x:-18,z:-56},STORE={x:-4,z:-56},DEPOT={x:150,z:150};
function buildTienda(){
 merge([box(9,4.2,7,TIENDA.x,2.1,TIENDA.z)],tint(M.conc,0xcfc8b8));addBox(TIENDA.x,TIENDA.z,4.8,3.8);
 merge([paint(box(10,.3,8,TIENDA.x,4.35,TIENDA.z),0x8a2f2f)],M.chapa,false);
 const s=new THREE.Mesh(new THREE.PlaneGeometry(7,1.8),std({map:TX.sign,emissiveMap:TX.sign,emissive:0xffffff,emissiveIntensity:.6,roughness:.6,noGI:true}));
 s.position.set(TIENDA.x,3.4,TIENDA.z-3.55);scene.add(s);}
const SHOPS=[],NEONS=[];
function buildShops(){
 const defs=[{x:-58,z:-14,ry:Math.PI/2,name:'ðŸ‘Ÿ ZAPATERÃA',col:0xb08ad0},{x:14,z:-58,ry:0,name:'ðŸ“° KIOSCO',col:0x8fc9a8},{x:-14,z:58,ry:Math.PI,name:'ðŸ¥– PANADERÃA',col:0xd8b184}];
 for(const d of defs){merge([box(8,3.6,6,d.x,1.8,d.z,d.ry)],tint(M.conc,d.col));addBox(d.x,d.z,4.4,3.4);
  const st=txTex(d.name,'#101d3d','#ffd400',512,128,72);
  const sg=new THREE.Mesh(new THREE.PlaneGeometry(6,1.5),std({map:st,emissiveMap:st,emissive:0xffffff,emissiveIntensity:.7,roughness:.6,noGI:true}));
  const fx=Math.sin(d.ry),fz=Math.cos(d.ry);sg.position.set(d.x+fx*3.1,3.1,d.z+fz*3.1);sg.rotation.y=d.ry;scene.add(sg);
  NEONS.push({x:d.x+fx*3.4,z:d.z+fz*3.4,c:0xffd400,s:1.5,mat:sg.material});
  const rv=new THREE.Mesh(new THREE.PlaneGeometry(4,1),new THREE.MeshBasicMaterial({map:TX.pajero,side:THREE.DoubleSide}));
  rv.position.set(d.x+fx*4.6,1.7,d.z+fz*4.6);rv.rotation.y=d.ry;rv.visible=false;scene.add(rv);
  SHOPS.push({x:d.x,z:d.z,rv,t:0,done:false,name:d.name});}
 for(const[s,txt,col,nc]of[[ARMORY,TX.gun,0x8a4a4a,0xff5f5f],[STORE,TX.store,0x4a8a5c,0x7CFF6B]]){
  merge([box(7,3.8,6,s.x,1.9,s.z)],tint(M.conc,col));addBox(s.x,s.z,3.8,3.4);
  const sg=new THREE.Mesh(new THREE.PlaneGeometry(6.4,1.6),std({map:txt,emissiveMap:txt,emissive:0xffffff,emissiveIntensity:.8,roughness:.6,noGI:true}));
  sg.position.set(s.x,3.3,s.z-3.05);scene.add(sg);
  NEONS.push({x:s.x,z:s.z-3.4,c:nc,s:1.7,mat:sg.material});
  const wn=new THREE.Mesh(new THREE.PlaneGeometry(4,1.6),M.glass);wn.position.set(s.x,1.5,s.z-3.03);scene.add(wn);}}
function updateShops(dt){const p=camTarget();
 for(const s of SHOPS){if(!s.done&&Math.hypot(p.x-s.x,p.z-s.z)<8){s.done=true;s.t=.001;toast(`ðŸ˜‚ ${s.name}: Â¡PAJERO!`);sfxBlip(500);}
  if(s.t>0&&s.t<1){s.t+=dt*2.2;const k=Math.min(1,s.t);s.rv.scale.setScalar(.2+k*1.1*(1+Math.sin(k*Math.PI)*.25));}
  s.rv.visible=s.done&&camera.position.distanceTo(s.rv.position)<CULL;}}
let TREE_GEO=null,TREE_MATS=null;
async function loadTree(){
 try{const g=await loader.loadAsync('arbol.glb'),root=g.scene;
  let bb=new THREE.Box3().setFromObject(root);const h=bb.getSize(tmpV).y||1;
  root.scale.multiplyScalar(1/h);root.updateMatrixWorld(true);bb=new THREE.Box3().setFromObject(root);
  const c=bb.getCenter(new THREE.Vector3());root.position.set(-c.x,-bb.min.y,-c.z);root.updateMatrixWorld(true);
  const gs=[],ms=[];
  root.traverse(o=>{if(!o.isMesh||!o.geometry?.attributes.position)return;
   let g2=o.geometry.clone();if(g2.index)g2=g2.toNonIndexed();g2.applyMatrix4(o.matrixWorld);
   if(!g2.attributes.normal)g2.computeVertexNormals();
   if(!g2.attributes.uv)g2.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g2.attributes.position.count*2),2));
   for(const k of Object.keys(g2.attributes))if(!['position','normal','uv'].includes(k))g2.deleteAttribute(k);
   gs.push(g2);ms.push(solid(Array.isArray(o.material)?o.material[0]:o.material));});
  if(gs.length){TREE_GEO=BGU.mergeGeometries(gs,true);TREE_MATS=ms;toast('ðŸŒ³ arbol.glb cargado âœ“');}
 }catch(e){toast('ðŸŒ³ arbol.glb no encontrado â€” Ã¡rboles procedurales');}}
function buildTrees(){
 const n=treeSpots.length,d=new THREE.Object3D();
 const hAt=(x,z)=>inForest(x,z)||Math.max(Math.abs(x),Math.abs(z))>230?rand(5.5,9):rand(3.4,5.4);
 if(TREE_GEO){const inst=new THREE.InstancedMesh(TREE_GEO,TREE_MATS,n);
  treeSpots.forEach(([x,z],i)=>{d.position.set(x,0,z);d.rotation.set(0,R()*Math.PI*2,0);d.scale.setScalar(hAt(x,z));
   d.updateMatrix();inst.setMatrixAt(i,d.matrix);CIRC.push({x,z,r:.55});});
  inst.castShadow=Q.shadow>0;inst.frustumCulled=false;scene.add(inst);worldTargets.push(inst);
 }else{const tg=new THREE.CylinderGeometry(.055,.085,.55,6);tg.translate(0,.275,0);
  const lg=new THREE.IcosahedronGeometry(.34,tierName==='low'?0:1);lg.translate(0,.72,0);
  const tr=new THREE.InstancedMesh(tg,M.trunk,n),lv=new THREE.InstancedMesh(lg,M.leaf,n),col=new THREE.Color();
  treeSpots.forEach(([x,z],i)=>{d.position.set(x,0,z);d.rotation.set(0,R()*6,0);d.scale.setScalar(hAt(x,z));d.updateMatrix();
   tr.setMatrixAt(i,d.matrix);lv.setMatrixAt(i,d.matrix);lv.setColorAt(i,col.setHSL(rand(.24,.36),rand(.4,.6),rand(.28,.42)));
   CIRC.push({x,z,r:.55});});
  tr.castShadow=lv.castShadow=Q.shadow>0;scene.add(tr,lv);worldTargets.push(lv);}}
const LAMPS=[];
function buildProps(){
 buildTrees();
 const po=[],he=[],sp=[];
 for(let i=-220;i<=220;i+=44)sp.push([51,i],[i,51],[-51,i],[i,-51]);
 for(const[x,z]of sp){po.push(box(.18,5.4,.18,x,2.7,z));he.push(box(.5,.22,.5,x,5.4,z));CIRC.push({x,z,r:.3});
  LAMPS.push({x,z,c:0xffe9a0,s:1.5});}
 merge(po,M.dark,false);merge(he,M.lamp,false);}

/* ============ PLANTA NUCLEAR ============ */
const FAC={panel:{x:PLANT.x,z:PLANT.z-PLANT.d/2+2.6},exit:{x:PLANT.x,z:PLANT.z+PLANT.d/2-2},workers:[],alarms:[],core:null};
function buildPlant(){
 const X=PLANT.x,Z=PLANT.z,W=PLANT.w,D=PLANT.d,H=12;
 const fl=new THREE.Mesh(new THREE.PlaneGeometry(W,D),M.conc);
 fl.rotation.x=-Math.PI/2;fl.position.set(X,.02,Z);fl.receiveShadow=true;scene.add(fl);worldTargets.push(fl);
 const walls=[],haz=[],mach=[],pipes=[];
 walls.push(box(W,H,.6,X,H/2,Z-D/2));walls.push(box(W,H,.6,X,H/2,Z+D/2));
 walls.push(box(.6,H,D,X-W/2,H/2,Z));walls.push(box(.6,H,D,X+W/2,H/2,Z));
 walls.push(box(W,.6,D,X,H,Z));
 addBox(X,Z-D/2,W/2,.6);addBox(X,Z+D/2,W/2,.6);addBox(X-W/2,Z,.6,D/2);addBox(X+W/2,Z,.6,D/2);
 for(let i=-W/2+3;i<W/2;i+=6)haz.push(box(.35,H,.35,X+i,H/2,Z-D/2+.5));
 const core=new THREE.Mesh(new THREE.CylinderGeometry(4.2,4.6,7,20,1,true),M.reactor);
 core.position.set(X,3.5,Z+2);scene.add(core);FAC.core=core;
 const coreTop=new THREE.Mesh(new THREE.CylinderGeometry(4.4,4.4,.5,20),M.machine);
 coreTop.position.set(X,7.2,Z+2);scene.add(coreTop);
 addBox(X,Z+2,4.8,4.8);
 const pool=new THREE.Mesh(new THREE.CircleGeometry(4,24),std({color:0x0a3a2a,emissive:0x2fff9a,emissiveIntensity:1.4,roughness:.1,metalness:.2,noGI:true}));
 pool.rotation.x=-Math.PI/2;pool.position.set(X,.06,Z+2);scene.add(pool);
 for(let i=0;i<8;i++){const a=i/8*6.28;
  mach.push(box(1.2,4.4,1.2,X+Math.cos(a)*7.4,2.2,Z+2+Math.sin(a)*7.4));
  addBox(X+Math.cos(a)*7.4,Z+2+Math.sin(a)*7.4,.9,.9);}
 for(let i=0;i<6;i++){const mx=X-18+i*7,mz=Z-11;
  mach.push(box(3,2.4,2,mx,1.2,mz));mach.push(box(2,1,1.6,mx,2.9,mz));
  addBox(mx,mz,1.8,1.3);}
 for(let i=0;i<5;i++)pipes.push(box(W-6,.36,.36,X,H-1.8,Z-12+i*5.5));
 for(let i=0;i<4;i++){const t=new THREE.CylinderGeometry(.55,.55,H-2,10);t.translate(X-W/2+3+i*2.2,(H-2)/2,Z+D/2-3);pipes.push(t);}
 haz.push(box(12,.12,2.4,X,.08,Z+D/2-4));
 merge(walls,M.conc);merge(mach,M.machine);merge(pipes,M.rust);merge(haz,M.hazard,false);
 merge([box(W-6,.25,3,X,6.6,Z-D/2+4)],M.machine);
 const rails=[];for(let i=-W/2+4;i<W/2-2;i+=4)rails.push(box(.14,1.1,.14,X+i,7.3,Z-D/2+2.6));
 merge(rails,M.hazard,false);
 const ps=new THREE.Mesh(new THREE.PlaneGeometry(6,1.1),std({map:TX.panelSign,emissiveMap:TX.panelSign,emissive:0xffffff,emissiveIntensity:.8,roughness:.6,noGI:true}));
 ps.position.set(FAC.panel.x,4.4,FAC.panel.z-.4);scene.add(ps);
 merge([box(8,3.6,1.2,FAC.panel.x,1.8,FAC.panel.z-.9)],M.machine);
 addBox(FAC.panel.x,FAC.panel.z-.9,4.2,.9);
 const CC=[0x111418,0xff3b3b,0x59d8ff,0x3b7bff,0x7CFF6B,0xf2f4f6,0xffd400,0xc04dff,0xff3d7f,0xff9d00];
 for(let i=0;i<10;i++){const c=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.3,10),
   std({color:CC[i],emissive:0x1a1a1a,emissiveIntensity:.5,roughness:.4,noGI:true}));
  c.rotation.x=Math.PI/2;c.position.set(FAC.panel.x-3.6+i*.8,2.5,FAC.panel.z-.28);scene.add(c);}
 const ex=new THREE.Mesh(new THREE.PlaneGeometry(3.4,.9),std({map:TX.exitSign,emissiveMap:TX.exitSign,emissive:0xffffff,emissiveIntensity:1.2,roughness:.6,noGI:true}));
 ex.position.set(FAC.exit.x,4.6,FAC.exit.z-.4);ex.rotation.y=Math.PI;scene.add(ex);
 merge([box(4,4.6,.3,FAC.exit.x,2.3,FAC.exit.z-.2)],tint(M.conc,0x2f6b3f));
 NEONS.push({x:FAC.exit.x,z:FAC.exit.z-1,c:0x7CFF6B,s:1.4,mat:ex.material});
 NEONS.push({x:FAC.panel.x,z:FAC.panel.z+.6,c:0x57ff9a,s:1.6,mat:ps.material});
 const rs=new THREE.Mesh(new THREE.PlaneGeometry(6,1),std({map:TX.radSign,emissiveMap:TX.radSign,emissive:0xffffff,emissiveIntensity:.7,roughness:.7,noGI:true}));
 rs.position.set(X,8.4,Z+D/2-.6);rs.rotation.y=Math.PI;scene.add(rs);
 for(let i=0;i<6;i++){const lx=X-16+i*6.4,lz=Z+(i%2?-8:8);
  const head=new THREE.Mesh(new THREE.BoxGeometry(1.6,.25,.8),M.lamp);head.position.set(lx,H-1.2,lz);scene.add(head);
  merge([box(.08,1.2,.08,lx,H-.6,lz)],M.dark,false);LAMPS.push({x:lx,z:lz,c:0xfff0cc,s:2.2});}
 for(let i=0;i<5;i++){const a=new THREE.Mesh(new THREE.SphereGeometry(.35,10,8),M.alarm);
  a.position.set(X-16+i*8,H-2.2,Z-D/2+1);scene.add(a);FAC.alarms.push(a);}
 const sgn=new THREE.Mesh(new THREE.PlaneGeometry(13,2.8),std({map:TX.facSign,emissiveMap:TX.facSign,emissive:0xffffff,emissiveIntensity:.6,roughness:.7,noGI:true}));
 sgn.position.set(X,8,Z+D/2-.6);sgn.rotation.y=Math.PI;scene.add(sgn);}

/* ============ CASA DE YAEL + SET CALZOSKI ============ */
const CAL={cubes:[],carry:null,placed:0,gun:false,cache:null,rec:null,cops:[],cars:[],prevStation:-1,edit:null,gunCut:null,pc:null};
function buildYaelHouse(){
 const w=9,d=7,h=3.6;
 plane(w,d,YH.x,YH.z,M.wood,0,.025);
 merge([
  box(.18,h,d,YH.x-w/2,h/2,YH.z),
  box(.18,h,d,YH.x+w/2,h/2,YH.z),
  box(w,h,.18,YH.x,h/2,YH.z-d/2),
  box(3.95,h,.18,YH.x-2.525,h/2,YH.z+d/2),
  box(3.95,h,.18,YH.x+2.525,h/2,YH.z+d/2)
 ],M.brick);
 const doorOpeningY=YH.z+d/2+.06;
 merge([
  box(1.1,2.2,.14,YH.x,1.1,doorOpeningY),
  box(1.4,1.2,.1,YH.x-2.4,1.9,doorOpeningY),
  box(1.4,1.2,.1,YH.x+2.4,1.9,doorOpeningY)
 ],M.wood);
 merge([box(1.1,.12,1.1,YH.x,.06,YH.z+d/2+.5)],M.wood,false);
 addBox(YH.x-w/2,YH.z,.09,d/2+.2);addBox(YH.x+w/2,YH.z,.09,d/2+.2);
 addBox(YH.x,YH.z-d/2,w/2+.2,.09);
 addBox(YH.x-3.15,YH.z+d/2,1.85,.09);addBox(YH.x+3.15,YH.z+d/2,1.85,.09);
 const rg=new THREE.CylinderGeometry(.02,w*.78,2.6,4,1);rg.rotateY(Math.PI/4);rg.translate(YH.x,h+1.2,YH.z);
 merge([rg],M.roof);
 const fence=[];
 for(let i=-6;i<=6;i+=2){if(Math.abs(i)<1)continue;fence.push(box(.12,1,.12,YH.x+i,.5,YH.z+d/2+5));}
 fence.push(box(12,.08,.08,YH.x,1,YH.z+d/2+5));
 merge(fence,M.wood,false);

 const deskZ=YH.z-2.15;
 merge([
  box(3.2,.12,.92,YH.x-.8,1.05,deskZ),
  box(.12,1.05,.12,YH.x-2.25,.52,deskZ-.28),
  box(.12,1.05,.12,YH.x+.65,.52,deskZ-.28),
  box(.12,1.05,.12,YH.x-2.25,.52,deskZ+.28),
  box(.12,1.05,.12,YH.x+.65,.52,deskZ+.28)
 ],M.wood);
 merge([box(.9,.9,.12,YH.x-.8,.55,deskZ+.95),box(.12,1.15,.12,YH.x-1.25,.58,deskZ+.95),
  box(.12,1.15,.12,YH.x-.35,.58,deskZ+.95)],M.dark,false);
 const editCanvas=document.createElement('canvas');editCanvas.width=512;editCanvas.height=320;
 const eg=editCanvas.getContext('2d');
 eg.fillStyle='#09111f';eg.fillRect(0,0,512,320);
 eg.fillStyle='#ffd400';eg.fillRect(24,25,464,34);
 eg.fillStyle='#111b31';eg.fillRect(24,74,464,166);
 eg.fillStyle='#ff3d7f';eg.fillRect(40,92,180,130);
 eg.fillStyle='#3b7bff';eg.fillRect(230,92,240,50);
 eg.fillStyle='#7CFF6B';eg.fillRect(230,152,240,70);
 eg.fillStyle='#fff';eg.font='bold 26px Arial';eg.textAlign='center';eg.fillText('CALZOSKI EDIT',256,50);
 eg.fillStyle='#ffd400';for(let i=0;i<9;i++)eg.fillRect(38+i*49,258,42,28);
 const editTex=new THREE.CanvasTexture(editCanvas);editTex.colorSpace=THREE.SRGBColorSpace;
 const monitor=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.22),std({map:editTex,emissiveMap:editTex,emissive:0xb6c8ff,emissiveIntensity:.75,roughness:.35,noGI:true}));
 monitor.position.set(YH.x-.8,1.66,deskZ-.02);monitor.rotation.y=Math.PI;scene.add(monitor);
 merge([box(1.9,.12,.08,YH.x-.8,1.06,deskZ-.02)],M.dark,false);
 merge([box(1.25,.05,.32,YH.x-.8,1.12,deskZ+.32)],M.dark,false);
 merge([box(.18,.18,.18,YH.x+.35,1.18,deskZ+.18)],M.machine,false);
 merge([box(1.8,.06,.45,YH.x-.8,.08,deskZ+.82)],M.wood,false);
 CAL.pc={x:YH.x-.8,z:deskZ+.75};
 const legs=[];
 for(const a of[0,2.1,4.2]){legs.push(box(.08,1.6,.08,TRIPOD.x+Math.sin(a)*.5,.8,TRIPOD.z+Math.cos(a)*.5));}
 merge(legs,M.dark,false);
 merge([box(.5,.36,.6,TRIPOD.x,1.7,TRIPOD.z)],M.machine);
 const lens=new THREE.Mesh(new THREE.CylinderGeometry(.12,.14,.2,10),M.glass);
 lens.rotation.x=Math.PI/2;lens.position.set(TRIPOD.x,1.7,TRIPOD.z-.36);scene.add(lens);
 const rec=new THREE.Mesh(new THREE.SphereGeometry(.06,8,6),std({color:0xff2020,emissive:0xff0000,emissiveIntensity:1.4,noGI:true}));
 rec.position.set(TRIPOD.x+.22,1.86,TRIPOD.z-.2);scene.add(rec);CAL.recLight=rec;
 const tape=[];
 tape.push(box(3.4,.03,.12,SET.x,.05,SET.z-1.7));tape.push(box(3.4,.03,.12,SET.x,.05,SET.z+1.7));
 tape.push(box(.12,.03,3.4,SET.x-1.7,.05,SET.z));tape.push(box(.12,.03,3.4,SET.x+1.7,.05,SET.z));
 merge(tape,std({color:0xffd400,emissive:0x665500,emissiveIntensity:.4,roughness:.7,noGI:true}),false);
 const bd=new THREE.Mesh(new THREE.PlaneGeometry(4.6,2),std({map:TX.calz,emissiveMap:TX.calz,emissive:0xffffff,emissiveIntensity:.6,roughness:.7,noGI:true}));
 bd.position.set(SET.x,1.4,SET.z-2.4);scene.add(bd);
 NEONS.push({x:SET.x,z:SET.z-2.6,c:0xff3d7f,s:1.4,mat:bd.material});
 const cache=new THREE.Group();
 const cbox=new THREE.Mesh(new THREE.BoxGeometry(.5,.22,.3),M.gunWood);cache.add(cbox);
 const cuzi=new THREE.Mesh(new THREE.BoxGeometry(.34,.12,.1),M.gunMetal);cuzi.position.set(0,.16,0);cache.add(cuzi);
 cache.position.set(YH.x,.35,YH.z+d/2-.6);cache.visible=false;scene.add(cache);
 CAL.cache=cache;
 CAL.cacheMark=sprite(TX.wrench,YH.x,1.4,YH.z+d/2-.6,.8);CAL.cacheMark.visible=false;}

/* ============ AUTOS ============ */
const cars=[];
const CAR_COLORS={beater:[0x4a6f9c,0x7a8f6a,0x9c5a4a,0x8a8f96,0xb0a068,0x5f7a8a],
 suv:[0x1b3a5c,0x22262c,0xe8eaee,0x8a1f2a,0x2f4f3f,0x4a4f58],
 sedan:[0xb0a860,0x9aa4a8,0x1f2228,0x6a7a52,0x8a6a4a,0xd8d4c8]};
function carPaintMat(kind,hex){
 if(kind==='beater')return std({map:beaterTex(hex),roughness:.82,metalness:.35,envMapIntensity:.55,giK:.5});
 if(tierName==='low')return std({color:hex,roughness:kind==='suv'?.28:.22,metalness:.85,envMapIntensity:1.6,noGI:true});
 return new THREE.MeshPhysicalMaterial({color:hex,clearcoat:1,clearcoatRoughness:kind==='suv'?.08:.05,
  roughness:kind==='suv'?.3:.2,metalness:.82,envMapIntensity:1.9});}
function makeWheel(kind,r,w,deflated,missingCap){
 const g=new THREE.Group(),rr=deflated?r*.86:r,seg=tierName==='low'?10:16;
 const tire=new THREE.Mesh(new THREE.CylinderGeometry(rr,rr,w,seg),kind==='beater'?M.dustTire:M.tire);
 tire.rotation.z=Math.PI/2;tire.castShadow=Q.shadow>0;g.add(tire);
 if(kind==='beater'){
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(rr*.55,rr*.55,w*1.04,10),missingCap?M.rust:M.dullChrome);
  hub.rotation.z=Math.PI/2;g.add(hub);
 }else{
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(rr*.66,rr*.66,w*.9,seg),M.alloy);disc.rotation.z=Math.PI/2;g.add(disc);
  const inner=new THREE.Mesh(new THREE.CylinderGeometry(rr*.6,rr*.6,w*.95,seg),M.blackTrim);inner.rotation.z=Math.PI/2;g.add(inner);
  if(tierName!=='low'){const sp=kind==='suv'?5:6;
   for(let i=0;i<sp;i++){const a=i/sp*Math.PI*2;const s=new THREE.Mesh(new THREE.BoxGeometry(w*1.02,rr*.58,.07),M.alloy);
    s.position.set(0,Math.sin(a)*rr*.3,Math.cos(a)*rr*.3);s.rotation.x=-a;g.add(s);}}
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(rr*.16,rr*.16,w*1.1,8),M.chrome);cap.rotation.z=Math.PI/2;g.add(cap);}
 return g;}
function addGlass(g,w,h,d,x,y,z,mat,rx=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
 m.position.set(x,y,z);m.rotation.x=rx;g.add(m);return m;}
function plate(g,x,y,z,rot,tex){const m=new THREE.Mesh(new THREE.PlaneGeometry(.52,.14),std({map:tex||TX.plate,roughness:.7,noGI:true}));
 m.position.set(x,y,z);m.rotation.y=rot;g.add(m);}
function buildBeater(hex){
 const g=new THREE.Group(),pm=carPaintMat('beater',hex);
 const B=(w,h,d,x,y,z,m,rx=0,rz=0)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m||pm);
  b.position.set(x,y,z);b.rotation.x=rx;b.rotation.z=rz;b.castShadow=Q.shadow>0;g.add(b);return b;};
 B(2.02,.5,4.9,0,.62,0);B(1.96,.22,1.7,0,.9,1.55);B(1.96,.2,1.3,0,.88,-1.75);
 B(1.86,.62,2.25,0,1.2,-.25);B(1.9,.1,2.3,0,1.53,-.25);
 addGlass(g,1.74,.5,.06,0,1.24,.9,M.dustGlass,-.18);addGlass(g,1.74,.46,.06,0,1.24,-1.4,M.dustGlass,.16);
 for(const sx of[-1,1])addGlass(g,.05,.42,2,sx*.92,1.24,-.25,M.dustGlass);
 B(2.08,.2,.24,0,.5,2.48,M.dullChrome,0,.012);B(2.08,.2,.24,0,.5,-2.48,M.dullChrome,0,-.008);
 B(1.5,.26,.1,0,.78,2.42,M.dullChrome);
 for(const sx of[-1,1])for(const o of[.52,.78]){
  const lamp=new THREE.Mesh(new THREE.CylinderGeometry(.115,.115,.1,10),M.headlight);lamp.rotation.x=Math.PI/2;lamp.position.set(sx*o,.8,2.47);g.add(lamp);}
 for(const sx of[-1,1]){const t=new THREE.Mesh(new THREE.BoxGeometry(.3,.14,.08),M.taillight);t.position.set(sx*.78,.82,-2.46);g.add(t);}
 B(.9,.06,.5,-.35,1.56,-.2,M.rust);B(.4,.05,.35,.55,.92,1.3,M.rust);
 plate(g,0,.42,2.6,0,TX.plate2);
 const wheels=[];for(const[wx,wz,def,miss]of[[-1,1.62,false,true],[1,1.62,false,false],[-1,-1.62,true,false],[1,-1.62,false,true]]){
  const w=makeWheel('beater',.4,.28,def,miss);w.position.set(wx,def?.35:.4,wz);g.add(w);wheels.push(w);}
 g.rotation.z=.008;return {group:g,wheels,kind:'beater'};}
function buildSUV(hex,police){
 const g=new THREE.Group(),pm=carPaintMat('suv',police?0xf2f4f6:hex);
 const B=(w,h,d,x,y,z,m,rx=0)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m||pm);
  b.position.set(x,y,z);b.rotation.x=rx;b.castShadow=Q.shadow>0;g.add(b);return b;};
 B(2.04,.62,4.6,0,.92,0);B(2.06,.3,4.3,0,.62,0,M.blackTrim);B(1.94,.26,1.35,0,1.28,1.5);
 B(1.9,.78,2.7,0,1.62,-.2);B(1.86,.1,2.6,0,2.02,-.2);
 for(const sx of[-1,1])B(.07,.09,2.4,sx*.78,2.1,-.2,M.chrome);
 addGlass(g,1.78,.62,.06,0,1.66,1.1,M.carGlass,-.22);addGlass(g,1.74,.56,.06,0,1.66,-1.52,M.carGlass,.14);
 for(const sx of[-1,1]){addGlass(g,.05,.5,1.15,sx*.94,1.68,.35,M.carGlass);addGlass(g,.05,.5,1,sx*.94,1.68,-.85,M.carGlass);}
 B(1.62,.44,.12,0,1.05,2.28,M.blackTrim);
 for(let i=0;i<3;i++)B(1.5,.05,.05,0,.92+i*.13,2.34,M.chrome);
 B(1.66,.06,.08,0,1.34,2.24,M.drl);
 for(const sx of[-1,1]){B(.42,.16,.1,sx*.72,1.16,2.3,M.headlight);B(.3,.1,.09,sx*.78,.72,2.3,M.headlight);}
 B(1.9,.16,.16,0,.5,2.3,M.blackTrim);B(1.2,.1,.14,0,.44,2.34,M.chrome);
 for(const sx of[-1,1]){const t=new THREE.Mesh(new THREE.BoxGeometry(.42,.2,.08),M.taillight);t.position.set(sx*.76,1.28,-2.32);g.add(t);}
 for(const sx of[-1,1])for(const wz of[1.5,-1.5])B(.12,.5,1.2,sx*1.03,.72,wz,M.blackTrim);
 plate(g,0,.78,2.4,0,TX.plate2);
 if(police){B(2.06,.24,2,0,.92,-.1,M.blackTrim);
  const r=new THREE.Mesh(new THREE.BoxGeometry(.5,.16,.3),std({color:0xff2222,emissive:0xff0000,emissiveIntensity:2,noGI:true}));
  const bl=new THREE.Mesh(new THREE.BoxGeometry(.5,.16,.3),std({color:0x2255ff,emissive:0x0044ff,emissiveIntensity:2,noGI:true}));
  r.position.set(-.3,2.16,-.2);bl.position.set(.3,2.16,-.2);const bar=new THREE.Group();bar.add(r,bl);g.add(bar);g.userData.bar=[r,bl];}
 const wheels=[];for(const[wx,wz]of[[-1,1.5],[1,1.5],[-1,-1.5],[1,-1.5]]){
  const w=makeWheel('suv',.47,.32,false,false);w.position.set(wx,.47,wz);g.add(w);wheels.push(w);}
 return {group:g,wheels,kind:'suv'};}
function buildSedan(hex){
 const g=new THREE.Group(),pm=carPaintMat('sedan',hex);
 const B=(w,h,d,x,y,z,m,rx=0)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m||pm);
  b.position.set(x,y,z);b.rotation.x=rx;b.castShadow=Q.shadow>0;g.add(b);return b;};
 B(1.98,.52,4.7,0,.72,0);B(1.94,.2,1.5,0,.98,1.5);B(1.94,.2,1.25,0,.98,-1.72);
 B(1.82,.6,2.3,0,1.26,-.28);B(1.78,.09,2.15,0,1.57,-.3);
 addGlass(g,1.7,.56,.06,0,1.3,.88,M.carGlass,-.32);addGlass(g,1.66,.5,.06,0,1.3,-1.42,M.carGlass,.26);
 for(const sx of[-1,1]){addGlass(g,.05,.44,1.05,sx*.9,1.3,.2,M.carGlass);addGlass(g,.05,.44,.95,sx*.9,1.3,-.85,M.carGlass);}
 B(1.3,.3,.1,0,.92,2.34,M.blackTrim);B(1.36,.34,.05,0,.92,2.31,M.chrome);
 const sl=new THREE.Mesh(new THREE.BoxGeometry(1.1,.05,.05),M.chrome);sl.position.set(0,.92,2.38);sl.rotation.z=.28;g.add(sl);
 for(const sx of[-1,1]){const hl=new THREE.Mesh(new THREE.BoxGeometry(.52,.18,.14),M.headlight);
  hl.position.set(sx*.68,1,2.3);hl.rotation.y=sx*-.16;g.add(hl);
  const fg=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.08,8),M.headlight);fg.rotation.x=Math.PI/2;fg.position.set(sx*.72,.58,2.3);g.add(fg);}
 B(1.86,.16,.14,0,.5,2.3,M.blackTrim);
 for(const sx of[-1,1]){const t=new THREE.Mesh(new THREE.BoxGeometry(.44,.18,.08),M.taillight);t.position.set(sx*.72,1.02,-2.36);g.add(t);}
 plate(g,0,.68,2.42,0,TX.plate);
 const wheels=[];for(const[wx,wz]of[[-.98,1.52],[.98,1.52],[-.98,-1.52],[.98,-1.52]]){
  const w=makeWheel('sedan',.44,.3,false,false);w.position.set(wx,.44,wz);g.add(w);wheels.push(w);}
 return {group:g,wheels,kind:'sedan'};}
function zoneKind(x,z){if(x<-50&&z>50)return 'beater';if(x>50&&z<-50)return 'suv';if(x<-50&&z<-50)return 'sedan';
 return ['beater','suv','sedan'][(R()*3)|0];}
function makeCar(x,z,ry,kind,hex,police){
 kind=kind||zoneKind(x,z);
 const b=kind==='beater'?buildBeater(hex):kind==='suv'?buildSUV(hex,police):buildSedan(hex);
 const g=b.group;g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);blob(g,3.6).scale.set(1,1.5,1);
 const car={mesh:g,wheels:b.wheels,kind,heading:ry,speed:0,isPolice:!!police,
  hp:kind==='beater'?170:260,dead:false,smokeT:0,ai:false,route:null,wi:0,color:hex};
 g.userData.carRef=car;cars.push(car);CIRC.push({x,z,r:2.3,car});return car;}
function carCollide(c){const p=c.mesh.position,[x,z]=collide(p.x,p.z,1.8);
 if((x-p.x)**2+(z-p.z)**2>.0001)c.speed*=-.25;p.x=x;p.z=z;}
function destroyCar(c){if(c.dead)return;c.dead=true;const p=c.mesh.position;explode(p.x,p.y+.6,p.z,1.1);scene.remove(c.mesh);
 const i=cars.indexOf(c);if(i>=0)cars.splice(i,1);const j=police.indexOf(c);if(j>=0)police.splice(j,1);
 const k=CAL.cars.indexOf(c);if(k>=0)CAL.cars.splice(k,1);
 if(state.inCar===c){state.inCar=null;avatars[state.controlled].obj.visible=true;}
 state.money+=300;state.stars=clamp(state.stars+1,0,5);toast('ðŸ’¥ Auto destruido +$300');}
const ROUTE=[[47,-47],[47,47],[-47,47],[-47,-47]];
function spawnTraffic(){
 for(let i=0;i<Q.traffic;i++){const seg=i%4,a=ROUTE[seg],b=ROUTE[(seg+1)%4];
  const t=rand(.15,.85),x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
  const kind=['beater','suv','sedan'][i%3];
  const c=makeCar(x,z,Math.atan2(b[0]-a[0],b[1]-a[1]),kind,CAR_COLORS[kind][(R()*6)|0]);
  c.ai=true;c.route=ROUTE;c.wi=(seg+1)%4;c.speed=9;}
 const spots=[[-70,120,'beater'],[-130,90,'beater'],[-90,180,'beater'],[70,-70,'suv'],[120,-100,'suv'],
  [180,-60,'suv'],[-70,-70,'sedan'],[-130,-110,'sedan'],[-180,-80,'sedan'],[110,110,'beater'],[160,140,'suv'],
  [200,180,'sedan'],[60,52,'sedan'],[-58,-60,'beater']].slice(0,Q.parked);
 for(const[x,z,k]of spots)makeCar(x,z,R()*Math.PI*2,k,CAR_COLORS[k][(R()*6)|0]);}
function updateTraffic(dt){
 for(const c of cars){if(!c.ai||c.dead||state.inCar===c)continue;
  const wp=c.route[c.wi],dx=wp[0]-c.mesh.position.x,dz=wp[1]-c.mesh.position.z,d=Math.hypot(dx,dz);
  if(d<6){c.wi=(c.wi+1)%c.route.length;continue;}
  let diff=Math.atan2(dx,dz)-c.heading;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
  c.heading+=clamp(diff,-dt*1.4,dt*1.4);
  const pt=camTarget(),pd=Math.hypot(pt.x-c.mesh.position.x,pt.z-c.mesh.position.z);
  c.speed=THREE.MathUtils.lerp(c.speed,pd<7?2:10,dt*1.5);
  c.mesh.position.x+=Math.sin(c.heading)*c.speed*dt;c.mesh.position.z+=Math.cos(c.heading)*c.speed*dt;
  c.mesh.rotation.y=c.heading;for(const w of c.wheels)w.rotation.x+=c.speed*dt*2.2;carCollide(c);}}

/* ============ ARMAS ============ */
const WEAPONS=[{n:'ðŸ‘Š PuÃ±os',melee:true,dmg:30,rate:.42,price:0},{n:'ðŸ”« Pistola',dmg:40,rate:.34,pel:1,price:0},
 {n:'ðŸ”« Uzi',dmg:16,rate:.1,pel:1,price:600},{n:'ðŸ”« Escopeta',dmg:14,rate:.85,pel:5,price:1400},
 {n:'ðŸ’¥ Minigun Yeye',dmg:9,rate:.07,pel:1,price:5500}];
function buildWeapon(i){const g=new THREE.Group();if(i===0)return g;
 const add=(w,h,d,x,y,z,m)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);b.position.set(x,y,z);g.add(b);};
 if(i===1){add(.07,.1,.3,0,0,.14,M.gunMetal);add(.065,.17,.09,0,-.11,.02,M.gunGrip);}
 else if(i===2){add(.08,.12,.4,0,0,.18,M.gunMetal);add(.06,.2,.08,0,-.13,.02,M.gunGrip);add(.05,.22,.06,0,-.14,.14,M.gunMetal);}
 else if(i===3){add(.09,.1,.62,0,0,.26,M.gunMetal);add(.08,.13,.24,0,-.05,-.12,M.gunWood);
  const b=new THREE.Mesh(new THREE.CylinderGeometry(.028,.028,.5,8),M.gunMetal);b.rotation.x=Math.PI/2;b.position.set(0,.04,.4);g.add(b);}
 else{add(.16,.18,.3,0,0,.05,M.gunMetal);add(.08,.2,.1,0,-.14,-.04,M.gunGrip);
  for(let k=0;k<6;k++){const a=k/6*Math.PI*2;const b=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.5,6),M.gunMetal);
   b.rotation.x=Math.PI/2;b.position.set(Math.cos(a)*.055,Math.sin(a)*.055,.36);g.add(b);}}
 const mz=new THREE.Object3D();mz.position.set(0,.03,i===3?.72:i===4?.62:.34);g.add(mz);g.userData.muzzle=mz;return g;}

/* ============ R15 ============ */
const R15=['head','upperTorso','lowerTorso','leftUpperArm','leftLowerArm','leftHand','rightUpperArm','rightLowerArm','rightHand',
 'leftUpperLeg','leftLowerLeg','leftFoot','rightUpperLeg','rightLowerLeg','rightFoot'];
const norm=s=>(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const NAME_MAP=[['leftlowerarm','leftLowerArm'],['rightlowerarm','rightLowerArm'],['lefthand','leftHand'],['righthand','rightHand'],
 ['leftupperarm','leftUpperArm'],['rightupperarm','rightUpperArm'],['leftarm','leftUpperArm'],['rightarm','rightUpperArm'],
 ['leftupperleg','leftUpperLeg'],['rightupperleg','rightUpperLeg'],['leftlowerleg','leftLowerLeg'],['rightlowerleg','rightLowerLeg'],
 ['leftfoot','leftFoot'],['rightfoot','rightFoot'],['leftleg','leftUpperLeg'],['rightleg','rightUpperLeg'],
 ['uppertorso','upperTorso'],['lowertorso','lowerTorso'],['head','head'],['torso','upperTorso']];
function matchPart(n){const s=norm(n);if(!s)return null;for(const[k,v]of NAME_MAP)if(s.includes(k))return v;return null;}
function joint(n){return n?{n,q:n.quaternion.clone(),p:n.position.clone()}:null;}
function r15Blocky(pal){
 const P={skin:0xd9a37c,shirt:0x3f7fd1,pants:0x2c2f3a,hair:0x241a12,shoe:0x222222,...pal};
 const H=1.8,footH=.09,loLeg=.34,upLeg=.34,loTor=.18,upTor=.40,headS=.30,upArm=.30,loArm=.28,handH=.10;
 const hipY=footH+loLeg+upLeg,legX=.125,armX=.33;
 const wrap=new THREE.Group(),face=new THREE.Group();wrap.add(face);const J={};
 const mk=(parent,key,pos)=>{const g=new THREE.Group();g.position.copy(pos);parent.add(g);J[key]=joint(g);return g;};
 const part=(parent,geos)=>{const m=new THREE.Mesh(BGU.mergeGeometries(geos,false),BMAT);
  m.castShadow=Q.shadow>0;m.frustumCulled=false;parent.add(m);return m;};
 const hips=mk(face,'hips',new THREE.Vector3(0,hipY,0));
 part(hips,[paint(box(.44,loTor,.24,0,loTor/2,0),P.pants)]);
 const waist=mk(hips,'waist',new THREE.Vector3(0,loTor,0));
 const tg=[paint(box(.5,upTor,.26,0,upTor/2,0),P.shirt)];
 if(P.vest)tg.push(paint(box(.54,upTor*.8,.3,0,upTor*.5,0),P.vest));
 if(P.tie)tg.push(paint(box(.09,.3,.04,0,upTor*.55,.16),P.tie));
 part(waist,tg);
 const neck=mk(waist,'neck',new THREE.Vector3(0,upTor,0));
 const hg=[paint(box(headS,headS,headS,0,headS/2+.02,0),P.skin),paint(box(headS+.03,.07,headS+.03,0,headS+.03,0),P.hair)];
 if(P.helmet)hg.push(paint(box(headS+.09,.14,headS+.09,0,headS+.05,0),P.helmet));
 if(P.longHair)hg.push(paint(box(headS+.02,headS*.85,.07,0,headS*.45,-headS/2-.03),P.hair));
 part(neck,hg);
 const eye=new THREE.MeshBasicMaterial({color:0x111111});
 for(const sx of[-.07,.07]){const e=new THREE.Mesh(new THREE.BoxGeometry(.045,.055,.02),eye);e.position.set(sx,headS*.55,headS/2+.01);neck.add(e);}
 const mo=new THREE.Mesh(new THREE.BoxGeometry(.09,.022,.02),eye);mo.position.set(0,headS*.3,headS/2+.01);neck.add(mo);
 for(const[side,sx]of[['L',-1],['R',1]]){
  const sh=mk(waist,'sh'+side,new THREE.Vector3(sx*armX,upTor-.05,0));
  part(sh,[paint(box(.16,upArm,.16,0,-upArm/2,0),P.shirt)]);
  const el=mk(sh,'el'+side,new THREE.Vector3(0,-upArm,0));
  part(el,[paint(box(.15,loArm,.15,0,-loArm/2,0),P.skin)]);
  const wr=mk(el,'wr'+side,new THREE.Vector3(0,-loArm,0));
  part(wr,[paint(box(.15,handH,.15,0,-handH/2,0),P.skin)]);
  const hp=mk(hips,'hip'+side,new THREE.Vector3(sx*legX,0,0));
  part(hp,[paint(box(.21,upLeg,.22,0,-upLeg/2,0),P.pants)]);
  const kn=mk(hp,'knee'+side,new THREE.Vector3(0,-upLeg,0));
  part(kn,[paint(box(.19,loLeg,.2,0,-loLeg/2,0),P.pants)]);
  const an=mk(kn,'ank'+side,new THREE.Vector3(0,-loLeg,0));
  part(an,[paint(box(.21,footH,.32,0,-footH/2,.05),P.shoe)]);}
 const hand=new THREE.Object3D();hand.position.set(0,-handH-.02,.07);J.wrR.n.add(hand);
 blob(wrap,1.5);
 const total=hipY+loTor+upTor+headS+.05;wrap.scale.setScalar(H/total);
 return {obj:wrap,faceNode:face,J,hand,palette:P,glb:false,flip:false,fx:1,proxy:null,P:null,lod:0,
  wrapScale:H/total,cur:{},yaw:0,step:0,shootT:0,recoil:0,punchT:0,punchSide:0,rig:'R15 proc',parts:15,
  owned:[true,false,false,false,false]};}
function trisGeo(src,tris){
 const n=tris.length*3,p=new Float32Array(n*3),no=new Float32Array(n*3),uv=new Float32Array(n*2);
 const sp=src.attributes.position,sn=src.attributes.normal,su=src.attributes.uv;let k=0;
 for(const t of tris)for(let j=0;j<3;j++){const i=t*3+j;
  p[k*3]=sp.getX(i);p[k*3+1]=sp.getY(i);p[k*3+2]=sp.getZ(i);
  no[k*3]=sn.getX(i);no[k*3+1]=sn.getY(i);no[k*3+2]=sn.getZ(i);
  uv[k*2]=su.getX(i);uv[k*2+1]=su.getY(i);k++;}
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(no,3));
 g.setAttribute('uv',new THREE.BufferAttribute(uv,2));return g;}
function components(geo){
 const pos=geo.attributes.position,tc=pos.count/3;
 const key=i=>`${Math.round(pos.getX(i)*8192)},${Math.round(pos.getY(i)*8192)},${Math.round(pos.getZ(i)*8192)}`;
 const map=new Map(),par=new Int32Array(tc);for(let i=0;i<tc;i++)par[i]=i;
 const find=a=>{while(par[a]!==a){par[a]=par[par[a]];a=par[a];}return a;};
 for(let t=0;t<tc;t++)for(let k=0;k<3;k++){const kk=key(t*3+k),arr=map.get(kk);
  if(arr){const r=find(t);for(const o of arr){const r2=find(o);if(r2!==r)par[r2]=r;}arr.push(t);}else map.set(kk,[t]);}
 const gr=new Map();for(let t=0;t<tc;t++){const r=find(t);if(!gr.has(r))gr.set(r,[]);gr.get(r).push(t);}
 return [...gr.values()].map(tr=>trisGeo(geo,tr));}
function splitX(geo){const pos=geo.attributes.position,tc=pos.count/3,L=[],Rr=[];
 for(let t=0;t<tc;t++){let cx=0;for(let j=0;j<3;j++)cx+=pos.getX(t*3+j);(cx/3<0?L:Rr).push(t);}
 const o=[];if(L.length)o.push(trisGeo(geo,L));if(Rr.length)o.push(trisGeo(geo,Rr));return o;}
function segmentR15(parts,H,W){
 const hipsY=H*.47,neckY=H*.82,armX=W*.25,out={};for(const k of R15)out[k]=[];
 const La=[],Ra=[],Ll=[],Rl=[],C=[];
 for(const p of parts){const ax=Math.abs(p.c.x);
  if(p.c.y>neckY){out.head.push(p);continue;}
  if(ax>armX&&p.c.y>H*.32){(p.c.x<0?La:Ra).push(p);continue;}
  if(p.c.y<hipsY&&ax<=armX){(p.c.x<0?Ll:Rl).push(p);continue;}C.push(p);}
 for(const p of C)(p.c.y>H*.58?out.upperTorso:out.lowerTorso).push(p);
 if(!out.upperTorso.length&&out.lowerTorso.length)out.upperTorso.push(out.lowerTorso.shift());
 if(!out.lowerTorso.length&&out.upperTorso.length>1)out.lowerTorso.push(out.upperTorso.pop());
 const s3=(arr,hi,mid,lo)=>{if(!arr.length)return;let mn=Infinity,mx=-Infinity;
  for(const p of arr){mn=Math.min(mn,p.box.min.y);mx=Math.max(mx,p.box.max.y);}
  const sp=Math.max(1e-4,mx-mn),t1=mn+sp*.62,t2=mn+sp*.28;
  for(const p of arr)(p.c.y>t1?hi:p.c.y>t2?mid:lo).push(p);
  if(!hi.length&&mid.length)hi.push(mid.shift());if(!hi.length&&lo.length)hi.push(lo.shift());
  if(!mid.length&&lo.length>1)mid.push(lo.shift());};
 s3(La,out.leftUpperArm,out.leftLowerArm,out.leftHand);s3(Ra,out.rightUpperArm,out.rightLowerArm,out.rightHand);
 s3(Ll,out.leftUpperLeg,out.leftLowerLeg,out.leftFoot);s3(Rl,out.rightUpperLeg,out.rightLowerLeg,out.rightFoot);
 return out;}
async function loadR15(url,fallback){
 let gltf=null;
 try{gltf=await loader.loadAsync(url);}catch(e){toast(`âš ï¸ ${url} no encontrado â€” R15 procedural`);return r15Blocky(fallback);}
 const root=gltf.scene,wrap=new THREE.Group();wrap.add(root);
 let bb=new THREE.Box3().setFromObject(root);const H=1.8,s=H/(bb.getSize(tmpV).y||1);
 root.scale.multiplyScalar(s);root.updateMatrixWorld(true);bb=new THREE.Box3().setFromObject(root);
 const c0=bb.getCenter(new THREE.Vector3());root.position.set(-c0.x,-bb.min.y,-c0.z);wrap.updateMatrixWorld(true);
 bb=new THREE.Box3().setFromObject(root);const W=Math.max(.4,bb.max.x-bb.min.x);
 root.traverse(o=>{if(o.isMesh){o.castShadow=Q.shadow>0;o.frustumCulled=false;
  if(!o.isSkinnedMesh)o.material=solid(Array.isArray(o.material)?o.material[0]:o.material);}});
 const bones=[];root.traverse(o=>{if(o.isBone)bones.push(o);});
 if(bones.length>=8){const found={};
  for(const b of bones){const k=matchPart(b.name);if(k&&!found[k])found[k]=b;}
  if(found.leftUpperLeg&&found.rightUpperLeg){
   wrap.remove(root);const face=new THREE.Group();face.rotation.y=FACE_FLIP?Math.PI:0;face.add(root);wrap.add(face);
   const J={},hipsN=found.lowerTorso||found.upperTorso;
   J.hips=joint(hipsN);J.waist=joint(found.upperTorso!==hipsN?found.upperTorso:null);J.neck=joint(found.head);
   J.shL=joint(found.leftUpperArm);J.elL=joint(found.leftLowerArm);J.wrL=joint(found.leftHand);
   J.shR=joint(found.rightUpperArm);J.elR=joint(found.rightLowerArm);J.wrR=joint(found.rightHand);
   J.hipL=joint(found.leftUpperLeg);J.kneeL=joint(found.leftLowerLeg);J.ankL=joint(found.leftFoot);
   J.hipR=joint(found.rightUpperLeg);J.kneeR=joint(found.rightLowerLeg);J.ankR=joint(found.rightFoot);
   const hand=new THREE.Object3D();hand.position.set(0,-.06,FACE_FLIP?-.08:.08);
   (found.rightHand||found.rightLowerArm||found.rightUpperArm||root).add(hand);blob(wrap);
   const cnt=Object.keys(found).length;toast(`ðŸ¦´ ${url}: esqueleto R15 (${cnt}) âœ“`);
   return {obj:wrap,faceNode:face,J,hand,palette:fallback,glb:true,flip:FACE_FLIP,fx:FACE_FLIP?-1:1,proxy:null,P:null,
    lod:0,wrapScale:1,cur:{},yaw:0,step:0,shootT:0,recoil:0,punchT:0,punchSide:0,rig:'R15 huesos',parts:cnt,
    owned:[true,false,false,false,false]};}}
 const nodes=[];root.traverse(o=>{if(o.isMesh&&o.geometry?.attributes.position)nodes.push(o);});
 const prep=o=>{let g=o.geometry.clone();if(g.index)g=g.toNonIndexed();g.applyMatrix4(o.matrixWorld);
  if(!g.attributes.normal)g.computeVertexNormals();
  if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
  for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);return g;};
 const named={};for(const o of nodes){const k=matchPart(o.name)||matchPart(o.parent?.name);if(k&&!named[k])named[k]=o;}
 let slots;
 if(Object.keys(named).length>=8){slots={};for(const k of R15)slots[k]=[];
  for(const o of nodes){const k=matchPart(o.name)||matchPart(o.parent?.name),g=prep(o);
   let pieces=[g];if(!k){g.computeBoundingBox();const b=g.boundingBox;if(b.min.x<-W*.02&&b.max.x>W*.02)pieces=splitX(g);}
   for(const pc of pieces){pc.computeBoundingBox();const c=pc.boundingBox.getCenter(new THREE.Vector3());
    const target=k||(c.y>H*.82?'head':(c.y<H*.47?(c.x<0?'leftUpperLeg':'rightUpperLeg'):'upperTorso'));
    slots[target].push({geo:pc,mat:Array.isArray(o.material)?o.material[0]:o.material,box:pc.boundingBox,c});}}
 }else{const chunks=[];
  for(const o of nodes){const g=prep(o),mat=Array.isArray(o.material)?o.material[0]:o.material;
   let comps=components(g);if(comps.length<2)comps=[g];
   for(const cg of comps){cg.computeBoundingBox();const b=cg.boundingBox;
    const pieces=(b.min.x<-W*.02&&b.max.x>W*.02)?splitX(cg):[cg];
    for(const pc of pieces)chunks.push({geo:pc,mat});}}
  if(!chunks.length)return r15Blocky(fallback);
  const parts=chunks.map(p=>{p.geo.computeBoundingBox();return{...p,box:p.geo.boundingBox,c:p.geo.boundingBox.getCenter(new THREE.Vector3())};});
  slots=segmentR15(parts,H,W);}
 for(const side of['left','right']){const key=side+'UpperLeg',other=(side==='left'?'right':'left')+'UpperLeg';
  const l=slots[key];if(!l||!l.length)continue;const keep=[],move=[];
  for(const p of l){const sg=side==='left'?-1:1;(Math.sign(p.c.x||sg)===sg?keep:move).push(p);}
  if(move.length){slots[key]=keep;slots[other].push(...move);}}
 const filled=Object.keys(slots).filter(k=>slots[k].length).length;
 if(filled<4){toast(`âš ï¸ ${url}: piezas insuficientes â€” R15 procedural`);return r15Blocky(fallback);}
 wrap.remove(root);const face=new THREE.Group();face.rotation.y=FACE_FLIP?Math.PI:0;wrap.add(face);
 const J={},boxes={},geoOf=k=>slots[k]&&slots[k].length?slots[k]:null;
 for(const k of R15){const l=geoOf(k);if(!l){boxes[k]=null;continue;}const b=new THREE.Box3();for(const p of l)b.union(p.box);boxes[k]=b;}
 const hb=boxes.lowerTorso||boxes.upperTorso,hipsPos=new THREE.Vector3(0,hb?hb.min.y:H*.47,0);
 const wb=boxes.upperTorso,waistPos=new THREE.Vector3(0,wb?wb.min.y:hipsPos.y+.18,0);
 const nb=boxes.head,neckPos=new THREE.Vector3(0,nb?nb.min.y:(wb?wb.max.y:H*.82),0);
 const mk=(parent,key,wp)=>{const g=new THREE.Group();g.position.copy(wp).sub(parent.userData.wp||new THREE.Vector3());
  g.userData.wp=wp.clone();parent.add(g);J[key]=joint(g);return g;};
 face.userData.wp=new THREE.Vector3();
 const hips=mk(face,'hips',hipsPos),waist=mk(hips,'waist',waistPos),neck=mk(waist,'neck',neckPos);
 const attach=(parent,key)=>{const l=geoOf(key);if(!l)return;
  const merged=BGU.mergeGeometries(l.map(p=>p.geo),true);
  const mesh=new THREE.Mesh(merged,l.map(p=>solid(p.mat)));mesh.castShadow=Q.shadow>0;mesh.frustumCulled=false;
  mesh.position.copy(parent.userData.wp).negate();parent.add(mesh);};
 attach(hips,'lowerTorso');attach(waist,'upperTorso');attach(neck,'head');
 const limb=(side,up,lo,ext,pref)=>{const ub=boxes[up];if(!ub)return null;
  const p1=mk(pref==='sh'?waist:hips,pref+side,new THREE.Vector3(ub.getCenter(tmpV).x,ub.max.y-.01,ub.getCenter(tmpV).z));attach(p1,up);
  const lb=boxes[lo];if(!lb)return p1;
  const p2=mk(p1,(pref==='sh'?'el':'knee')+side,new THREE.Vector3(lb.getCenter(tmpV).x,lb.max.y-.01,lb.getCenter(tmpV).z));attach(p2,lo);
  const eb=boxes[ext];if(!eb)return p2;
  const p3=mk(p2,(pref==='sh'?'wr':'ank')+side,new THREE.Vector3(eb.getCenter(tmpV).x,eb.max.y-.01,eb.getCenter(tmpV).z));attach(p3,ext);return p3;};
 limb('L','leftUpperArm','leftLowerArm','leftHand','sh');limb('R','rightUpperArm','rightLowerArm','rightHand','sh');
 limb('L','leftUpperLeg','leftLowerLeg','leftFoot','hip');limb('R','rightUpperLeg','rightLowerLeg','rightFoot','hip');
 const hand=new THREE.Object3D(),wrist=J.wrR||J.elR||J.shR;
 if(wrist){const b=boxes.rightHand||boxes.rightLowerArm||boxes.rightUpperArm;
  hand.position.set(0,b?-(b.max.y-b.min.y)-.02:-.3,FACE_FLIP?-.08:.08);wrist.n.add(hand);}
 else{hand.position.set(W*.38,H*.45,FACE_FLIP?-.1:.1);face.add(hand);}
 blob(wrap);toast(`ðŸ¦´ ${url}: R15 ${filled}/15 Â· piernas separadas âœ“`);
 return {obj:wrap,faceNode:face,J,hand,palette:fallback,glb:true,flip:FACE_FLIP,fx:FACE_FLIP?-1:1,proxy:null,P:null,
  lod:0,wrapScale:1,cur:{},yaw:0,step:0,shootT:0,recoil:0,punchT:0,punchSide:0,rig:'R15 rÃ­gido',parts:filled,
  owned:[true,false,false,false,false]};}
function attachWeapon(av,i){if(!av||!av.hand)return;
 while(av.hand.children.length)av.hand.remove(av.hand.children[0]);
 if(i===0){av.weapon=null;av.muzzle=null;return;}
 const w=buildWeapon(i);w.rotation.y=av.flip?Math.PI:0;av.hand.add(w);av.weapon=w;av.muzzle=w.userData.muzzle;}
function toggleFace(){FACE_FLIP=!FACE_FLIP;try{localStorage.setItem('gty_face',FACE_FLIP?'1':'0');}catch(e){}
 for(const av of avatars){if(!av.glb||!av.faceNode)continue;
  av.flip=FACE_FLIP;av.fx=FACE_FLIP?-1:1;av.faceNode.rotation.y=FACE_FLIP?Math.PI:0;
  if(av.hand)av.hand.position.z=FACE_FLIP?-Math.abs(av.hand.position.z||.08):Math.abs(av.hand.position.z||.08);
  if(av.weapon)av.weapon.rotation.y=FACE_FLIP?Math.PI:0;av.cur={};}
 $('btnFace').textContent=FACE_FLIP?'ðŸ§­ 180Â°':'ðŸ§­ 0Â°';toast(FACE_FLIP?'ðŸ”„ OrientaciÃ³n 180Â°':'ðŸ”„ OrientaciÃ³n 0Â°');}
function ensureProxy(av){if(av.proxy)return;const p=av.palette||{};
 const hipY=.8,tH=.62,tW=.42,hS=.34,g=new THREE.Group();
 const core=BGU.mergeGeometries([paint(box(tW,tH,.24,0,hipY+tH/2,0),p.shirt??0x3f7fd1),
  paint(box(hS,hS*.95,hS,0,hipY+tH+hS/2+.02,0),p.skin??0xd9a37c),
  paint(box(hS+.04,.08,hS+.04,0,hipY+tH+hS+.02,0),p.hair??0x241a12)],false);
 const armG=BGU.mergeGeometries([paint(box(.15,.32,.15,0,-.16,0),p.shirt??0x3f7fd1),paint(box(.14,.32,.14,0,-.48,0),p.skin??0xd9a37c)],false);
 const legG=BGU.mergeGeometries([paint(box(.17,.72,.17,0,-.36,0),p.pants??0x2c2f3a),paint(box(.18,.1,.24,0,-.76,.03),p.shoe??0x222222)],false);
 g.add(new THREE.Mesh(core,PMAT));
 const mk=(geo,x,y)=>{const pv=new THREE.Group();pv.position.set(x,y,0);pv.add(new THREE.Mesh(geo,PMAT));g.add(pv);return pv;};
 const armL=mk(armG,-(tW/2+.09),hipY+tH-.04),armR=mk(armG,tW/2+.09,hipY+tH-.04);
 const legL=mk(legG,-.115,hipY),legR=mk(legG,.115,hipY);
 const gun=new THREE.Mesh(new THREE.BoxGeometry(.06,.08,.3),PGUN);gun.position.set(0,-.62,.14);armR.add(gun);
 g.scale.setScalar(1/(av.wrapScale||1));g.visible=false;av.obj.add(g);av.proxy=g;av.P={armL,armR,legL,legR,gun};}
function animProxy(av,st){const P=av.P,s=Math.sin(av.step)*clamp(st.move||0,0,1),A=.85;
 if(st.car){P.legL.rotation.x=P.legR.rotation.x=-1.3;P.armL.rotation.x=P.armR.rotation.x=-.85;}
 else{P.legL.rotation.x=-s*A;P.legR.rotation.x=s*A;
  if(av.punchT>0){const th=Math.sin((1-av.punchT/.35)*Math.PI);P.armR.rotation.x=-1.5*th;P.armL.rotation.x=-.3;}
  else if(st.armed){P.armR.rotation.x=-1.18;P.armL.rotation.x=st.aim?-1.05:s*A*.7;}
  else{P.armL.rotation.x=s*A*.85;P.armR.rotation.x=-s*A*.85;}}
 P.gun.visible=!!st.armed&&!(av.punchT>0);}
function setJ(av,k,rx,ry,rz){const j=av.J[k];if(!j)return;
 tmpE.set(rx*av.fx,(ry||0),(rz||0)*av.fx);tmpQ.setFromEuler(tmpE);j.n.quaternion.copy(j.q).multiply(tmpQ);}
const LOD_IN=tierName==='low'?14:(tierName==='ultra'?36:24),LOD_OUT=tierName==='low'?11:(tierName==='ultra'?31:20);
function poseAvatar(av,dt,t,st){
 const dist=camera.position.distanceTo(av.obj.position);
 if(dist>CULL&&!st.force){av.obj.visible=false;av.lod=2;return;}
 av.obj.visible=true;
 const move=clamp(st.move||0,0,1);
 av.step=(av.step||0)+dt*(4.2+move*6.8);
 av.recoil=Math.max(0,(av.recoil||0)-dt*6);av.punchT=Math.max(0,(av.punchT||0)-dt);
 if(st.dead){av.obj.rotation.x=THREE.MathUtils.lerp(av.obj.rotation.x,-Math.PI/2,Math.min(1,dt*6));
  if(av.faceNode)av.faceNode.visible=true;if(av.proxy)av.proxy.visible=false;av.lod=0;return;}
 av.obj.rotation.x=0;
 const med=av.lod===1?dist>LOD_OUT:dist>LOD_IN;
 if(med&&av.J.hips&&!st.force){ensureProxy(av);av.faceNode.visible=false;av.proxy.visible=true;av.lod=1;animProxy(av,st);return;}
 av.lod=0;if(av.faceNode)av.faceNode.visible=true;if(av.proxy)av.proxy.visible=false;
 const C=av.cur||(av.cur={}),D=(k,tg,r=13)=>{C[k]=(C[k]||0)+(tg-(C[k]||0))*Math.min(1,dt*r);};
 const s=Math.sin(av.step)*move,A=.9,armed=!!st.armed&&av.punchT<=0;
 if(st.car){D('hipL',-1.3);D('hipR',-1.3);D('kneeL',1.1);D('kneeR',1.1);D('ankL',-.2);D('ankR',-.2);
  D('shL',-.85);D('shR',-.85);D('elL',-.5);D('elR',-.5);D('waistY',0);D('hipsY',0);D('neckY',0);D('lean',0);}
 else{
  D('hipL',-s*A);D('hipR',s*A);
  D('kneeL',Math.max(0,s)*1);D('kneeR',Math.max(0,-s)*1);
  D('ankL',-Math.max(0,s)*.38);D('ankR',-Math.max(0,-s)*.38);
  if(st.dance){
   D('shL',2.2+Math.sin(t*8)*.5,14);D('shR',2.2+Math.sin(t*8+2)*.5,14);
   D('elL',-.9+Math.sin(t*8)*.4,14);D('elR',-.9+Math.sin(t*8+2)*.4,14);
   D('hipL',Math.sin(t*8)*.3,12);D('hipR',-Math.sin(t*8)*.3,12);
   D('kneeL',Math.abs(Math.sin(t*8))*.5,12);D('kneeR',Math.abs(Math.sin(t*8+2))*.5,12);
   D('hipsY',Math.sin(t*8)*.1,12);D('waistY',Math.sin(t*4)*.22,12);D('neckY',Math.sin(t*2)*.2,8);D('lean',0);
  }else if(av.punchT>0){
   const th=Math.sin((1-av.punchT/.35)*Math.PI),right=av.punchSide%2===0;
   D(right?'shR':'shL',-1.55*th,26);D(right?'elR':'elL',-.15*(1-th)-.1,26);
   D(right?'shL':'shR',-.35,16);D(right?'elL':'elR',-.9,16);D('waistY',(right?-1:1)*.28*th,20);
  }else if(armed){
   D('shR',-1.15+Math.sin(av.step*2)*.04*move-av.recoil*.35,16);D('elR',-.3-av.recoil*.3,16);D('wrR',-.1,16);
   D('shL',st.aim?-1:s*A*.8,12);D('elL',st.aim?-.55:-.25-Math.max(0,-s)*.45,12);D('wrL',-.1,12);D('waistY',-s*.09-.1);
  }else{
   D('shL',s*A*.85);D('shR',-s*A*.85);D('elL',-.25-Math.max(0,-s)*.5);D('elR',-.25-Math.max(0,s)*.5);
   D('wrL',-.08);D('wrR',-.08);D('waistY',-s*.09);}
  if(!st.dance){D('hipsY',s*.06);D('neckY',s*.04+(move<.05?Math.sin(t*.6)*.14:0)+(armed?.08:0));D('lean',move*.08);}}
 setJ(av,'hipL',C.hipL||0);setJ(av,'hipR',C.hipR||0);setJ(av,'kneeL',C.kneeL||0);setJ(av,'kneeR',C.kneeR||0);
 setJ(av,'ankL',C.ankL||0);setJ(av,'ankR',C.ankR||0);
 setJ(av,'shL',C.shL||0,0,st.dance?0:.06);setJ(av,'shR',C.shR||0,0,st.dance?0:(armed?-.1:-.06));
 setJ(av,'elL',C.elL||0);setJ(av,'elR',C.elR||0);setJ(av,'wrL',C.wrL||0);setJ(av,'wrR',C.wrR||0);
 setJ(av,'waist',C.lean||0,C.waistY||0);setJ(av,'neck',0,C.neckY||0);setJ(av,'hips',0,C.hipsY||0);
 const hj=av.J.hips;if(hj)hj.n.position.y=hj.p.y+(st.noBob?0:Math.abs(Math.cos(av.step))*.035*move);}

/* ============ ESTADO ============ */
const state={inv:0,copT:0,runToggle:false,running:false,running:false,t:0,ts:1,money:500,stars:0,mates:0,mateOn:false,mateT:0,hp:100,hpMax:100,armor:0,
 weapon:0,fireCd:0,inCar:null,controlled:0,wantedDecay:0,cutscene:false,py:0,vy:0,onGround:true,stepT:0,
 moveAmt:0,fov:0,shake:0,startChar:0,aim:false,mode:'story',slot:0,playtime:0};
const GOODS=[{n:'ðŸ§‰ Mate (+1 mate)',price:50},{n:'ðŸ¦º Chaleco (+50 armadura)',price:300},{n:'â¤ï¸ CuraciÃ³n (vida llena)',price:150}];
function hurtPlayer(d){if(state.inv>0||d<=0)return;
 const ab=Math.min(state.armor,d*.6);state.armor-=ab;state.hp-=d-ab;}
let avatars=[],npcs=[],police=[],mates=[],GAEL=null,YAEL=null,VITAX=null,MILE=null;
const PJ=['GAEL','YAEL','VITAX'];
let shopOpen=null,crateObj=null;
const world={time:8.4,dayLen:300,day:1,night:false,raining:false,wet:0,forceRain:false,nukeT:0};
function slowmo(x,ms){state.ts=x;clearTimeout(slowmo._t);slowmo._t=setTimeout(()=>state.ts=1,ms);}
const owned=()=>avatars[state.controlled]?.owned||[true,false,false,false,false];

/* ============ HISTORIA ============ */
const STORY=[
 {id:'m0',name:'Planta Nuclear',where:'Planta Nuclear Yeye Â· Zona Industrial',
  desc:'ConectÃ¡ los 10 cables de la barra de control, aguantÃ¡ el motÃ­n y escapÃ¡ antes del hongo atÃ³mico.',reward:9000,pos:[160,66]},
 {id:'my',name:'El Video Calzoski',where:'Casa de Yael Â· Barrio Residencial',
  desc:'EntrÃ¡ a la casa, editÃ¡ el video en la PC y grabÃ¡ el set. DespuÃ©s, encontrÃ¡ el arma oculta y enfrentÃ¡ a la cana.',reward:8500,pos:[YH.x,YH.z+4.5]},
 {id:'m1',name:'MandÃ¡ a la puta de tu amor',where:'Casa de Vitax Â· Villa Yeye',
  desc:'EscoltÃ¡ a Mile hasta la tienda y sobrevivÃ­ a la emboscada.',reward:5000,pos:[-100,96]},
 {id:'m2',name:'El Bosque de los Yeyes',where:'Entrada del bosque Â· Noroeste',
  desc:'EncontrÃ¡ el alijo escondido y bancate a los que vienen por Ã©l.',reward:7500,pos:[-190,-136]},
 {id:'m3',name:'Fierros del Puerto',where:'Centro Â· concesionaria',
  desc:'Choreate una SUV del centro y llevala al galpÃ³n industrial.',reward:9000,pos:[70,-70]},
 {id:'m4',name:'La ZapaterÃ­a Maldita',where:'ZapaterÃ­a Â· Centro',
  desc:'VisitÃ¡ los tres comercios truchos y limpialos de polis.',reward:6500,pos:[-58,-14]},
 {id:'m5',name:'Rey de la Ciudad',where:'Plaza central',
  desc:'AguantÃ¡ 60 segundos con 5 estrellas encima.',reward:15000,pos:[0,10]}];
const SAVE_KEY=i=>'gty_save_'+i;
function readSave(i){try{const s=localStorage.getItem(SAVE_KEY(i));return s?JSON.parse(s):null;}catch(e){return null;}}
function writeSave(i,d){try{localStorage.setItem(SAVE_KEY(i),JSON.stringify(d));}catch(e){}}
function delSave(i){try{localStorage.removeItem(SAVE_KEY(i));}catch(e){}}
function collectSave(){const av=avatars[state.controlled];
 const p=av?av.obj.position:{x:4,z:52};
 return {v:6,ts:Date.now(),name:ME.name,char:state.controlled,money:state.money,mates:state.mates,hp:state.hp,
  armor:state.armor,done:progress.done.slice(),playtime:Math.round(state.playtime),time:world.time,
  pos:inPlant(p.x,p.z)?[160,0,66]:[p.x,0,p.z],
  owned:avatars.map(a=>a.owned.slice()),shops:SHOPS.map(s=>s.done)};}
function autoSave(reason){if(state.mode!=='story')return;
 writeSave(state.slot,collectSave());toast('ðŸ’¾ Autoguardado â€” '+(reason||'progreso'));sfxBlip(1300);renderSlots();renderQuick();updateSaveChip();}
function applySave(d){if(!d)return;
 state.money=d.money??500;state.mates=d.mates??0;state.hp=d.hp??100;state.armor=d.armor??0;
 state.playtime=d.playtime??0;world.time=d.time??8.4;progress.done=Array.isArray(d.done)?d.done.slice():[];
 state.controlled=clamp(d.char??0,0,2);
 if(Array.isArray(d.owned))avatars.forEach((a,i)=>{if(Array.isArray(d.owned[i]))a.owned=d.owned[i].slice();});
 if(Array.isArray(d.shops))SHOPS.forEach((s,i)=>{if(d.shops[i]){s.done=true;s.t=1;s.rv.visible=true;s.rv.scale.setScalar(1.3);}});
 const av=avatars[state.controlled];avatars.forEach((a,i)=>a.obj.visible=i===state.controlled);
 if(Array.isArray(d.pos))av.obj.position.set(d.pos[0],0,d.pos[2]);
 state.weapon=Math.max(0,av.owned.findIndex(Boolean));attachWeapon(av,state.weapon);
 $('wname').textContent=WEAPONS[state.weapon].n;$('pjHud').textContent='ðŸŽ­ '+PJ[state.controlled];
 $('rigChip').textContent=`${av.rig} ${av.parts}/15`;}
const progress={done:[],active:null,phase:0,wi:0,wp:[],cops:[],timer:0,told:false,crate:false};
function nextMission(){return STORY.find(m=>!progress.done.includes(m.id))||null;}
function updateSaveChip(){$('saveChip').textContent=state.mode==='story'?`ðŸ’¾ P${state.slot+1} ${progress.done.length}/${STORY.length}`:'ðŸ’¾ LIBRE';}
function renderSlots(){const host=$('slotList');if(!host)return;
 host.innerHTML=[0,1,2].map(i=>{const d=readSave(i);
  if(!d)return `<div class="slot empty"><div class="slotTop"><b>RANURA ${i+1} â€” vacÃ­a</b><span class="ts">sin datos</span></div>
   <div class="slotMeta"><span>ArrancÃ¡ la historia con Gael en la Planta Nuclear.</span></div>
   <div class="slotBtns"><button class="nbtn pri" data-new="${i}">â–¶ Nueva partida</button></div></div>`;
  const done=d.done||[],pct=Math.round(done.length/STORY.length*100);
  const date=new Date(d.ts).toLocaleString('es-AR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const nx=STORY.find(m=>!done.includes(m.id));
  return `<div class="slot"><div class="slotTop"><b>RANURA ${i+1} â€” ${esc(d.name||'Yeye')}</b><span class="ts">${date}</span></div>
   <div class="slotMeta"><span>Personaje <b>${PJ[d.char||0]}</b></span><span>Plata <b>$${d.money}</b></span>
    <span>Mates <b>${d.mates}/10</b></span><span>Jugado <b>${Math.floor((d.playtime||0)/60)} min</b></span><span>Progreso <b>${pct}%</b></span></div>
   <div class="pbar"><i style="width:${pct}%"></i></div>
   <div class="mlist">${STORY.map(m=>{const dn=done.includes(m.id),cur=nx&&m.id===nx.id;
    return `<div class="mitem ${dn?'done':cur?'cur':''}"><span class="bx">${dn?'âœ“':cur?'â–¶':''}</span>${esc(m.name)}</div>`;}).join('')}</div>
   <div class="slotBtns"><button class="nbtn pri" data-load="${i}">â–¶ Continuar</button>
    <button class="nbtn" data-over="${i}">â†º Reiniciar</button><button class="nbtn dang" data-del="${i}">ðŸ—‘ Borrar</button></div></div>`;}).join('');
 host.querySelectorAll('[data-load]').forEach(b=>b.onclick=()=>startGame(+b.dataset.load,false));
 host.querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>startGame(+b.dataset.new,true));
 host.querySelectorAll('[data-over]').forEach(b=>b.onclick=()=>{if(confirm('Â¿Reiniciar esta partida?'))startGame(+b.dataset.over,true);});
 host.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{if(confirm('Â¿Borrar la ranura?')){delSave(+b.dataset.del);renderSlots();renderQuick();toast('ðŸ—‘ Partida borrada');}});
 $('footSlot').textContent=state.mode==='story'?('P'+(state.slot+1)):'libre';}
function renderQuick(){
 const host=$('quickRow');host.innerHTML='';
 let best=-1,bestTs=0;
 for(let i=0;i<3;i++){const d=readSave(i);if(d&&d.ts>bestTs){bestTs=d.ts;best=i;}}
 if(best>=0){const d=readSave(best);
  const b=document.createElement('button');b.className='ghostbtn';
  b.textContent=`â© Continuar P${best+1} Â· ${d.done?.length||0}/${STORY.length}`;
  b.onclick=()=>startGame(best,false);host.appendChild(b);}
 const n=document.createElement('button');n.className='ghostbtn';n.textContent='âœ¨ Historia nueva (P1)';
 n.onclick=()=>startGame(0,true);host.appendChild(n);}
function toggleSaves(f){const el=$('saves'),show=f??el.classList.contains('hidden');
 el.classList.toggle('hidden',!show);if(show)renderSlots();}

/* ============ AUDIO ============ */
const Radio={ctx:null,master:null,station:-1,step:0,next:0,timer:null,mp3:null,paused:false,noise:null,muted:false,rainGain:null,
 init(){if(this.ctx)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  this.ctx=new AC();
  this.master=this.ctx.createGain();this.master.gain.value=.7;this.master.connect(this.ctx.destination);
  const nb=this.ctx.createBuffer(1,this.ctx.sampleRate,this.ctx.sampleRate),d=nb.getChannelData(0);
  for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.noise=nb;
  this.rainGain=this.ctx.createGain();this.rainGain.gain.value=0;
  const rf=this.ctx.createBiquadFilter();rf.type='bandpass';rf.frequency.value=1800;rf.Q.value=.5;
  const rs=this.ctx.createBufferSource();rs.buffer=nb;rs.loop=true;rs.connect(rf);rf.connect(this.rainGain);
  this.rainGain.connect(this.master);rs.start();},
 ST:[{name:'Yeye Urbana',bpm:140,kick:[1,0,0,0,0,0,1,0,0,0,1,0,0,0,0,0],hat:[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
   bass:[36,0,0,36,0,0,34,0,36,0,0,36,0,39,0,34],lead:[0,0,60,0,63,0,0,62,0,0,60,0,58,0,55,0]},
  {name:'Cumbia Mate',bpm:100,kick:[1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,0],hat:[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0],
   bass:[41,0,0,41,44,0,41,0,36,0,0,36,39,0,36,0],lead:[60,0,64,0,67,0,64,0,60,0,62,0,64,0,60,0]},
  {name:'Synth 5â˜…',bpm:118,kick:[1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],hat:[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,1],
   bass:[33,33,0,33,0,33,33,0,31,31,0,31,0,31,31,0],lead:[57,60,64,69,57,60,64,69,55,59,62,67,55,59,62,67]}],
 play(i){this.init();if(!this.ctx)return;this.stop();this.station=i;this.step=0;this.next=this.ctx.currentTime+.1;this.paused=false;
  this.timer=setInterval(()=>this.tick(),30);$('stName').textContent=this.ST[i].name;
  document.querySelectorAll('.st').forEach(b=>b.classList.toggle('on',+b.dataset.i===i));},
 stop(){if(this.timer){clearInterval(this.timer);this.timer=null;}},
 tick(){if(this.paused||this.station<0)return;const st=this.ST[this.station],spb=60/st.bpm/4;
  while(this.next<this.ctx.currentTime+.16){const s=this.step%16,t=this.next;
   if(st.kick[s])this.kick(t);if(st.hat[s])this.hat(t);if(st.bass[s])this.bass(t,st.bass[s]);
   if(st.lead[s])this.lead(t,st.lead[s]);if(this.station===1&&s%2===0)this.guiro(t);
   this.next+=spb;this.step++;}},
 kick(t){const o=this.ctx.createOscillator(),g=this.ctx.createGain();
  o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(42,t+.14);
  g.gain.setValueAtTime(.9,t);g.gain.exponentialRampToValueAtTime(.001,t+.24);
  o.connect(g);g.connect(this.master);o.start(t);o.stop(t+.26);},
 hat(t){const s=this.ctx.createBufferSource(),f=this.ctx.createBiquadFilter(),g=this.ctx.createGain();
  s.buffer=this.noise;f.type='highpass';f.frequency.value=6500;
  g.gain.setValueAtTime(.14,t);g.gain.exponentialRampToValueAtTime(.001,t+.05);
  s.connect(f);f.connect(g);g.connect(this.master);s.start(t);s.stop(t+.06);},
 bass(t,m){const o=this.ctx.createOscillator(),f=this.ctx.createBiquadFilter(),g=this.ctx.createGain();
  o.type='sawtooth';o.frequency.value=440*Math.pow(2,(m-69)/12);f.type='lowpass';f.frequency.value=420;
  g.gain.setValueAtTime(.3,t);g.gain.exponentialRampToValueAtTime(.001,t+.22);
  o.connect(f);f.connect(g);g.connect(this.master);o.start(t);o.stop(t+.24);},
 lead(t,m){const o=this.ctx.createOscillator(),g=this.ctx.createGain();
  o.type='square';o.frequency.value=440*Math.pow(2,(m-69)/12);
  g.gain.setValueAtTime(.1,t);g.gain.exponentialRampToValueAtTime(.001,t+.16);
  o.connect(g);g.connect(this.master);o.start(t);o.stop(t+.18);},
 guiro(t){const s=this.ctx.createBufferSource(),f=this.ctx.createBiquadFilter(),g=this.ctx.createGain();
  s.buffer=this.noise;f.type='bandpass';f.frequency.value=2400;f.Q.value=5;
  g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.1);
  s.connect(f);f.connect(g);g.connect(this.master);s.start(t);s.stop(t+.11);}};
function sfxShot(){if(!Radio.ctx)return;const t=Radio.ctx.currentTime;
 const s=Radio.ctx.createBufferSource(),f=Radio.ctx.createBiquadFilter(),g=Radio.ctx.createGain();
 s.buffer=Radio.noise;f.type='lowpass';f.frequency.setValueAtTime(2800,t);f.frequency.exponentialRampToValueAtTime(420,t+.13);
 g.gain.setValueAtTime(.5,t);g.gain.exponentialRampToValueAtTime(.001,t+.15);
 s.connect(f);f.connect(g);g.connect(Radio.master);s.start(t);s.stop(t+.16);}
function sfxPunch(){if(!Radio.ctx)return;const t=Radio.ctx.currentTime;
 const s=Radio.ctx.createBufferSource(),f=Radio.ctx.createBiquadFilter(),g=Radio.ctx.createGain();
 s.buffer=Radio.noise;f.type='lowpass';f.frequency.setValueAtTime(700,t);f.frequency.exponentialRampToValueAtTime(160,t+.1);
 g.gain.setValueAtTime(.4,t);g.gain.exponentialRampToValueAtTime(.001,t+.13);
 s.connect(f);f.connect(g);g.connect(Radio.master);s.start(t);s.stop(t+.14);}
function sfxBoom(sc=1){if(!Radio.ctx)return;const ctx=Radio.ctx,t=ctx.currentTime,Mst=Radio.master;
 const o=ctx.createOscillator(),og=ctx.createGain();o.type='sine';
 o.frequency.setValueAtTime(120*sc,t);o.frequency.exponentialRampToValueAtTime(26,t+.55);
 og.gain.setValueAtTime(clamp(.95*sc,0,1),t);og.gain.exponentialRampToValueAtTime(.001,t+.85);
 o.connect(og);og.connect(Mst);o.start(t);o.stop(t+.9);
 const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
 s.buffer=Radio.noise;f.type='lowpass';f.frequency.setValueAtTime(2600,t);f.frequency.exponentialRampToValueAtTime(90,t+.7);
 g.gain.setValueAtTime(clamp(.85*sc,0,1),t);g.gain.exponentialRampToValueAtTime(.001,t+.95);
 s.connect(f);f.connect(g);g.connect(Mst);s.start(t);s.stop(t+1);
 const s2=ctx.createBufferSource(),f2=ctx.createBiquadFilter(),g2=ctx.createGain();
 s2.buffer=Radio.noise;f2.type='bandpass';f2.frequency.value=420;f2.Q.value=.7;
 g2.gain.setValueAtTime(0,t+.06);g2.gain.linearRampToValueAtTime(clamp(.3*sc,0,.5),t+.2);
 g2.gain.exponentialRampToValueAtTime(.001,t+1.6);
 s2.connect(f2);f2.connect(g2);g2.connect(Mst);s2.start(t+.05);s2.stop(t+1.7);}
function sfxBlip(f0=880){if(!Radio.ctx)return;const t=Radio.ctx.currentTime;
 const o=Radio.ctx.createOscillator(),g=Radio.ctx.createGain();o.type='triangle';
 o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f0*1.6,t+.08);
 g.gain.setValueAtTime(.16,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);
 o.connect(g);g.connect(Radio.master);o.start(t);o.stop(t+.13);}
function sfxAlarm(){if(!Radio.ctx)return;const t=Radio.ctx.currentTime;
 const o=Radio.ctx.createOscillator(),g=Radio.ctx.createGain();o.type='sawtooth';
 o.frequency.setValueAtTime(440,t);o.frequency.linearRampToValueAtTime(880,t+.35);o.frequency.linearRampToValueAtTime(440,t+.7);
 g.gain.setValueAtTime(.1,t);g.gain.setValueAtTime(.1,t+.6);g.gain.exponentialRampToValueAtTime(.001,t+.75);
 o.connect(g);g.connect(Radio.master);o.start(t);o.stop(t+.78);}
function loadMP3(file){Radio.init();if(!Radio.ctx)return;Radio.stop();Radio.station=-1;if(Radio.mp3)Radio.mp3.pause();
 const a=new Audio(URL.createObjectURL(file));a.loop=true;
 const src=Radio.ctx.createMediaElementSource(a);src.connect(Radio.master);a.play().catch(()=>{});
 Radio.mp3=a;$('stName').textContent='MP3: '+file.name;
 document.querySelectorAll('.st').forEach(b=>b.classList.remove('on'));}
let epicURL=null,epicAudio=null,epicSrc=null,epicSynth=null;
async function findEpic(){for(const n of['epic song.mp3','epic-song.mp3','epicsong.mp3','EPIC SONG.mp3']){
 try{const r=await fetch(n,{method:'HEAD'});if(r.ok){epicURL=n;return;}}catch(e){}}}
function playEpic(){
 Radio.init();if(!Radio.ctx)return;
 if(Radio.mp3)Radio.mp3.pause();
 Radio.stop();Radio.station=-1;
 if(epicURL){
  if(!epicAudio){epicAudio=new Audio(epicURL);epicAudio.loop=true;
   try{epicSrc=Radio.ctx.createMediaElementSource(epicAudio);epicSrc.connect(Radio.master);}catch(e){}}
  try{epicAudio.currentTime=0;}catch(e){}
  epicAudio.play().catch(()=>{});$('stName').textContent='ðŸŽµ epic song.mp3';return;}
 if(epicSynth)return;
 const ctx=Radio.ctx,gain=ctx.createGain();gain.gain.value=.5;gain.connect(Radio.master);
 const CH=[[45,52,57,60],[41,48,53,57],[36,43,48,52],[43,50,55,59]];
 let step=0,next=ctx.currentTime+.05;const spb=60/96/2;
 const note=(t,m,dur,type,vol,filt)=>{const o=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();
  o.type=type;o.frequency.value=440*Math.pow(2,(m-69)/12);f.type='lowpass';f.frequency.value=filt||2200;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.04);g.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.connect(f);f.connect(g);g.connect(gain);o.start(t);o.stop(t+dur+.05);};
 const timp=t=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';
  o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(48,t+.3);
  g.gain.setValueAtTime(.7,t);g.gain.exponentialRampToValueAtTime(.001,t+.5);
  o.connect(g);g.connect(gain);o.start(t);o.stop(t+.55);};
 const cym=t=>{const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  s.buffer=Radio.noise;f.type='highpass';f.frequency.value=5000;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.2,t+.5);g.gain.exponentialRampToValueAtTime(.001,t+1.4);
  s.connect(f);f.connect(g);g.connect(gain);s.start(t);s.stop(t+1.5);};
 const timer=setInterval(()=>{while(next<ctx.currentTime+.4){
   const bar=Math.floor(step/8)%4,ch=CH[bar],b=step%8;
   for(const m of ch)note(next,m,spb*7.5,'sawtooth',.05,900);
   if(b===0||b===4)timp(next);
   if(b===0)cym(next);
   if(b%2===0)note(next,ch[2]+12,spb*1.6,'square',.07,3000);
   if(b===2||b===6)note(next,ch[3]+12,spb*1.2,'triangle',.085,4000);
   next+=spb;step++;}},60);
 epicSynth={gain,timer};$('stName').textContent='ðŸŽµ Epic Suite (sintetizada)';}
function stopEpic(){
 if(epicAudio){try{epicAudio.pause();}catch(e){}}
 if(epicSynth){clearInterval(epicSynth.timer);try{epicSynth.gain.disconnect();}catch(e){}epicSynth=null;}
 if(state.running&&Radio.station<0&&!Radio.mp3)Radio.play(0);}
$('epicFile').onchange=e=>{const f=e.target.files[0];if(!f)return;
 epicURL=URL.createObjectURL(f);epicAudio=null;epicSrc=null;toast('ðŸŽµ epic song cargada âœ“');};

/* ============ MULTIJUGADOR ============ */
const PAL=[{skin:0xd9a37c,shirt:0x2e6fd8,pants:0x262a33,hair:0x2a1c10,shoe:0x222222,hex:'#2e6fd8'},
 {skin:0xe0a97e,shirt:0xd8377e,pants:0x30343f,hair:0x4a2c14,shoe:0x331122,hex:'#d8377e'},
 {skin:0xf2e8de,shirt:0x2456c8,pants:0x1a2b52,hair:0xf5f5f5,shoe:0x111111,tie:0x1440a0,hex:'#2456c8'},
 {skin:0xc98d63,shirt:0x43b06b,pants:0x333a45,hair:0x111111,shoe:0x222222,hex:'#43b06b'},
 {skin:0xb97f56,shirt:0xffd400,pants:0x23262e,hair:0x2e2e2e,shoe:0x222222,hex:'#ffd400'},
 {skin:0xe8b98f,shirt:0xff3d7f,pants:0x2c2f3a,hair:0xf5d76e,shoe:0x331122,hex:'#ff3d7f'},
 {skin:0xd9a37c,shirt:0x59d8ff,pants:0x1a2b52,hair:0x111111,shoe:0x222222,hex:'#59d8ff'},
 {skin:0xc98d63,shirt:0xc04dff,pants:0x23262e,hair:0x241a12,shoe:0x222222,hex:'#c04dff'}];
const genId=p=>p+'-'+Math.random().toString(36).slice(2,7).toUpperCase();
const ME={id:(()=>{try{let u=sessionStorage.getItem('gty_sid');if(!u){u=genId('U');sessionStorage.setItem('gty_sid',u);}return u;}catch(e){return genId('U');}})(),
 name:localStorage.getItem('gty_name')||('Yeye'+(Math.random()*900+100|0)),ci:+(localStorage.getItem('gty_ci')??0)};
try{localStorage.setItem('gty_name',ME.name);localStorage.setItem('gty_ci',ME.ci);}catch(e){}
const NET={mode:'off',code:null,isHost:false,peer:null,conns:[],conn:null,peers:{},
 bc:null,localName:null,ws:null,t:0,pingT:0,ping:0,tab:'on',chat:[],lastErr:''};
const PEER_PREFIX='gtyeye3d-';
const genCode=()=>Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random()*32|0]).join('');
let peerLibPromise=null;
function ensurePeerLib(){
 if(window.Peer)return Promise.resolve(true);
 if(peerLibPromise)return peerLibPromise;
 const urls=['https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js'];
 peerLibPromise=(async()=>{
  for(const u of urls){
   const ok=await new Promise(res=>{
    const s=document.createElement('script');s.src=u;s.async=true;
    const to=setTimeout(()=>res(false),9000);
    s.onload=()=>{clearTimeout(to);res(true);};s.onerror=()=>{clearTimeout(to);res(false);};
    document.head.appendChild(s);});
   if(ok&&window.Peer)return true;}
  return false;})();
 return peerLibPromise;}
function netStatus(msg,cls){const el=$('netStatus');el.innerHTML=msg;el.className=cls||'';}
function peerConfig(){return {debug:0,config:{iceCandidatePoolSize:4,iceServers:[
 {urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'},
 {urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:global.stun.twilio.com:3478'},
 {urls:['turn:openrelay.metered.ca:80','turn:openrelay.metered.ca:443','turn:openrelay.metered.ca:443?transport=tcp'],username:'openrelayproject',credential:'openrelayproject'}]}};}
function closePeer(){
 try{for(const c of NET.conns)c.close();}catch(e){}
 try{NET.conn?.close();}catch(e){}
 try{NET.peer?.destroy();}catch(e){}
 NET.conns=[];NET.conn=null;NET.peer=null;}
function clearPeers(){
 for(const k in NET.peers){const p=NET.peers[k];scene.remove(p.av.obj);scene.remove(p.tag);if(p.hpb)scene.remove(p.hpb);if(p.car)scene.remove(p.car);if(p.bubble)scene.remove(p.bubble);}
 NET.peers={};}
async function hostRoom(code){
 netStatus('â³ Cargando motor onlineâ€¦','warn');
 const ok=await ensurePeerLib();
 if(!ok){netStatus('âŒ No se pudo cargar el motor P2P (PeerJS). RevisÃ¡ conexiÃ³n o bloqueadores. UsÃ¡ <b>Local / Relay</b> mientras tanto.','bad');return;}
 leaveRoom(true);NET.retry=NET.retry||0;
 NET.mode='online';NET.isHost=true;NET.code=(code||genCode()).toUpperCase();
 netStatus('â³ Creando sala <b>'+NET.code+'</b>â€¦','warn');
 try{NET.peer=new Peer(PEER_PREFIX+NET.code,peerConfig());}catch(e){netStatus('âŒ '+e.message,'bad');return;}
 const peer=NET.peer;
 const to=setTimeout(()=>{if(NET.peer===peer&&NET.mode==='online'&&!peer.open)
  netStatus('âŒ El servidor de seÃ±alizaciÃ³n no respondiÃ³. ProbÃ¡ <b>Reintentar</b>.','bad');},14000);
 peer.on('open',()=>{clearTimeout(to);
  $('roomCode').classList.remove('hidden');$('roomCode').textContent=NET.code;
  netStatus('âœ… <b>Sala creada.</b> Pasale el cÃ³digo <b>'+NET.code+'</b> a tus amigos o mandales el invite. Ya pueden entrar desde cualquier navegador.','ok');
  toast('ðŸŒ Sala '+NET.code+' creada');sfxBlip(1100);chatSys('Sala '+NET.code+' creada â€” esperÃ¡ a tus amigos');
  updateSrvChip();renderNet();});
 peer.on('connection',c=>setupConn(c,true));
 peer.on('error',e=>{clearTimeout(to);
  if(e.type==='unavailable-id'){netStatus('âš ï¸ CÃ³digo ocupado, creando otroâ€¦','warn');setTimeout(()=>hostRoom(genCode()),400);return;}
  NET.lastErr=e.type;
  if(['network','server-error','socket-error','socket-closed'].includes(e.type)&&(NET.retry=(NET.retry||0)+1)<=3){
   netStatus('âš ï¸ Sin respuesta del servidor de seÃ±alizaciÃ³n, reintentando ('+NET.retry+'/3)â€¦','warn');
   const c=NET.code;setTimeout(()=>{if(NET.mode==='online'&&NET.isHost&&NET.code===c)hostRoom(c);},1500*NET.retry);return;}
  netStatus('âŒ Error de red ('+e.type+'). ProbÃ¡ <b>Reintentar</b>. Si estÃ¡s en WiFi escolar/corporativo probÃ¡ datos.','bad');});
 peer.on('disconnected',()=>{try{peer.reconnect();}catch(e){}});}
async function joinRoomOnline(code){
 code=(code||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
 if(code.length<4){netStatus('âŒ PonÃ© el cÃ³digo completo que te pasÃ³ tu amigo.','bad');return;}
 netStatus('â³ Cargando motor onlineâ€¦','warn');
 const ok=await ensurePeerLib();
 if(!ok){netStatus('âŒ No se pudo cargar el motor P2P. RevisÃ¡ conexiÃ³n o bloqueadores.','bad');return;}
 leaveRoom(true);
 NET.mode='online';NET.isHost=false;NET.code=code;
 netStatus('â³ Conectando a la sala <b>'+code+'</b>â€¦','warn');
 try{NET.peer=new Peer(undefined,peerConfig());}catch(e){netStatus('âŒ '+e.message,'bad');return;}
 const peer=NET.peer;
 const to=setTimeout(()=>{if(NET.peer===peer&&!NET.conn?.open)
  netStatus('âŒ No se abriÃ³ la conexiÃ³n con <b>'+code+'</b>. VerificÃ¡ que tu amigo tenga la sala creada y abierta. Si la red bloquea WebRTC probÃ¡ datos del celu.','bad');},16000);
 peer.on('open',()=>{
  const tryConnect=(n)=>{const c=peer.connect(PEER_PREFIX+code,{reliable:true,serialization:'json'});
   setupConn(c,false);
   setTimeout(()=>{if(NET.peer===peer&&!c.open&&!NET.conn?.open&&n<2){try{c.close();}catch(e){}tryConnect(n+1);}},7000);};
  tryConnect(0);});
 peer.on('error',e=>{clearTimeout(to);NET.lastErr=e.type;
  if(e.type==='peer-unavailable')netStatus('âŒ No existe ninguna sala con el cÃ³digo <b>'+code+'</b>. Pedile a tu amigo que cree una y te pase el cÃ³digo nuevo.','bad');
  else if(['network','server-error','socket-error','socket-closed'].includes(e.type)&&(NET.retry=(NET.retry||0)+1)<=3){
   netStatus('âš ï¸ Reintentando conectar ('+NET.retry+'/3)â€¦','warn');setTimeout(()=>{if(NET.mode==='online'&&!NET.isHost&&NET.code===code)joinRoomOnline(code);},1500*NET.retry);}
  else netStatus('âŒ Error de red ('+e.type+'). ProbÃ¡ <b>Reintentar</b>.','bad');});
 peer.on('disconnected',()=>{try{peer.reconnect();}catch(e){}});}
function setupConn(c,incoming){
 const onOpen=()=>{
  if(incoming)NET.conns.push(c);else NET.conn=c;
  netStatus(NET.isHost?('âœ… Sala <b>'+NET.code+'</b> activa Â· '+NET.conns.length+' amigo(s) conectados.')
   :('âœ… <b>Conectado</b> a la sala '+NET.code+'. Ya estÃ¡n jugando juntos.'),'ok');
  $('roomCode').classList.remove('hidden');$('roomCode').textContent=NET.code;
  NET.retry=0;netSend({t:'hello'});sendState();sfxBlip(1200);toast('ðŸŒ Â¡ConexiÃ³n establecida!');
  updateSrvChip();renderNet();};
 if(c.open)onOpen();else c.on('open',onOpen);
 c.on('data',d=>{
  if(!d||typeof d!=='object')return;
  netRecv(d);
  if(NET.isHost)for(const o of NET.conns)if(o!==c&&o.open){try{o.send(d);}catch(e){}}});
 c.on('close',()=>{
  NET.conns=NET.conns.filter(x=>x!==c);
  if(NET.conn===c)NET.conn=null;
  if(!NET.isHost)netStatus('âš ï¸ Se cerrÃ³ la conexiÃ³n con la sala. ProbÃ¡ <b>Reintentar</b>.','warn');
  else netStatus('âœ… Sala <b>'+NET.code+'</b> activa Â· '+NET.conns.length+' amigo(s).','ok');
  updateSrvChip();renderNet();});
 c.on('error',e=>{NET.lastErr=String(e);});}
function joinLocal(name){
 leaveRoom(true);
 NET.mode='local';NET.localName=(name||'YEYE-LOCAL').toUpperCase();NET.code=NET.localName;
 try{NET.bc=new BroadcastChannel('gty-room-'+NET.localName);NET.bc.onmessage=e=>netRecv(e.data);}catch(e){}
 netSend({t:'hello'});
 netStatus('ðŸ–¥ï¸ Modo local en <b>'+NET.localName+'</b>: se ven las pestaÃ±as de este mismo navegador.','ok');
 $('roomCode').classList.remove('hidden');$('roomCode').textContent=NET.localName;
 updateSrvChip();}
function connectRelay(){const url=$('relayUrl').value.trim();if(!url)return;
 try{if(NET.ws)NET.ws.close();NET.ws=new WebSocket(url);
  if(NET.mode==='off')NET.mode='relay';
  NET.ws.onopen=()=>{netStatus('ðŸ›°ï¸ Relay conectado. Todos los que usen este relay y la misma sala se ven.','ok');
   if(!NET.code)NET.code='RELAY';
   $('roomCode').classList.remove('hidden');$('roomCode').textContent=NET.code;
   netSend({t:'hello'});updateSrvChip();};
  NET.ws.onmessage=e=>{try{netRecv(JSON.parse(e.data));}catch(err){}};
  NET.ws.onerror=()=>netStatus('âŒ Relay no disponible.','bad');
  NET.ws.onclose=()=>chatSys('Relay cerrado');
 }catch(e){netStatus('âŒ URL invÃ¡lida.','bad');}}
function leaveRoom(silent){
 if(NET.mode!=='off')netSend({t:'bye'});
 closePeer();clearPeers();
 if(NET.bc){try{NET.bc.close();}catch(e){}NET.bc=null;}
 if(NET.ws){try{NET.ws.close();}catch(e){}NET.ws=null;}
 NET.mode='off';NET.code=null;NET.isHost=false;
 $('roomCode').classList.add('hidden');
 if(!silent){netStatus('ðŸ”Œ Desconectado. CreÃ¡ una sala o entrÃ¡ con un cÃ³digo.','');toast('ðŸ”Œ Desconectado');}
 updateSrvChip();renderNet();}
function netSend(o){
 o.from=ME.id;o.name=ME.name;o.ci=ME.ci;o.room=NET.code||undefined;
 if(NET.mode==='online'){
  if(NET.isHost){for(const c of NET.conns)if(c.open){try{c.send(o);}catch(e){}}}
  else if(NET.conn?.open){try{NET.conn.send(o);}catch(e){}}}
 if(NET.bc){try{NET.bc.postMessage(o);}catch(e){}}
 if(NET.ws&&NET.ws.readyState===1){try{NET.ws.send(JSON.stringify(o));}catch(e){}}}
function netRecv(o){
 if(!o||o.from===ME.id)return;
 if(o.room&&NET.code&&o.room!==NET.code)return;
 if(o.t==='ping'){netSend({t:'pong',to:o.from,ts:o.ts});return;}
 if(o.t==='pong'){if(o.to===ME.id)NET.ping=Math.round(performance.now()-o.ts);return;}
 if(o.t==='shot'){tracer(new THREE.Vector3(...o.a),new THREE.Vector3(...o.b));sfxShot();return;}
 if(o.t==='boom'){explode(o.p[0],o.p[1],o.p[2],o.s||1,{noSecond:true});return;}
 if(o.t==='hit'){if(o.to!==ME.id||!NET.pvp||!state.running||state.inv>0)return;
  hurtPlayer(o.d*(state.inCar?.5:1));NET.lastHit={id:o.from,name:o.name,t:performance.now()};
  state.shake=Math.max(state.shake,.28);sfxBlip(150);const f=$('flash');f.style.background='#f22';f.style.opacity='.28';setTimeout(()=>{f.style.opacity='0';f.style.background='#fff';},120);return;}
 if(o.t==='killed'){chatSys('â˜  '+(NET.peers[o.by]?.name||(o.by===ME.id?ME.name:'alguien'))+' eliminÃ³ a '+o.name);
  if(o.by===ME.id){state.money+=500;state.stars=clamp(state.stars+1,0,5);toast('ðŸŽ¯ Eliminaste a '+o.name+' +$500');sfxBlip(1400);}return;}
 if(o.t==='chat'){chatMsg(o.name,o.from,o.text);showBubble(o.from,o.text);return;}
 if(o.t==='bye'){const p=NET.peers[o.from];
  if(p){scene.remove(p.av.obj);scene.remove(p.tag);if(p.hpb)scene.remove(p.hpb);if(p.car)scene.remove(p.car);if(p.bubble)scene.remove(p.bubble);delete NET.peers[o.from];
   chatSys(p.name+' saliÃ³');renderNet();updateSrvChip();}return;}
 let p=NET.peers[o.from];
 if(!p){const av=r15Blocky(PAL[o.ci%PAL.length]);scene.add(av.obj);attachWeapon(av,1);
  const tag=new THREE.Sprite(new THREE.SpriteMaterial({map:tagTex(o.name,o.from,PAL[o.ci%PAL.length].hex),transparent:true}));
  tag.scale.set(2.1,.63,1);scene.add(tag);
  const hpb=new THREE.Sprite(new THREE.SpriteMaterial({color:0x57ff9a,transparent:true,depthTest:false}));hpb.scale.set(1.5,.1,1);hpb.renderOrder=9;scene.add(hpb);
  p=NET.peers[o.from]={av,tag,hpb,car:null,ramCd:0,name:o.name,ci:o.ci,last:performance.now(),data:null,bubble:null,bt:0};
  av.obj.userData.peerRef=o.from;chatSys(o.name+' entrÃ³ a la sala');sfxBlip(760);
  toast('ðŸŒ '+o.name+' se conectÃ³');renderNet();updateSrvChip();}
 p.name=o.name;p.last=performance.now();
 if(o.t==='hello'){sendState();}
 if(o.t==='state')p.data=o;}
function showBubble(id,text){const p=NET.peers[id];if(!p)return;
 if(p.bubble)scene.remove(p.bubble);
 const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');
 g.fillStyle='rgba(10,16,36,.92)';g.strokeStyle='#59d8ff';g.lineWidth=4;
 g.beginPath();g.roundRect(6,6,500,116,18);g.fill();g.stroke();
 g.fillStyle='#fff';g.font='bold 30px Arial';g.textAlign='center';g.textBaseline='middle';
 g.fillText(text.length>34?text.slice(0,33)+'â€¦':text,256,64);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 p.bubble=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));
 p.bubble.scale.set(2.6,.65,1);scene.add(p.bubble);p.bt=4.5;}
function chatSys(t){NET.chat.push({sys:true,text:t});if(NET.chat.length>60)NET.chat.shift();renderChat();}
function chatMsg(name,id,text){NET.chat.push({name,id,text});if(NET.chat.length>60)NET.chat.shift();renderChat();
 const d=document.createElement('div');d.className='cmsg';d.innerHTML=`<b>${esc(name)}</b>: ${esc(text)}`;
 $('chatHud').appendChild(d);setTimeout(()=>d.remove(),7000);
 while($('chatHud').children.length>4)$('chatHud').firstChild.remove();}
function sendChat(){const v=$('chatInput').value.trim();if(!v)return;
 if(NET.mode==='off'){toast('ðŸŒ Conectate a una sala para chatear');return;}
 netSend({t:'chat',text:v});chatMsg(ME.name,ME.id,v);$('chatInput').value='';}
NET.pvp=(()=>{try{return localStorage.getItem('gty_pvp')!=='0';}catch(e){return true;}})();
function sendState(){const av=avatars[state.controlled];if(!av||NET.mode==='off')return;
 const c=state.inCar;
 netSend({t:'state',p:c?[c.mesh.position.x,0,c.mesh.position.z]:[av.obj.position.x,av.obj.position.y,av.obj.position.z],
  y:c?c.heading:av.yaw,m:state.moveAmt,c:c?1:0,cc:c?c.color:0,s:av.shootT>0?1:0,w:state.weapon,
  h:Math.max(0,Math.round(state.hp/state.hpMax*100)),v:NET.pvp?1:0});}
function pvpHit(id,d){const p=NET.peers[id];if(!p||!state.running)return false;
 if(p.data&&p.data.v===0){const n=performance.now();if(n-(NET.pvpToastT||0)>3500){NET.pvpToastT=n;toast('ðŸ•Š '+p.name+' tiene el PvP desactivado');}return false;}
 netSend({t:'hit',to:id,d});return true;}
setInterval(()=>{if(document.hidden&&NET.mode!=='off'&&state.running)sendState();},500);
function netUpdate(dt){
 if(NET.mode!=='off'){NET.t+=dt;NET.pingT+=dt;
  if(NET.t>.08){NET.t=0;sendState();}
  if(NET.pingT>2.2){NET.pingT=0;netSend({t:'ping',ts:performance.now()});}}
 const now=performance.now();
 for(const id in NET.peers){const p=NET.peers[id];
  if(now-p.last>16000){scene.remove(p.av.obj);scene.remove(p.tag);if(p.hpb)scene.remove(p.hpb);if(p.car)scene.remove(p.car);if(p.bubble)scene.remove(p.bubble);
   delete NET.peers[id];chatSys(p.name+' se desconectÃ³');renderNet();updateSrvChip();continue;}
  const d=p.data;
  if(d&&d.p){if(d.c){p.av.obj.visible=false;
    if(!p.car){const b=buildSedan(d.cc||0x9aa4a8);p.car=b.group;p.car.userData.peerRef=id;p.car.position.set(d.p[0],0,d.p[2]);scene.add(p.car);}
    p.car.visible=true;p.car.position.lerp(tmpV.set(d.p[0],0,d.p[2]),Math.min(1,dt*10));
    let df=d.y-p.car.rotation.y;while(df>Math.PI)df-=Math.PI*2;while(df<-Math.PI)df+=Math.PI*2;p.car.rotation.y+=df*Math.min(1,dt*10);
    p.av.obj.position.copy(p.car.position);}
   else{if(p.car)p.car.visible=false;p.av.obj.visible=true;
    p.av.obj.position.lerp(tmpV.set(d.p[0],d.p[1]||0,d.p[2]),Math.min(1,dt*11));
    let diff=d.y-p.av.yaw;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
    p.av.yaw+=diff*Math.min(1,dt*11);p.av.obj.rotation.y=p.av.yaw;p.av.shootT=d.s?.2:0;
    poseAvatar(p.av,dt,state.t,{move:d.m||0,armed:(d.w||0)>0,aim:!!d.s,noBob:true});}
   const shown=p.av.obj.visible||(p.car&&p.car.visible);
   p.tag.visible=shown&&camera.position.distanceTo(p.av.obj.position)<CULL;
   p.tag.position.set(p.av.obj.position.x,p.av.obj.position.y+(d.c?2.9:2.25),p.av.obj.position.z);
   if(p.hpb){const f=clamp((d.h??100)/100,0,1);p.hpb.visible=p.tag.visible;p.hpb.scale.x=Math.max(.001,1.5*f);
    p.hpb.material.color.setHex(f>.55?0x57ff9a:f>.25?0xffd400:0xff4d4d);
    p.hpb.position.set(p.av.obj.position.x,p.av.obj.position.y+(d.c?3.25:2.6),p.av.obj.position.z);}
   // atropello: si vas en auto y chocÃ¡s a otro jugador
   p.ramCd=Math.max(0,p.ramCd-dt);
   if(state.inCar&&Math.abs(state.inCar.speed)>7&&p.ramCd<=0&&Math.hypot(state.inCar.mesh.position.x-p.av.obj.position.x,state.inCar.mesh.position.z-p.av.obj.position.z)<2.7){
    p.ramCd=.8;if(pvpHit(id,Math.min(60,Math.abs(state.inCar.speed)*2.4)))state.shake=Math.max(state.shake,.3);}
   if(p.bubble){p.bt-=dt;if(p.bt<=0){scene.remove(p.bubble);p.bubble=null;}
    else{p.bubble.position.set(p.av.obj.position.x,p.av.obj.position.y+2.85,p.av.obj.position.z);
     p.bubble.material.opacity=clamp(p.bt,0,1);}}}
  else{p.tag.visible=false;if(p.hpb)p.hpb.visible=false;}}}
function updateSrvChip(){
 const n=Object.keys(NET.peers).length+1,el=$('srvChip');
 el.textContent=NET.mode==='off'?'ðŸŒ offline':`ðŸŒ ${NET.code} Â· ${n}`;
 el.classList.toggle('live',NET.mode!=='off');
 $('footSrv').textContent=NET.code||'offline';
 $('footPop').textContent=n+(n===1?' jugador':' jugadores');
 $('footPing').textContent=NET.mode!=='off'?(NET.ping?NET.ping+' ms':'midiendoâ€¦'):'â€”';
 $('footMode').textContent='modo: '+({off:'â€”',online:NET.isHost?'P2P anfitriÃ³n':'P2P invitado',local:'local',relay:'relay'}[NET.mode]||NET.mode);
 $('plyCount').textContent='('+n+')';}
function renderNet(){
 $('meName').textContent=ME.name;$('meId').textContent=ME.id;
 const peers=Object.entries(NET.peers);
 const row=(name,id,tag,ms,col)=>`<div class="plist"><div><span class="dot" style="background:${col}"></span><b>${esc(name)}</b> <code>${id}</code></div><div style="color:var(--acid)">${tag}</div><div>${ms}</div></div>`;
 $('peerList').innerHTML=peers.length?peers.map(([id,p])=>row(p.name,id,'conectado',(NET.ping||'â€”')+' ms',PAL[p.ci%PAL.length].hex)).join('')
  :'<div style="font-size:11.5px;color:var(--dim)">TodavÃ­a no hay nadie mÃ¡s. PasÃ¡ el cÃ³digo y esperÃ¡.</div>';
 $('plyList').innerHTML=row(ME.name,ME.id,NET.isHost?'ANFITRIÃ“N':'VOS','0 ms',PAL[ME.ci%PAL.length].hex)+
  peers.map(([id,p])=>row(p.name,id,'en lÃ­nea',(NET.ping||'â€”')+' ms',PAL[p.ci%PAL.length].hex)).join('');
 $('srvList').innerHTML=`<div class="srv ${NET.mode==='local'?'mine':''}"><div><b>Sala local (pestaÃ±as)</b><code>${esc(NET.localName||'YEYE-LOCAL')}</code>
  <div class="meta">mismo navegador Â· sin internet</div></div><div class="pop">${NET.mode==='local'?Object.keys(NET.peers).length+1:0}</div>
  <button class="nbtn" id="srvLocalBtn">${NET.mode==='local'?'âœ“ Adentro':'Conectar'}</button></div>`;
 const lb=$('srvLocalBtn');if(lb)lb.onclick=()=>joinLocal($('localRoom').value);
 renderChat();updateSrvChip();}
function renderChat(){$('chatLog').innerHTML=NET.chat.map(m=>m.sys?`<div style="color:var(--dim)">Â· ${esc(m.text)}</div>`
  :`<div><b>${esc(m.name)}</b> <i>${m.id}</i><br>${esc(m.text)}</div>`).join('');
 $('chatLog').scrollTop=$('chatLog').scrollHeight;}
$('pvpChk').checked=NET.pvp;
$('pvpChk').onchange=e=>{NET.pvp=e.target.checked;try{localStorage.setItem('gty_pvp',NET.pvp?'1':'0');}catch(err){}
 toast(NET.pvp?'âš” PvP activado':'ðŸ•Š PvP desactivado');sendState();};
function toggleNet(f){const el=$('net'),show=f??el.classList.contains('hidden');
 el.classList.toggle('hidden',!show);if(show)renderNet();}

/* ============ INPUT ============ */
const keys={};
let camYaw=.6,camPitch=.32,camDist=6.5,lastPinch=0,fireHeld=false,jumpQ=false,mouseBtn=false,dragged=false,moved=0;
const pointers=new Map(),cv=renderer.domElement;
const typing=()=>['INPUT','TEXTAREA'].includes(document.activeElement?.tagName);
const puzzleOpen=()=>!$('puzzle').classList.contains('hidden');
addEventListener('keydown',e=>{
 if(typing()){if(e.code==='Enter'&&document.activeElement.id==='chatInput')sendChat();
  if(e.code==='Enter'&&document.activeElement.id==='joinCode')joinRoomOnline($('joinCode').value);return;}
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Tab'].includes(e.code))e.preventDefault();
 if(e.repeat)return void(keys[e.code]=true);
 keys[e.code]=true;
 if(puzzleOpen()){if(e.code==='Escape')closePuzzle();return;}
 if(e.code==='KeyE')interactE();
 if(e.code==='KeyF'||e.code==='KeyQ')cycleWeapon(1);
 for(let i=0;i<5;i++)if(e.code==='Digit'+(i+1))setWeapon(i);
 if(e.code==='KeyC')setChar((state.controlled+1)%3);
 if(e.code==='KeyR')toggleFace();
 if(e.code==='KeyM')tryMission();
 if(e.code==='KeyG')toggleShop();
 if(e.code==='KeyN')toggleNet();
 if(e.code==='KeyP')toggleSaves();
 if(e.code==='Tab')toggleMap();
 if(e.code==='Space')jumpQ=true;
 if(e.code==='Escape'){toggleNet(false);toggleSaves(false);$('bigmap').classList.add('hidden');closeShop();}});
addEventListener('keyup',e=>{keys[e.code]=false;});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
cv.addEventListener('pointerdown',e=>{try{cv.setPointerCapture(e.pointerId);}catch(err){}
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(e.pointerType==='mouse'){mouseBtn=true;moved=0;dragged=false;fireHeld=true;}});
cv.addEventListener('pointermove',e=>{const p=pointers.get(e.pointerId);if(!p)return;
 const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
 moved+=Math.abs(dx)+Math.abs(dy);if(moved>10)dragged=true;
 if(pointers.size===1&&dragged){camYaw-=dx*.005;camPitch=clamp(camPitch+dy*.004,.05,1.25);}
 else if(pointers.size===2){const a=[...pointers.values()],d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);
  if(lastPinch)camDist=clamp(camDist*(lastPinch/d),3.2,16);lastPinch=d;}
 if(mouseBtn&&dragged)fireHeld=false;});
const pEnd=e=>{if(e.pointerType==='mouse'){if(!dragged&&moved<=10)attack();mouseBtn=false;dragged=false;fireHeld=false;}
 pointers.delete(e.pointerId);lastPinch=0;};
cv.addEventListener('pointerup',pEnd);cv.addEventListener('pointercancel',pEnd);
cv.addEventListener('wheel',e=>{camDist=clamp(camDist+e.deltaY*.006,3.2,16);},{passive:true});
let joyVec={x:0,y:0},joyId=null;
if(isMobile){$('touch').classList.remove('hidden');
 const joy=$('joy'),knob=joy.querySelector('i');
 const mv=e=>{const r=joy.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
  const d=Math.hypot(dx,dy)||1,m=Math.min(d,48);joyVec={x:dx/d*(m/48),y:dy/d*(m/48)};
  knob.style.transform=`translate(${dx/d*m}px,${dy/d*m}px)`;};
 joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;try{joy.setPointerCapture(joyId);}catch(err){}mv(e);});
 joy.addEventListener('pointermove',e=>{if(e.pointerId===joyId)mv(e);});
 joy.addEventListener('pointerup',e=>{if(e.pointerId===joyId){joyId=null;joyVec={x:0,y:0};knob.style.transform='';}});
 $('tFire').addEventListener('pointerdown',()=>fireHeld=true);
 $('tFire').addEventListener('pointerup',()=>fireHeld=false);
 $('tJump').addEventListener('pointerdown',()=>jumpQ=true);
 $('tCar').addEventListener('click',interactE);$('tPJ').addEventListener('click',()=>setChar((state.controlled+1)%3));
 $('tShop').addEventListener('click',toggleShop);$('tMission').addEventListener('click',tryMission);
 $('tNet').addEventListener('click',()=>toggleNet());}
function setChar(i){if(i===state.controlled||!avatars[i])return;
 if(CAL.carry)dropCarry();
 const o=avatars[state.controlled],n=avatars[i];
 n.obj.position.copy(o.obj.position);n.yaw=o.yaw;n.obj.rotation.y=o.yaw;
 o.obj.visible=false;n.obj.visible=true;state.controlled=i;state.py=0;state.vy=0;state.onGround=true;
 if(!n.owned[state.weapon])state.weapon=Math.max(0,n.owned.findIndex(Boolean));
 attachWeapon(n,state.weapon);$('wname').textContent=WEAPONS[state.weapon].n;
 $('pjHud').textContent='ðŸŽ­ '+PJ[i];$('rigChip').textContent=`${n.rig} ${n.parts}/15`;
 $('tFire').textContent=state.weapon===0?'ðŸ‘Š GOLPE':'ðŸ”« FUEGO';toast('ðŸŽ­ Ahora manejÃ¡s a '+PJ[i]);}
function cycleWeapon(d){const o=owned();
 for(let i=1;i<=WEAPONS.length;i++){const n=(state.weapon+d*i+WEAPONS.length*2)%WEAPONS.length;if(o[n]){setWeapon(n);return;}}
 toast('âŒ Solo tenÃ©s los puÃ±os â€” comprÃ¡ fierros en la ArmerÃ­a ðŸ”«');}
function setWeapon(i){if(!owned()[i]){toast('âŒ '+WEAPONS[i].n+' no estÃ¡ en tu inventario');return;}
 state.weapon=i;$('wname').textContent=WEAPONS[i].n;attachWeapon(avatars[state.controlled],i);
 $('tFire').textContent=i===0?'ðŸ‘Š GOLPE':'ðŸ”« FUEGO';sfxBlip(600);}
function interactE(){
 if(progress.active==='m0'&&progress.phase===1){
  const p=avatars[state.controlled].obj.position;
  if(Math.hypot(p.x-FAC.panel.x,p.z-FAC.panel.z)<5){openPuzzle();return;}}
 if(progress.active==='my'){
  const p=avatars[state.controlled].obj.position;
  if(progress.phase===1){calInteract();return;}
  if(progress.phase===3&&!CAL.gun&&Math.hypot(p.x-CAL.cache.position.x,p.z-CAL.cache.position.z)<2.2){grabCalGun();return;}}
 tryCar();}

/* ============ CÃMARA ============ */
function camTarget(){const a=avatars[state.controlled];
 return state.inCar?state.inCar.mesh.position:(a?a.obj.position:tmpV2.set(0,0,0));}
function updateCamera(dt){
 if(keys.ArrowLeft)camYaw+=2.4*dt;if(keys.ArrowRight)camYaw-=2.4*dt;
 if(keys.ArrowUp)camPitch=clamp(camPitch+1.4*dt,.05,1.25);
 if(keys.ArrowDown)camPitch=clamp(camPitch-1.4*dt,.05,1.25);
 const t=camTarget(),tx=t.x,ty=t.y+(state.inCar?1.9:1.55),tz=t.z,d=state.inCar?camDist+3.4:camDist;
 camera.position.set(tx+Math.sin(camYaw)*Math.cos(camPitch)*d,ty+Math.sin(camPitch)*d,tz+Math.cos(camYaw)*Math.cos(camPitch)*d);
 if(!inPlant(tx,tz)){const[nx,nz]=collide(camera.position.x,camera.position.z,.6);camera.position.x=nx;camera.position.z=nz;}
 state.shake=Math.max(0,state.shake-dt*2.2);const sh=state.shake*state.shake;
 camera.position.x+=Math.sin(state.t*1.1)*.04+rand(-1,1)*sh*.35;
 camera.position.y+=Math.sin(state.t*1.6)*.03+rand(-1,1)*sh*.35;
 camera.position.z+=rand(-1,1)*sh*.35;camera.lookAt(tx,ty,tz);
 state.fov=Math.max(0,state.fov-dt*3.4);
 const tf=62+state.fov*5+(state.inCar?Math.abs(state.inCar.speed)*.24:0)+sh*7;
 if(Math.abs(camera.fov-tf)>.05){camera.fov=tf;camera.updateProjectionMatrix();}
 if(Q.shadow){sun.target.position.set(tx,0,tz);sun.target.updateMatrixWorld();}}

/* ============ ATAQUE ============ */
const ray=new THREE.Raycaster();
function attack(){if(!state.running)return;if(state.weapon===0)melee();else shoot();}
function melee(){if(state.cutscene||shopOpen||state.fireCd>0||puzzleOpen())return;
 state.fireCd=WEAPONS[0].rate;const av=avatars[state.controlled];av.punchT=.35;av.punchSide++;
 const fwd=new THREE.Vector3(Math.sin(av.yaw),0,Math.cos(av.yaw));
 const origin=av.obj.position.clone().add(new THREE.Vector3(0,1.1,0)).addScaledVector(fwd,.7);
 let hitAny=false;
 for(const n of npcs){if(n.dead)continue;
  if(n.av.obj.position.clone().add(new THREE.Vector3(0,1,0)).distanceTo(origin)<1.6){
   n.hp-=WEAPONS[0].dmg;bloodFx(n.av.obj.position.clone().add(new THREE.Vector3(0,1.2,0)));hitAny=true;
   if(!n.worker)state.stars=clamp(state.stars+.3,0,5);
   if(n.hp<=0){n.dead=true;n.t=0;if(!n.worker){state.money+=n.cop?200:150;state.wantedDecay=0;
    toast(n.cop?'ðŸ‘® policÃ­a noqueado +$200':'ðŸ’€ eliminado a puÃ±os +$150');}}}}
 for(const id in NET.peers){const p=NET.peers[id];
  if(p.av.obj.visible&&p.av.obj.position.clone().add(new THREE.Vector3(0,1,0)).distanceTo(origin)<1.7){
   bloodFx(p.av.obj.position.clone().add(new THREE.Vector3(0,1.2,0)));hitAny=true;pvpHit(id,18);}}
 for(const c of cars){if(c.dead)continue;
  if(c.mesh.position.distanceTo(origin)<2.2){c.hp-=12;impactFx(origin,new THREE.Vector3(0,1,0),true);hitAny=true;
   if(c.hp<=0)destroyCar(c);}}
 if(hitAny){punchFx(origin);sfxPunch();state.shake=Math.max(state.shake,.14);}else sfxBlip(220);}
function shoot(){if(state.cutscene||shopOpen||puzzleOpen())return;
 const w=WEAPONS[state.weapon];if(state.fireCd>0)return;state.fireCd=w.rate;
 state.stars=clamp(state.stars+.07,0,5);
 const av=avatars[state.controlled];av.recoil=1;av.shootT=.25;
 const from=camera.getWorldPosition(new THREE.Vector3()),dir=camera.getWorldDirection(new THREE.Vector3());
 const mz=av.muzzle?av.muzzle.getWorldPosition(new THREE.Vector3()):av.obj.position.clone().add(new THREE.Vector3(0,1.3,0));
 const targets=[];
 for(const n of npcs)if(!n.dead&&n.av.obj.visible)targets.push(n.av.obj);
 for(const id in NET.peers){const p=NET.peers[id];if(p.av.obj.visible)targets.push(p.av.obj);if(p.car&&p.car.visible)targets.push(p.car);}
 for(const c of cars)if(!c.dead&&c.mesh.visible)targets.push(c.mesh);
 for(const m of worldTargets)targets.push(m);
 let last=null;
 for(let p=0;p<(w.pel||1);p++){
  const d2=dir.clone();
  if((w.pel||1)>1)d2.add(new THREE.Vector3(rand(-.055,.055),rand(-.04,.04),rand(-.055,.055))).normalize();
  ray.set(from,d2);ray.far=FOG_FAR;
  const hit=ray.intersectObjects(targets,true)[0];
  const end=hit?hit.point.clone():from.clone().add(d2.clone().multiplyScalar(FOG_FAR*.7));
  last=end;tracer(mz,end);
  if(hit){const nrm=hit.face?hit.face.normal.clone().transformDirection(hit.object.matrixWorld):new THREE.Vector3(0,1,0);
   let o=hit.object;while(o&&!o.userData.npcRef&&!o.userData.carRef&&!o.userData.peerRef)o=o.parent;
   if(o?.userData.npcRef){const n=o.userData.npcRef;n.hp-=w.dmg;bloodFx(hit.point);
    if(n.hp<=0&&!n.dead){n.dead=true;n.t=0;if(!n.worker){state.stars=clamp(state.stars+1,0,5);state.money+=n.cop?200:150;
     state.wantedDecay=0;toast(n.cop?'ðŸ‘® policÃ­a eliminado +$200':'ðŸ’€ eliminado +$150');}}}
   else if(o?.userData.peerRef){bloodFx(hit.point);pvpHit(o.userData.peerRef,w.dmg);}
   else if(o?.userData.carRef){const c=o.userData.carRef;c.hp-=w.dmg;impactFx(hit.point,nrm,true);
    if(c.hp<=0)destroyCar(c);else if(c.hp<90&&Math.random()<.4)smoke(c.mesh.position.x,1.2,c.mesh.position.z,0x555555,.9,1.2,1.2,-.3);}
   else{impactFx(hit.point,nrm,false);if(hit.point.y>1.5&&Math.random()<.5)leafFx(hit.point);}}}
 muzzleFx(mz,dir);debris(mz.x,mz.y-.1,mz.z,M.brass,.5,true);sfxShot();
 if(last)netSend({t:'shot',a:[mz.x,mz.y,mz.z],b:[last.x,last.y,last.z]});}

/* ============ POLICIA / MATES ============ */
function updateWanted(dt){state.wantedDecay+=dt;state.copT=Math.max(0,state.copT-dt);
 if(state.wantedDecay>14&&state.stars>0&&progress.active!=='m5'){state.stars=Math.max(0,state.stars-1);state.wantedDecay=0;}
 if(state.stars>=5&&police.length<2&&state.copT<=0&&!inPlant(camTarget().x,camTarget().z)){const a=Math.random()*Math.PI*2;state.copT=28;
  police.push(makeCar(Math.sin(a)*170,Math.cos(a)*170,0,'suv',0xffffff,true));toast('ðŸš” Â¡Patrullero a 5 estrellas!');}
 if(state.stars<3&&police.length&&progress.active!=='m5'&&progress.active!=='my'){const p=police.pop();scene.remove(p.mesh);}}
function updatePolice(dt){const pt=camTarget();
 for(const p of police){const dx=pt.x-p.mesh.position.x,dz=pt.z-p.mesh.position.z,d=Math.hypot(dx,dz);
  let diff=Math.atan2(dx,dz)-p.heading;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
  p.heading+=clamp(diff,-dt*1.2,dt*1.2);
  p.speed=THREE.MathUtils.lerp(p.speed,d>6?(state.mateOn?15:11.5):0,dt*1.6);
  p.mesh.position.x+=Math.sin(p.heading)*p.speed*dt;p.mesh.position.z+=Math.cos(p.heading)*p.speed*dt;
  p.mesh.rotation.y=p.heading;carCollide(p);for(const w of p.wheels)w.rotation.x+=p.speed*dt*2.2;
  const bar=p.mesh.userData.bar;
  if(bar){const on=((state.t*6)|0)%2===0;bar[0].material.emissiveIntensity=on?2.6:.15;bar[1].material.emissiveIntensity=on?.15:2.6;}
  if(d<2.6){hurtPlayer(3.2*dt);}}}
function spawnMates(){mates.forEach(m=>scene.remove(m.s));mates=[];
 for(let i=0;i<10;i++){const inP=i<6,a=Math.random()*Math.PI*2,r=inP?rand(8,30):rand(70,160);
  const x=inP?Math.sin(a)*r:(Math.random()<.5?1:-1)*rand(60,160);
  const z=inP?Math.cos(a)*r:(Math.random()<.5?1:-1)*rand(60,160);
  mates.push({x,z,s:sprite(TX.mate,x,1.2,z,1.1)});}}
function updateMates(){const p=camTarget();
 for(let i=mates.length-1;i>=0;i--){const m=mates[i];m.s.position.y=1.2+Math.sin(state.t*3+i)*.15;
  m.s.visible=camera.position.distanceTo(m.s.position)<CULL;
  if(Math.hypot(m.x-p.x,m.z-p.z)<1.6){scene.remove(m.s);mates.splice(i,1);state.mates++;
   sfxBlip(1200);toast(`ðŸ§‰ ${state.mates}/10`);if(state.mates>=10)supreme();}}}
function supreme(){state.mates=0;state.mateOn=true;state.mateT=25;state.money+=10000;
 state.hpMax=200;state.hp=200;state.armor=100;
 banner('ðŸ§‰ Â¡MODO MATE SUPREMO ACTIVADO! ðŸ§‰<br>+100% SALUD & ARMADURA Â· VELOCIDAD EXTRA Â· +$10,000',6000,'#0e5b2e','#1fae52','#7CFF6B');
 setTimeout(spawnMates,45000);}
function banner(html,ms,c1,c2,bd){const b=$('banner');b.innerHTML=html;
 b.style.background=`linear-gradient(90deg,${c1},${c2},${c1})`;b.style.backgroundSize='200%';
 b.style.border=`2px solid ${bd}`;b.style.boxShadow=`0 0 40px ${c2}88`;
 b.classList.remove('hidden');clearTimeout(b._t);b._t=setTimeout(()=>b.classList.add('hidden'),ms);}

/* ============ NPC ============ */
function validSpawn(px,pz){
 for(let i=0;i<28;i++){
  const a=Math.random()*Math.PI*2,r=rand(32,72);
  const x=px+Math.sin(a)*r,z=pz+Math.cos(a)*r;
  if(Math.abs(x)>232||Math.abs(z)>232)continue;
  if(inForest(x,z)||inPlant(x,z))continue;
  if(blocked(x,z,1.2))continue;
  let inCircle=false;for(const c of CIRC){if(c.car)continue;if(Math.hypot(x-c.x,z-c.z)<c.r+1){inCircle=true;break;}}
  if(inCircle)continue;
  return[x,z];}
 return null;}
function makeNPC(pal,x,z,opt={}){const av=r15Blocky(pal);av.obj.position.set(x,0,z);scene.add(av.obj);
 if(opt.gun)attachWeapon(av,1);
 const n={av,hp:opt.hp||100,dead:false,t:0,tx:x,tz:z,cop:!!opt.cop,ccd:0,worker:!!opt.worker,
  pooled:false,brawl:null,flee:false,panic:0,stuck:0,side:Math.random()<.5?-1:1};
 av.obj.userData.npcRef=n;npcs.push(n);return n;}
function spawnNPCs(){
 for(let i=0;i<Q.npc;i++){const n=makeNPC({...PAL[(i+3)%PAL.length]},rand(-40,40),rand(-40,40));
  n.pooled=true;pickWalk(n);}
 $('npcChip').textContent='ðŸ‘¥ '+Q.npc;}
function pickWalk(n){const s=validSpawn(n.av.obj.position.x,n.av.obj.position.z);
 if(s){n.tx=s[0];n.tz=s[1];}else{n.tx=rand(-30,30);n.tz=rand(-30,30);}}
function stepToward(n,tx,tz,speed,dt,radius=.42){
 const p=n.av.obj.position;
 let dx=tx-p.x,dz=tz-p.z;const d=Math.hypot(dx,dz);
 if(d<.001)return true;
 dx/=d;dz/=d;
 const nx=p.x+dx*speed*dt,nz=p.z+dz*speed*dt;
 const[cx,cz]=collide(nx,nz,radius);
 const pushed=Math.hypot(cx-nx,cz-nz);
 if(pushed>.015){
  n.stuck=(n.stuck||0)+dt;
  const px=-dz*n.side,pz=dx*n.side;
  const ax=p.x+(dx*.3+px)*speed*dt,az=p.z+(dz*.3+pz)*speed*dt;
  const[bx,bz]=collide(ax,az,radius);
  const gA=Math.hypot(bx-p.x,bz-p.z),gB=Math.hypot(cx-p.x,cz-p.z);
  if(gA>gB){p.x=bx;p.z=bz;}else{p.x=cx;p.z=cz;}
  if(n.stuck>1.1){n.side=-n.side;n.stuck=0;}
 }else{p.x=cx;p.z=cz;n.stuck=Math.max(0,(n.stuck||0)-dt*.5);}
 n.av.yaw=Math.atan2(tx-p.x,tz-p.z);n.av.obj.rotation.y=n.av.yaw;
 return Math.hypot(tx-p.x,tz-p.z)<1.35;}
function recycleNPCs(){
 const p=camTarget();if(inPlant(p.x,p.z))return;
 const playerForest=inForest(p.x,p.z);
 for(const n of npcs){
  if(!n.pooled)continue;
  if(n.dead){n.dead=false;n.hp=100;n.t=0;n.av.obj.rotation.x=0;n.av.obj.position.y=0;}
  const d=Math.hypot(n.av.obj.position.x-p.x,n.av.obj.position.z-p.z);
  const bad=inForest(n.av.obj.position.x,n.av.obj.position.z)||inPlant(n.av.obj.position.x,n.av.obj.position.z);
  if(d>92||d<6||bad){
   if(playerForest){const s=validSpawn(rand(-30,30),rand(-30,30));
    if(s){n.av.obj.position.set(s[0],0,s[1]);pickWalk(n);}continue;}
   const s=validSpawn(p.x,p.z);
   if(s){n.av.obj.position.set(s[0],0,s[1]);n.av.obj.visible=false;pickWalk(n);}}}}
function updateWorker(n,dt){
 if(progress.active==='m0'&&progress.phase>=2){
  if(n.flee){stepToward(n,FAC.exit.x,FAC.exit.z,3.6,dt);
   poseAvatar(n.av,dt,state.t,{move:1,force:true});return;}
  if(n.brawl&&!n.brawl.dead){
   const t=n.brawl,dx=t.av.obj.position.x-n.av.obj.position.x,dz=t.av.obj.position.z-n.av.obj.position.z,d=Math.hypot(dx,dz);
   if(d>1.3)stepToward(n,t.av.obj.position.x,t.av.obj.position.z,2.6,dt);
   else{n.av.yaw=Math.atan2(dx,dz);n.av.obj.rotation.y=n.av.yaw;}
   n.ccd-=dt;
   if(d<1.9&&n.ccd<=0){n.ccd=rand(.5,.9);n.av.punchT=.35;n.av.punchSide++;
    t.hp-=14;bloodFx(t.av.obj.position.clone().add(new THREE.Vector3(0,1.2,0)));
    punchFx(t.av.obj.position.clone().add(new THREE.Vector3(0,1.1,0)));
    if(Math.random()<.3)sfxPunch();
    if(t.hp<=0&&!t.dead){t.dead=true;t.t=0;n.brawl=null;n.flee=true;}}
   poseAvatar(n.av,dt,state.t,{move:d>1.3?.9:0,force:true});return;}
  n.flee=true;poseAvatar(n.av,dt,state.t,{move:1,force:true});return;}
 if(Math.hypot(n.tx-n.av.obj.position.x,n.tz-n.av.obj.position.z)<1){
  n.tx=PLANT.x+rand(-16,16);n.tz=PLANT.z+rand(-11,11);}
 stepToward(n,n.tx,n.tz,1.1,dt);
 poseAvatar(n.av,dt,state.t,{move:.35,force:true});}
function updateNPCs(dt){
 const pp=camTarget();
 for(const n of npcs){
  if(n.dead){n.t+=dt;if(n.t>5&&!n.worker){n.av.obj.visible=false;continue;}
   poseAvatar(n.av,dt,state.t,{dead:true,force:n.worker});continue;}
  if(n.worker){updateWorker(n,dt);continue;}
  const hostile=n.cop&&((progress.phase>=2&&progress.active==='m1')||progress.active==='m2'||progress.active==='m4'||progress.active==='m5'||progress.active==='my');
  if(hostile){const dx=pp.x-n.av.obj.position.x,dz=pp.z-n.av.obj.position.z,d=Math.hypot(dx,dz);
   if(d>11)stepToward(n,pp.x,pp.z,2.0,dt);
   n.ccd-=dt;
   if(d<20&&n.ccd<=0){n.ccd=rand(1.9,3.0);
    const hit=Math.random()<(state.inCar?.22:.36)*(d>14?.7:1);
    const aim=pp.clone().add(new THREE.Vector3(0,1,0));
    if(!hit)aim.add(new THREE.Vector3(rand(-2.2,2.2),rand(-.5,1),rand(-2.2,2.2)));
    tracer(n.av.obj.position.clone().add(new THREE.Vector3(0,1.3,0)),aim);
    sfxShot();if(hit){hurtPlayer(3);state.shake=Math.max(state.shake,.1);}}
   poseAvatar(n.av,dt,state.t,{move:d>11?.8:0,armed:true,aim:true});continue;}
  if(stepToward(n,n.tx,n.tz,n.panic>0?3.4:1.3,dt))pickWalk(n);
  n.panic=Math.max(0,n.panic-dt);
  poseAvatar(n.av,dt,state.t,{move:n.panic>0?1:.4});}}

/* ============ CLIMA ============ */
let rainLines=null,rainPos=null,rainVel=null,RAIN_N=Q.rain;
const reflPool=[],glowPool=[],headPool=[];
let sunGlow=null;
function resetDrop(i,init){
 const c=camera.position,x=c.x+rand(-34,34),z=c.z+rand(-34,34),y=init?rand(0,26):c.y+rand(16,28);
 const len=rand(.7,1.5);
 rainPos[i*6]=x;rainPos[i*6+1]=y;rainPos[i*6+2]=z;
 rainPos[i*6+3]=x+.08;rainPos[i*6+4]=y-len;rainPos[i*6+5]=z;
 rainVel[i]=rand(26,40);}
function buildWeather(){
 rainPos=new Float32Array(RAIN_N*6);rainVel=new Float32Array(RAIN_N);
 for(let i=0;i<RAIN_N;i++)resetDrop(i,true);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
 rainLines=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xbcd6e8,transparent:true,opacity:0,depthWrite:false}));
 rainLines.frustumCulled=false;rainLines.visible=false;scene.add(rainLines);
 for(let i=0;i<(tierName==='low'?10:26);i++){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:TX.streak,transparent:true,
   opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
  m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);reflPool.push(m);}
 for(const L of LAMPS){
  const mat=new THREE.MeshBasicMaterial({map:TX.glow,transparent:true,opacity:0,depthWrite:false,
   blending:THREE.AdditiveBlending,color:new THREE.Color(L.c)});
  const flat=new THREE.Mesh(new THREE.PlaneGeometry(9,9),mat);
  flat.rotation.x=-Math.PI/2;flat.position.set(L.x,.06,L.z);flat.visible=false;scene.add(flat);
  glowPool.push({m:flat,L});}
 for(let i=0;i<6;i++){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(3.4,9),new THREE.MeshBasicMaterial({map:TX.streak,transparent:true,
   opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,color:0xfff0cc,side:THREE.DoubleSide}));
  m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);headPool.push(m);}
 if(Q.flare){sunGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:TX.sunGlow,transparent:true,opacity:0,
  depthWrite:false,blending:THREE.AdditiveBlending}));sunGlow.scale.set(160,160,1);scene.add(sunGlow);}}
function updateWeather(dt){
 world.time=(world.time+dt*24/world.dayLen)%24;
 const ang=(world.time-6)/12*Math.PI,elev=Math.sin(ang),azim=Math.cos(ang);
 const dir=tmpV.set(azim*.85,elev,.34).normalize();
 skyUni.uSun.value.copy(dir);skyUni.uTime.value=state.t;
 const day=clamp(elev*2.6+.16,0,1);world.day=day;skyUni.uDay.value=day;
 const ct=camTarget();
 sun.position.set(ct.x+dir.x*130,dir.y*130,ct.z+dir.z*130);
 sun.intensity=3.3*day*(1-(world.nukeT||0)*.35);
 const dusk=clamp(1-Math.abs(elev)*3.2,0,1);
 sun.color.setRGB(1,lerp(.94,.55,dusk),lerp(.84,.28,dusk));
 moon.position.set(-dir.x*130,-dir.y*130,-dir.z*130);
 moon.intensity=(1-day)*.45;
 hemi.intensity=lerp(.14,.5,day);
 hemi.color.setRGB(lerp(.18,.66,day),lerp(.22,.78,day),lerp(.42,1,day));
 hemi.groundColor.setRGB(lerp(.06,.54,day),lerp(.06,.48,day),lerp(.10,.4,day));
 rim.intensity=lerp(.35,.6,day);
 const isNight=elev<-.02;
 if(isNight&&!world.night){world.night=true;world.raining=world.forceRain||Math.random()<.45;
  toast(world.raining?'ðŸŒ§ CayÃ³ la noche y se largÃ³ a llover â€” mirÃ¡ el asfalto':'ðŸŒ™ CayÃ³ la noche en Ciudad Yeye');bakeEnv();}
 if(!isNight&&world.night){world.night=false;world.raining=world.forceRain;toast('ðŸŒ… AmaneciÃ³ en Ciudad Yeye');bakeEnv();}
 if(world.forceRain&&!world.raining){world.raining=true;bakeEnv();}
 if(!world.forceRain&&!world.night&&world.raining)world.raining=false;
 world.wet=lerp(world.wet,world.raining?1:0,dt*(world.raining?.35:.12));
 skyUni.uRain.value=world.wet;
 const dayFog=new THREE.Color(0xe9e2c9),nightFog=new THREE.Color(0x0a1020),rainFog=new THREE.Color(0x59636e);
 fogCol.copy(nightFog).lerp(dayFog,day).lerp(rainFog,world.wet*.6);
 if(world.nukeT>0)fogCol.lerp(new THREE.Color(0xff7a30),world.nukeT*.55);
 scene.fog.color.copy(fogCol);scene.fog.far=lerp(FOG_FAR,FOG_FAR*.62,world.wet);
 renderer.toneMappingExposure=lerp(1.2,1.06,day)+(world.nukeT||0)*.14;
 if(gradePass){gradePass.uniforms.uWet.value=world.wet;gradePass.uniforms.uNight.value=1-day;
  gradePass.uniforms.uTime.value=state.t;}
 const lampOn=clamp(1-day*1.6,0,1);
 M.lamp.emissiveIntensity=.15+lampOn*2.4;
 M.facade.emissiveIntensity=.1+lampOn*1.5;
 M.headlight.emissiveIntensity=.3+lampOn*2.4;
 M.drl.emissiveIntensity=.5+lampOn*2.8;
 M.taillight.emissiveIntensity=.4+lampOn*1.5;
 M.reactor.emissiveIntensity=.7+Math.sin(state.t*1.6)*.25+(progress.active==='m0'&&progress.phase>=2?1.6:0);
 for(const n of NEONS)n.mat.emissiveIntensity=.5+lampOn*1.5;
 for(const g of glowPool){
  const d=Math.hypot(g.L.x-camera.position.x,g.L.z-camera.position.z);
  const vis=lampOn>.05&&d<70;g.m.visible=vis;
  if(vis)g.m.material.opacity=lampOn*.5*(1-clamp(d/70,0,1));}
 for(const w of wetMats){w.m.roughness=lerp(w.r0,.15,world.wet);w.m.envMapIntensity=lerp(w.e0,2.4,world.wet);}
 if(Radio.rainGain)Radio.rainGain.gain.value=world.wet*.16;
 rainLines.visible=world.wet>.02;rainLines.material.opacity=world.wet*.44;
 if(rainLines.visible){
  const c=camera.position;
  for(let i=0;i<RAIN_N;i++){
   const v=rainVel[i]*dt;
   rainPos[i*6+1]-=v;rainPos[i*6+4]-=v;rainPos[i*6]+=dt*2.2;rainPos[i*6+3]+=dt*2.2;
   if(rainPos[i*6+1]<c.y-8||Math.abs(rainPos[i*6]-c.x)>40||Math.abs(rainPos[i*6+2]-c.z)>40)resetDrop(i,false);}
  rainLines.geometry.attributes.position.needsUpdate=true;
  if(Math.random()<dt*22*world.wet)ringFx(c.x+rand(-16,16),.06,c.z+rand(-16,16),.9,.35);}
 updateReflections(lampOn);
 if(sunGlow){
  const cd=camera.getWorldDirection(tmpV2);
  const facing=clamp(cd.dot(skyUni.uSun.value),0,1);
  sunGlow.position.copy(camera.position).addScaledVector(skyUni.uSun.value,420);
  sunGlow.material.opacity=Math.pow(facing,3)*day*.5*(1-world.wet*.7);
  sunGlow.visible=sunGlow.material.opacity>.01;}
 const hh=Math.floor(world.time),mm=Math.floor((world.time%1)*60);
 $('clock').textContent=String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
 $('wxChip').textContent=world.nukeT>.2?'â˜¢ Fallout':world.wet>.4?'ðŸŒ§ Lluvia':(day>.5?'â˜€ï¸ Despejado':(day>.12?'ðŸŒ† Atardecer':'ðŸŒ™ Noche'));}
function updateReflections(lampOn){
 const on=world.wet>.05,cp=camera.position,src=[];
 for(const L of LAMPS){const d=Math.hypot(L.x-cp.x,L.z-cp.z);if(d<52)src.push({x:L.x,z:L.z,c:L.c,s:L.s,d});}
 for(const N of NEONS){const d=Math.hypot(N.x-cp.x,N.z-cp.z);if(d<48)src.push({x:N.x,z:N.z,c:N.c,s:N.s,d});}
 src.sort((a,b)=>a.d-b.d);
 for(let i=0;i<reflPool.length;i++){
  const m=reflPool[i],s=src[i];
  if(!on||!s){m.visible=false;continue;}
  m.visible=true;
  const dx=cp.x-s.x,dz=cp.z-s.z,len=Math.hypot(dx,dz)||1;
  const stretch=clamp(4+len*.28,4,13);
  m.position.set(s.x+dx/len*stretch*.35,.055,s.z+dz/len*stretch*.35);
  m.scale.set(s.s*1.5,stretch,1);
  m.rotation.set(-Math.PI/2,0,-Math.atan2(dx,dz));
  m.material.color.set(s.c);
  m.material.opacity=world.wet*.6*clamp(1-s.d/54,0,1)*(.35+.65*(1-world.day));}
 const near=cars.filter(c=>!c.dead&&c.mesh.visible).map(c=>({c,d:Math.hypot(c.mesh.position.x-cp.x,c.mesh.position.z-cp.z)}))
  .filter(o=>o.d<40).sort((a,b)=>a.d-b.d).slice(0,headPool.length);
 for(let i=0;i<headPool.length;i++){
  const m=headPool[i],o=near[i];
  if(!o||lampOn<.1){m.visible=false;continue;}
  const c=o.c,h=c.heading;
  m.visible=true;
  m.position.set(c.mesh.position.x+Math.sin(h)*5.5,.07,c.mesh.position.z+Math.cos(h)*5.5);
  m.rotation.set(-Math.PI/2,0,-h);
  m.material.opacity=lampOn*.34*(1-clamp(o.d/40,0,1));}}

/* ============ PUZZLE 10 CABLES ============ */
const CABLES=[{id:'negro',n:'NEGRO',hex:'#2b2f36'},{id:'rojo',n:'ROJO',hex:'#ff3b3b'},
 {id:'cian',n:'CIAN',hex:'#59d8ff'},{id:'azul',n:'AZUL',hex:'#3b7bff'},
 {id:'verde',n:'VERDE',hex:'#7CFF6B'},{id:'blanco',n:'BLANCO',hex:'#f2f4f6'},
 {id:'amarillo',n:'AMARILLO',hex:'#ffd400'},{id:'violeta',n:'VIOLETA',hex:'#c04dff'},
 {id:'rosa',n:'ROSA',hex:'#ff3d7f'},{id:'naranja',n:'NARANJA',hex:'#ff9d00'}];
const SOLUTION=['negro','rojo','cian','azul','verde','blanco','amarillo','violeta','rosa','naranja'];
const CLUES=['NEGRO abre la barra: bornetera 1.','NARANJA cierra la barra: bornetera 10.',
 'ROJO va justo despuÃ©s de NEGRO.','ROSA va justo antes de NARANJA.',
 'VERDE va justo despuÃ©s de AZUL.','BLANCO va justo despuÃ©s de VERDE.',
 'AMARILLO va justo despuÃ©s de BLANCO.','VIOLETA va justo despuÃ©s de AMARILLO.',
 'CIAN va antes que AZUL.','AZUL NO va en la bornetera 3.'];
const PZ={slots:new Array(10).fill(null),sel:null,pressure:0,hints:3,locked:new Array(10).fill(false),solved:false};
function resetPuzzle(){PZ.slots=new Array(10).fill(null);PZ.sel=null;PZ.pressure=0;PZ.hints=3;
 PZ.locked=new Array(10).fill(false);PZ.solved=false;}
const pzCable=id=>CABLES.find(c=>c.id===id);
function openPuzzle(){$('puzzle').classList.remove('hidden');fireHeld=false;
 keys.KeyW=keys.KeyS=keys.KeyA=keys.KeyD=false;renderPuzzle();sfxBlip(700);}
function closePuzzle(){$('puzzle').classList.add('hidden');}
function pzFeed(msg,cls){const f=$('pzFeed');f.textContent=msg;f.className=cls||'';}
function renderPuzzle(){
 const svg=$('pzSvg'),NS='http://www.w3.org/2000/svg';svg.innerHTML='';
 const mk=(t,at)=>{const e=document.createElementNS(NS,t);for(const k in at)e.setAttribute(k,at[k]);return e;};
 const defs=mk('defs',{});
 const gl=mk('filter',{id:'glow',x:'-50%',y:'-50%',width:'200%',height:'200%'});
 gl.appendChild(mk('feGaussianBlur',{stdDeviation:'2.6',result:'b'}));
 const mg=mk('feMerge',{});mg.appendChild(mk('feMergeNode',{in:'b'}));mg.appendChild(mk('feMergeNode',{in:'SourceGraphic'}));
 gl.appendChild(mg);defs.appendChild(gl);svg.appendChild(defs);
 svg.appendChild(mk('rect',{x:0,y:0,width:440,height:500,fill:'#08120c'}));
 let t=mk('text',{x:66,y:13,fill:'#4f9c72','font-size':'9','font-family':'monospace','text-anchor':'middle'});t.textContent='CABLES';svg.appendChild(t);
 t=mk('text',{x:384,y:13,fill:'#4f9c72','font-size':'9','font-family':'monospace','text-anchor':'middle'});t.textContent='BORNETERAS';svg.appendChild(t);
 const wireG=mk('g',{});svg.appendChild(wireG);
 const rowY=i=>22+i*47;
 PZ.slots.forEach((id,i)=>{if(!id)return;const ci=CABLES.findIndex(c=>c.id===id);
  const y1=rowY(ci)+16,y2=rowY(i)+16,d=`M132 ${y1} C 225 ${y1}, 265 ${y2}, 366 ${y2}`;
  wireG.appendChild(mk('path',{d,stroke:pzCable(id).hex,'stroke-width':4.5,fill:'none','stroke-linecap':'round',opacity:.95,filter:'url(#glow)'}));
  const fl=mk('path',{d,stroke:'#ffffff','stroke-width':1.4,fill:'none','stroke-dasharray':'5 13',opacity:.5});
  fl.appendChild(mk('animate',{attributeName:'stroke-dashoffset',from:'18',to:'0',dur:'0.7s',repeatCount:'indefinite'}));
  wireG.appendChild(fl);});
 CABLES.forEach((c,i)=>{
  const y=rowY(i),used=PZ.slots.includes(c.id),sel=PZ.sel===c.id;
  const g=mk('g',{style:'cursor:pointer'});
  g.appendChild(mk('rect',{x:10,y,width:122,height:32,rx:7,fill:used?'#0e1a13':'#12261a',
   stroke:sel?'#ffffff':c.hex,'stroke-width':sel?3:2,opacity:used?.45:1}));
  g.appendChild(mk('rect',{x:16,y:y+7,width:17,height:18,rx:4,fill:c.hex,stroke:'#04120a','stroke-width':1,opacity:used?.4:1}));
  const tx=mk('text',{x:40,y:y+21,fill:used?'#4c7a60':'#dff7e8','font-size':'11.5','font-family':'monospace','font-weight':'bold'});
  tx.textContent=c.n;g.appendChild(tx);
  g.appendChild(mk('circle',{cx:132,cy:y+16,r:5.5,fill:c.hex,stroke:'#04120a','stroke-width':2}));
  g.addEventListener('click',()=>{if(PZ.solved)return;
   const at=PZ.slots.indexOf(c.id);
   if(at>=0){if(PZ.locked[at]){pzFeed('Ese cable estÃ¡ fijado por una pista.','bad');return;}PZ.slots[at]=null;PZ.sel=null;}
   else PZ.sel=PZ.sel===c.id?null:c.id;
   sfxBlip(520);renderPuzzle();});
  svg.appendChild(g);});
 PZ.slots.forEach((id,i)=>{
  const y=rowY(i)+16,c=id?pzCable(id):null;
  const g=mk('g',{style:'cursor:pointer'});
  g.appendChild(mk('circle',{cx:384,cy:y,r:16,fill:c?c.hex:'#0e1a13',stroke:PZ.locked[i]?'#7CFF6B':'#2f7a4d','stroke-width':PZ.locked[i]?3:2}));
  const tx=mk('text',{x:384,y:y+5,fill:c?(c.id==='negro'||c.id==='azul'||c.id==='violeta'?'#dff7e8':'#08120c'):'#8fd6ab','font-size':'13','font-family':'monospace','font-weight':'bold','text-anchor':'middle'});
  tx.textContent=String(i+1);g.appendChild(tx);
  if(PZ.locked[i]){const l=mk('text',{x:406,y:y+4,fill:'#7CFF6B','font-size':'9'});l.textContent='FIJO';g.appendChild(l);}
  g.addEventListener('click',()=>{if(PZ.solved)return;
   if(PZ.locked[i]){pzFeed('Bornetera fijada por una pista.','bad');return;}
   if(PZ.sel){const prev=PZ.slots.indexOf(PZ.sel);
    if(prev>=0&&!PZ.locked[prev])PZ.slots[prev]=null;
    PZ.slots[i]=PZ.sel;PZ.sel=null;sfxBlip(880);renderPuzzle();checkPuzzle();return;}
   if(PZ.slots[i]){PZ.slots[i]=null;sfxBlip(400);renderPuzzle();}});
  svg.appendChild(g);});
 $('pzStatus').textContent=`Cables conectados: ${PZ.slots.filter(Boolean).length} / 10`;
 $('pzPressFill').style.width=PZ.pressure+'%';$('pzPressTxt').textContent=Math.round(PZ.pressure)+'%';
 $('pzHints').textContent=PZ.hints;
 $('clueList').innerHTML=CLUES.map((c,i)=>`<div class="clue"><span class="n">${i+1}</span><span>${c}</span></div>`).join('');}
function checkPuzzle(){
 if(PZ.slots.some(s=>!s))return;
 let ok=0;for(let i=0;i<10;i++)if(PZ.slots[i]===SOLUTION[i])ok++;
 if(ok===10){PZ.solved=true;pzFeed('âœ… SECUENCIA CORRECTA â€” iniciando reactor 7...','ok');
  renderPuzzle();sfxBlip(1500);setTimeout(()=>{closePuzzle();plantOverload();},1300);return;}
 PZ.pressure=clamp(PZ.pressure+16,0,100);
 pzFeed(`âŒ Secuencia incorrecta: ${ok}/10 cables en su lugar. La presiÃ³n sube.`,'bad');
 sfxBlip(200);state.shake=Math.max(state.shake,.25);
 for(let i=0;i<8;i++)spark(FAC.panel.x+rand(-3,3),2.5+rand(-.5,.5),FAC.panel.z+.4,0xffd060,.3,.4,rand(-3,3),rand(1,4),rand(0,3),9);
 if(PZ.pressure>=100){PZ.pressure=40;state.hp-=22;
  pzFeed('ðŸ’¥ Â¡ReventÃ³ una vÃ¡lvula! âˆ’22 HP. La barra se purgÃ³: volvÃ© a empezar.','bad');
  explode(FAC.panel.x+rand(-3,3),2,FAC.panel.z+1,.55,{noSecond:true});
  for(let i=0;i<10;i++)if(!PZ.locked[i])PZ.slots[i]=null;}
 renderPuzzle();}
$('pzReset').onclick=()=>{if(PZ.solved)return;
 for(let i=0;i<10;i++)if(!PZ.locked[i])PZ.slots[i]=null;
 PZ.sel=null;pzFeed('Barra vaciada. Los cables fijados por pistas se mantienen.');renderPuzzle();};
$('pzHint').onclick=()=>{if(PZ.solved)return;
 if(PZ.hints<=0){pzFeed('No quedan pistas. UsÃ¡ el manual, operario.','bad');return;}
 const free=[];for(let i=0;i<10;i++)if(!PZ.locked[i]&&PZ.slots[i]!==SOLUTION[i])free.push(i);
 if(!free.length){pzFeed('Todo lo que queda ya estÃ¡ correcto.','ok');return;}
 const i=free[0],id=SOLUTION[i],prev=PZ.slots.indexOf(id);
 if(prev>=0)PZ.slots[prev]=null;
 PZ.slots[i]=id;PZ.locked[i]=true;PZ.hints--;PZ.sel=null;
 pzFeed(`ðŸ’¡ Pista aplicada: ${pzCable(id).n} va en la bornetera ${i+1}.`,'ok');
 sfxBlip(1100);renderPuzzle();checkPuzzle();};
$('pzClose').onclick=closePuzzle;

/* ============ MISION CALZOSKI helpers ============ */
function spawnCalCubes(){
 for(const c of CAL.cubes)scene.remove(c);
 CAL.cubes=[];CAL.placed=0;CAL.carry=null;CAL.gun=false;CAL.edit=null;CAL.gunCut=null;
 CAL.cache.visible=false;CAL.cacheMark.visible=false;}
function dropCarry(){if(!CAL.carry)return;
 CAL.carry.position.copy(CAL.carry.userData.home);CAL.carry=null;}
function calInteract(){
 const p=avatars[state.controlled].obj.position;
 if(!CAL.pc)return;
 if(Math.hypot(p.x-CAL.pc.x,p.z-CAL.pc.z)<2.5&&progress.phase===1&&!CAL.edit){
  CAL.edit={t:0,started:true};
  state.cutscene=true;
  $('cbarT').style.height='8vh';$('cbarB').style.height='8vh';
  objective('');
  banner('ðŸ’» EDITANDO EL CALZOSKI',1800,'#0d1a38','#3b7bff','#91c9ff');
  sfxBlip(820);
  return;}
 toast('ðŸ’» Acercate a la computadora para editar el video');
}
function placeCube(){
 const c=CAL.carry;CAL.carry=null;
 c.userData.placed=true;
 c.position.set(SET.x-1.5+CAL.placed*1.0,.28,SET.z);
 c.rotation.y=0;CAL.placed++;
 sfxBlip(880+CAL.placed*90);
 spark(c.position.x,.6,c.position.z,0xffffff,.4,.3,0,1.5,0,4);
 if(CAL.placed>=CAL.cubes.length)startRecording();
 else objective(`ArmÃ¡ el set: llevÃ¡ los cubos al marco ðŸŽ¥ (${CAL.placed}/4)`);}
function grabCalGun(){
 CAL.gun=true;CAL.cache.visible=false;CAL.cacheMark.visible=false;
 const av=avatars[state.controlled];av.owned[2]=true;setWeapon(2);
 toast('ðŸ”« Yael sacÃ³ la pistola oculta â€” Â¡a defenderse!');
 objective('Tiroteo: eliminÃ¡ a los policÃ­as ðŸ‘®');
 sfxBlip(1200);}
function startRecording(){
 progress.phase=2;CAL.rec={t:0};state.cutscene=true;
 $('rec').classList.remove('hidden');
 CAL.prevStation=Radio.station;
 if(!epicSynth&&!epicAudio&&Radio.station!==1)Radio.play(1);
 banner('ðŸŽ¬ GRABANDO â€” "CALZOSKI"',2000,'#3a0d1e','#ff3d7f','#ff9dc0');
 objective('ðŸŽ¬ Grabando el video CALZOSKI...');
 sfxBlip(1000);}
function endRecording(){
 state.cutscene=false;CAL.rec=null;
 $('rec').classList.add('hidden');
 if(!epicSynth&&!epicAudio&&CAL.prevStation>=0)Radio.play(CAL.prevStation);
 progress.phase=3;
 CAL.cache.visible=true;CAL.cacheMark.visible=true;
 CAL.gunCut={t:0,done:false};
 state.cutscene=true;
 $('cbarT').style.height='11vh';$('cbarB').style.height='11vh';
 toast('ðŸš¨ Â¡La cana llegÃ³ al set!');
 objective('');
 sfxAlarm();slowmo(.5,1200);
 banner('ðŸ”« ARMA OCULTA',2200,'#211c12','#ffb300','#ffe39a');}
function updateCalGunCut(dt){
 if(!CAL.gunCut)return;
 CAL.gunCut.t+=dt;
 const av=avatars[state.controlled];
 av.obj.position.set(CAL.cache.position.x+.9,0,CAL.cache.position.z+.55);
 av.yaw=Math.PI;av.obj.rotation.y=av.yaw;
 poseAvatar(av,dt,state.t,{move:0,armed:false,force:true,noBob:true});
 const cache=CAL.cache.position;
 const t=CAL.gunCut.t;
 camera.position.set(cache.x+Math.sin(t*.8)*2.1,1.45,cache.z+2.8-Math.sin(t*.35)*.5);
 camera.lookAt(cache.x,1.05,cache.z);
 if(t>.9&&t<2.6)CAL.cache.rotation.y+=dt*4;
 if(t>3.2&&!CAL.gunCut.done){
  CAL.gunCut.done=true;
  grabCalGun();
  setTimeout(()=>{
   if(progress.active==='my'){
    CAL.gunCut=null;state.cutscene=false;
    $('cbarT').style.height='0';$('cbarB').style.height='0';
    av.obj.position.set(SET.x,0,SET.z);
    av.yaw=Math.PI;av.obj.rotation.y=av.yaw;
    CAL.cache.visible=false;CAL.cacheMark.visible=false;
    spawnCalPolice();
    toast('âš”ï¸ Â¡DefendÃ© el set hasta el Ãºltimo policÃ­a!');
    objective('Tiroteo en el set: eliminÃ¡ a los policÃ­as ðŸ‘®');
   }
  },900);
 }
}
function spawnCalPolice(){
 for(const[x,z,ry]of[[-158,-74,Math.PI],[-142,-74,Math.PI]]){
  const c=makeCar(x,z,ry,'suv',0xffffff,true);CAL.cars.push(c);}
 const C={skin:0xd9a37c,shirt:0x1a3a8f,pants:0x1c1f26,hair:0x111111,shoe:0x111111};
 for(let i=0;i<6;i++){
  const n=makeNPC(C,-150+rand(-10,10),-78+rand(-5,5),{cop:true,hp:150,gun:true});
  n.ccd=3+i*.55;CAL.cops.push(n);}}
function cleanupCal(){
 dropCarry();
 for(const c of CAL.cubes)scene.remove(c);
 CAL.cubes=[];CAL.placed=0;CAL.gun=false;CAL.edit=null;CAL.gunCut=null;
 if(CAL.cache){CAL.cache.visible=false;CAL.cacheMark.visible=false;}
 for(const n of CAL.cops){const i=npcs.indexOf(n);if(i>=0)npcs.splice(i,1);scene.remove(n.av.obj);}
 for(const c of CAL.cars){const i=cars.indexOf(c);if(i>=0)cars.splice(i,1);scene.remove(c.mesh);}
 CAL.cops=[];CAL.cars=[];
 $('rec').classList.add('hidden');
 state.cutscene=false;CAL.rec=null;}

/* ============ MISIONES ============ */
let missionMarker=null,panelMarker=null,exitMarker=null,cut={t:0,fired:false,done:false},cine=null,alarmTimer=null;
function objective(t){const o=$('objective');if(!t){o.classList.add('hidden');return;}o.innerHTML=t;o.classList.remove('hidden');}
function placeMarker(){
 if(missionMarker){scene.remove(missionMarker);missionMarker=null;}
 if(state.mode!=='story')return;
 const m=nextMission();if(!m)return;
 missionMarker=sprite(TX.mark,m.pos[0],3.6,m.pos[1],1.1);}
function tryMission(){
 if(state.mode!=='story'){toast('ðŸŒ En juego libre no hay misiones â€” entrÃ¡ a Modo Historia');return;}
 if(progress.active){toast('ðŸ“‹ Ya tenÃ©s una misiÃ³n en curso');return;}
 const m=nextMission();if(!m){toast('ðŸ† Â¡Historia completada! Sos el rey de la ciudad');return;}
 const p=avatars[state.controlled].obj.position;
 if(Math.hypot(p.x-m.pos[0],p.z-m.pos[1])>7){toast('ðŸ“‹ AndÃ¡ al marcador â—: '+m.where);return;}
 startMission(m);}
function startMission(m){
 progress.active=m.id;progress.phase=1;progress.wi=0;progress.cops=[];progress.timer=0;progress.crate=false;progress.told=false;
 if(missionMarker){scene.remove(missionMarker);missionMarker=null;}
 banner(`ðŸ“‹ ${m.name.toUpperCase()}<br><span style="font-size:.6em">${m.desc}</span>`,4600,'#0d2a1a','#12b45c','#57ff9a');
 sfxBlip(880);
 if(m.id==='m0'){if(state.controlled!==0)setChar(0);resetPuzzle();enterPlant();
  objective('LlegÃ¡ a la barra de control ðŸ”§ y conectÃ¡ los 10 cables [E]');}
 else if(m.id==='my'){if(state.controlled!==1)setChar(1);
  spawnCalCubes();
  const av=avatars[state.controlled];
  av.obj.position.set(YH.x,0,YH.z+1.0);av.yaw=0;av.obj.rotation.y=0;
  state.py=0;state.vy=0;state.onGround=true;
  state.hp=state.hpMax=120;state.armor=50;
  objective('EntrÃ¡ a la PC de ediciÃ³n: presionÃ¡ [E] ðŸ’»');}
 else if(m.id==='m1'){if(state.controlled!==2)setChar(2);
  if(!avatars[2].owned[1])avatars[2].owned[1]=true;setWeapon(1);
  MILE=makeNPC({skin:0xf2cba0,shirt:0xff69b4,pants:0xf2cba0,hair:0xf5d76e,longHair:true,shoe:0x331122},MHOUSE.x+2,MHOUSE.z-5);
  MILE.marker=sprite(TX.heart,MILE.av.obj.position.x,2.6,MILE.av.obj.position.z,.8);
  MILE.stuckTotal=0;
  progress.wp=[[-100,86],[-86,86],[-86,52],[-52,52],[-44,44],[0,44],[24,50],[TIENDA.x,TIENDA.z-6]];
  objective('EscoltÃ¡ a Mile ðŸ’› hasta la tienda ðŸª');}
 else if(m.id==='m2'){crateObj=sprite(TX.crate,-206,1.1,-206,1.4);objective('EncontrÃ¡ el alijo ðŸ“¦ en el fondo del bosque');}
 else if(m.id==='m3')objective('RobÃ¡ una SUV del centro ðŸš™ y llevala al galpÃ³n ðŸ­');
 else if(m.id==='m4'){SHOPS.forEach(s=>{s.done=false;s.t=0;s.rv.visible=false;});objective('VisitÃ¡ los 3 comercios truchos ðŸ‘ŸðŸ“°ðŸ¥– (0/3)');}
 else if(m.id==='m5'){state.stars=5;progress.timer=60;objective('Â¡SobrevivÃ­ 60 segundos con 5 estrellas!');
  const C={skin:0xd9a37c,shirt:0x1a3a8f,pants:0x1c1f26,hair:0x111111,shoe:0x111111};
  for(let i=0;i<3;i++)progress.cops.push(makeNPC(C,rand(-20,20),rand(-20,20),{cop:true,hp:130,gun:true}));}}
function enterPlant(){
 const av=avatars[state.controlled];
 av.obj.position.set(PLANT.x,0,PLANT.z+12);av.yaw=Math.PI;av.obj.rotation.y=Math.PI;
 state.py=0;camYaw=Math.PI;
 if(panelMarker)scene.remove(panelMarker);
 panelMarker=sprite(TX.wrench,FAC.panel.x,3.6,FAC.panel.z+1.4,1.1);
 for(const w of FAC.workers){scene.remove(w.av.obj);const i=npcs.indexOf(w);if(i>=0)npcs.splice(i,1);}
 FAC.workers.length=0;
 const WP=[{skin:0xe0a97e,shirt:0xff9d00,pants:0x2c3440,hair:0x241a12,vest:0xffd400,helmet:0xffd400,shoe:0x3a3a3a},
  {skin:0xc98d63,shirt:0xff9d00,pants:0x2c3440,hair:0x111111,vest:0xffd400,helmet:0xff8800,shoe:0x3a3a3a},
  {skin:0xf2cba0,shirt:0x4a7fd8,pants:0x333a45,hair:0x5a3a1c,vest:0xffd400,helmet:0xffffff,shoe:0x3a3a3a}];
 for(let i=0;i<9;i++){const n=makeNPC(WP[i%3],PLANT.x+rand(-16,16),PLANT.z+rand(-10,10),{worker:true,hp:90});
  n.tx=PLANT.x+rand(-16,16);n.tz=PLANT.z+rand(-10,10);FAC.workers.push(n);}
 toast('â˜¢ Planta Nuclear Yeye â€” la barra de control estÃ¡ al fondo.');}
function exitPlantScene(){
 if(panelMarker){scene.remove(panelMarker);panelMarker=null;}
 if(exitMarker){scene.remove(exitMarker);exitMarker=null;}
 for(const w of FAC.workers){scene.remove(w.av.obj);const i=npcs.indexOf(w);if(i>=0)npcs.splice(i,1);}
 FAC.workers.length=0;$('alarm').style.opacity='0';
 if(alarmTimer){clearInterval(alarmTimer);alarmTimer=null;}}
function plantOverload(){
 progress.phase=2;progress.timer=40;
 playEpic();
 banner('â˜¢ FUSIÃ“N EN EL REACTOR 7<br><span style="font-size:.6em">Â¡El personal enloqueciÃ³! Â¡SALÃ DE AHÃ!</span>',4200,'#5b0e1e','#ae1f3a','#ff7c8e');
 objective('Â¡CORRÃ‰! LlegÃ¡ a la SALIDA ðŸšª');
 $('alarm').style.opacity='1';sfxAlarm();
 if(alarmTimer)clearInterval(alarmTimer);
 alarmTimer=setInterval(()=>{if(progress.active==='m0'&&progress.phase===2)sfxAlarm();else{clearInterval(alarmTimer);alarmTimer=null;}},1500);
 for(let i=0;i<FAC.workers.length;i++){const w=FAC.workers[i];
  if(i%3===2){w.flee=true;continue;}w.brawl=FAC.workers[(i+1)%FAC.workers.length];}
 if(exitMarker)scene.remove(exitMarker);
 exitMarker=sprite(TX.door,FAC.exit.x,3.4,FAC.exit.z-1.6,1.3);
 if(panelMarker){scene.remove(panelMarker);panelMarker=null;}
 for(let i=0;i<5;i++)setTimeout(()=>{if(progress.active==='m0'&&progress.phase===2)
  explode(PLANT.x+rand(-17,17),rand(1,4),PLANT.z+rand(-11,11),.75,{noSecond:true});},i*700);}
function startFinale(){
 progress.phase=3;exitPlantScene();
 const av=avatars[state.controlled];
 av.obj.position.set(160,0,90);av.yaw=0;av.obj.rotation.y=0;state.py=0;
 cine={t:0,boom:0,done:false};state.cutscene=true;
 $('cbarT').style.height='12vh';$('cbarB').style.height='12vh';
 objective('');slowmo(.55,2800);
 banner('â˜¢ MELTDOWN â€” MIRÃ EL HONGO',2800,'#5b2a0e','#ff8a1f','#ffd400');}
function updateFinale(dt){
 cine.t+=dt;
 const av=avatars[state.controlled],p=av.obj.position;
 p.z+=(cine.t<5.4?7.4:2.2)*dt;p.x=160+Math.sin(cine.t*.8)*1.2;
 av.yaw=0;av.obj.rotation.y=0;
 poseAvatar(av,dt,state.t,{move:1,armed:false,force:true,noBob:true});
 const times=[.4,1.1,1.9,2.7,3.5,4.3];
 while(cine.boom<times.length&&cine.t>times[cine.boom]){
  const k=cine.boom;
  if(k===3){startNuke(160,74);
   for(const[tx,tz]of[[132,58],[190,58]])explode(tx,14,tz,1.7,{noSecond:true});}
  else explode(160+rand(-12,12),rand(1,8),74+rand(-5,5),k===1?1.6:1.1,{noSecond:true});
  cine.boom++;}
 if(cine.t>1&&Math.random()<dt*10)fire(160+rand(-16,16),rand(1,10),74+rand(-8,8),rand(2.5,6),rand(.7,1.4),rand(1,5));
 if(Math.random()<dt*14)smoke(160+rand(-18,18),rand(3,14),74+rand(-9,9),0x2a2a2a,rand(4,8),rand(2.4,4),rand(1,3.5),-.4);
 if(Math.random()<dt*8)ember(160+rand(-16,16),rand(2,10),74+rand(-8,8),rand(.2,.5),rand(1.5,3),rand(-3,3),rand(2,6),rand(-3,3));
 const a=cine.t*.22;
 camera.position.lerp(tmpV.set(p.x+Math.sin(a)*3.4,2.5+Math.sin(cine.t*.7)*.4,p.z+7.8),Math.min(1,dt*3.2));
 camera.lookAt(p.x,1.5,p.z-1.5);
 camera.position.x+=rand(-1,1)*state.shake*.55;camera.position.y+=rand(-1,1)*state.shake*.55;
 state.fov=Math.max(state.fov,.5);
 if(cine.t>7.4&&!cine.done){cine.done=true;state.cutscene=false;cine=null;
  $('cbarT').style.height='0';$('cbarB').style.height='0';$('alarm').style.opacity='0';
  stopEpic();avatars[state.controlled].obj.position.set(160,0,112);completeMission();}}
function completeMission(){
 const m=STORY.find(x=>x.id===progress.active);if(!m)return;
 progress.done.push(m.id);progress.active=null;progress.phase=0;progress.told=false;
 state.money+=m.reward;state.stars=0;
 police.forEach(p=>scene.remove(p.mesh));police=[];
 if(crateObj){scene.remove(crateObj);crateObj=null;}
 if(MILE&&MILE.marker){scene.remove(MILE.marker);MILE.marker=null;}
 banner(`âœ… MISIÃ“N COMPLETADA<br>${m.name}<br><span style="font-size:.62em">+$${m.reward.toLocaleString('es-AR')}</span>`,5200,'#0e5b2e','#1fae52','#7CFF6B');
 objective('');sfxBlip(1400);autoSave(m.name);placeMarker();
 const nx=nextMission();
 if(nx)setTimeout(()=>toast('ðŸ“‹ Siguiente: '+nx.name+' â€” '+nx.where),5400);
 else setTimeout(()=>banner('ðŸ† Â¡HISTORIA COMPLETADA!<br><span style="font-size:.6em">Sos el Rey de Ciudad Yeye</span>',7000,'#5b3a0e','#ffb300','#ffd400'),5400);}
function spawnCops(n,x,z){const C={skin:0xd9a37c,shirt:0x1a3a8f,pants:0x1c1f26,hair:0x111111,shoe:0x111111};
 for(let i=0;i<n;i++)progress.cops.push(makeNPC(C,x+rand(-6,6),z+rand(-6,6),{cop:true,hp:120,gun:true}));}
function updateMission(dt){
 if(state.mode!=='story'){$('hintM').classList.add('hidden');return;}
 if(!progress.active){
  const m=nextMission();if(!m){$('hintM').classList.add('hidden');return;}
  const p=avatars[state.controlled].obj.position,d=Math.hypot(p.x-m.pos[0],p.z-m.pos[1]);
  if(d<30&&!progress.told){progress.told=true;toast('â— '+m.name+' â€” '+m.where);}
  $('hintM').classList.toggle('hidden',d>=7);
  if(d<7)$('hintM').textContent=`Presiona [M] â€” ${m.name}`;
  if(missionMarker){missionMarker.position.y=3.6+Math.sin(state.t*3)*.22;
   missionMarker.visible=camera.position.distanceTo(missionMarker.position)<CULL;}
  return;}
 $('hintM').classList.add('hidden');
 const id=progress.active,p=avatars[state.controlled].obj.position;
 if(id==='m0'){
  if(progress.phase===1){
   const d=Math.hypot(p.x-FAC.panel.x,p.z-FAC.panel.z);
   objective(d<5?'ApretÃ¡ [E] para abrir la barra de 10 cables ðŸ”§':'LlegÃ¡ a la barra de control ðŸ”§ al fondo del reactor');
   $('hintG').classList.toggle('hidden',d>=5);
   if(d<5)$('hintG').textContent='Presiona [E] â€” Barra de control';
   if(panelMarker)panelMarker.position.y=3.6+Math.sin(state.t*3)*.2;
   return;}
  $('hintG').classList.add('hidden');
  if(progress.phase===2){
   progress.timer-=dt;objective(`Â¡ESCAPÃ DEL REACTOR! ðŸšª ${Math.max(0,Math.ceil(progress.timer))}s`);
   if(Math.random()<dt*1.6){const bx=PLANT.x+rand(-19,19),bz=PLANT.z+rand(-13,13);
    explode(bx,rand(1,5),bz,.6,{noSecond:true});if(Math.hypot(p.x-bx,p.z-bz)<5)state.hp-=9;}
   if(exitMarker)exitMarker.position.y=3.4+Math.sin(state.t*4)*.25;
   if(Math.hypot(p.x-FAC.exit.x,p.z-FAC.exit.z)<3.4){startFinale();return;}
   if(progress.timer<=0)state.hp-=30*dt;
   return;}
  if(progress.phase===3){updateFinale(dt);return;}}
 if(id==='my'){
  if(progress.phase===1){
    if(CAL.edit&&CAL.edit.started){
     CAL.edit.t+=dt;
     const yael=avatars[state.controlled];
     yael.obj.position.set(CAL.pc.x,0,CAL.pc.z);
     yael.yaw=Math.PI;yael.obj.rotation.y=yael.yaw;
     poseAvatar(yael,dt,state.t,{move:0,force:true,noBob:true});
     const t=CAL.edit.t;
     camera.position.set(CAL.pc.x+2.2*Math.sin(t*.8),1.85,CAL.pc.z+2.4);
     camera.lookAt(CAL.pc.x,1.35,CAL.pc.z-.15);
     $('hintG').classList.add('hidden');
     objective(`Editando el video CALZOSKI: ${Math.ceil(clamp(5-CAL.edit.t,0,5))}s`);
     if(t>5){CAL.edit=null;state.cutscene=false;$('cbarT').style.height='0';$('cbarB').style.height='0';
      const av=avatars[state.controlled];av.obj.position.set(SET.x,0,SET.z-3.2);av.yaw=0;av.obj.rotation.y=0;
      startRecording();}
    }else{
     const d=Math.hypot(p.x-CAL.pc.x,p.z-CAL.pc.z);
     $('hintG').classList.toggle('hidden',d>=2.5);
     $('hintG').textContent='Presiona [E] â€” editar el video en la PC';
     objective('EntrÃ¡ a la casa y editÃ¡ el video en la PC ðŸ’»');
    }
   return;}
  $('hintG').classList.add('hidden');
  if(progress.phase===2){
   CAL.rec.t+=dt;
   const t=CAL.rec.t;
   $('recTime').textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
   const yael=avatars[1];
   yael.obj.position.set(SET.x,0,SET.z);yael.yaw=Math.PI;yael.obj.rotation.y=Math.PI;
   poseAvatar(yael,dt,state.t,{dance:true,move:0,force:true,noBob:true});
   const a=t*.75;
   camera.position.set(SET.x+Math.sin(a)*5.6,2.2+Math.sin(t*1.3)*.25,SET.z+Math.cos(a)*5.6);
   camera.lookAt(SET.x,1.25,SET.z);
   if(CAL.recLight)CAL.recLight.material.emissiveIntensity=1+Math.sin(t*10)*1.4;
   if(Math.random()<dt*6)spark(SET.x+rand(-2,2),rand(1,2.4),SET.z+rand(-2,2),0xff9dc0,.2,.4,rand(-1,1),rand(.5,2),rand(-1,1),3);
   if(t>4.8)endRecording();
   return;}
  if(progress.phase===3){
   if(CAL.gunCut){updateCalGunCut(dt);return;}
   if(!CAL.gun){
    $('hintG').classList.add('hidden');
    objective('Preparando la pistola oculta ðŸ”«');
   }else{
    $('hintG').classList.add('hidden');
    const alive=CAL.cops.filter(c=>!c.dead).length;
    objective(`Tiroteo en el set: quedan ${alive} policÃ­as ðŸ‘®`);
    if(alive===0){completeMission();return;}}
   return;}}
 if(id==='m1'){
  if(progress.phase===1&&MILE){
   const dp=Math.hypot(p.x-MILE.av.obj.position.x,p.z-MILE.av.obj.position.z);
   if(dp>26){const s=validSpawn(p.x,p.z);
    if(s){MILE.av.obj.position.set(s[0],0,s[1]);MILE.stuckTotal=0;toast('ðŸ’› Mile te alcanzÃ³ por otro camino');}}
   const wp=progress.wp[progress.wi];
   const wait=dp>17;
   if(!wait){
    const before=MILE.av.obj.position.clone();
    const arrived=stepToward(MILE,wp[0],wp[1],2.4,dt);
    const gained=Math.hypot(MILE.av.obj.position.x-before.x,MILE.av.obj.position.z-before.z);
    if(gained<.004)MILE.stuckTotal=(MILE.stuckTotal||0)+dt;else MILE.stuckTotal=Math.max(0,(MILE.stuckTotal||0)-dt*2);
    if(arrived||MILE.stuckTotal>3.2){
     MILE.stuckTotal=0;progress.wi++;
     if(progress.wi>=progress.wp.length){progress.phase=2;toast('ðŸš¨ Â¡EMBOSCADA! La policÃ­a apareciÃ³ en la tienda');
      slowmo(.45,1400);makeCar(TIENDA.x+14,TIENDA.z+8,Math.PI,'suv',0xffffff,true);
      spawnCops(3,TIENDA.x,TIENDA.z+8);state.stars=clamp(state.stars+2,0,5);objective('Â¡EliminÃ¡ a los policÃ­as! ðŸ‘®');}}}
   poseAvatar(MILE.av,dt,state.t,{move:wait?0:.75});
   if(MILE.marker)MILE.marker.position.set(MILE.av.obj.position.x,2.6+Math.sin(state.t*3)*.15,MILE.av.obj.position.z);
   objective(wait?'Mile te espera â€” no te alejes ðŸ’›':'EscoltÃ¡ a Mile ðŸ’› hasta la tienda ðŸª');return;}
  if(progress.phase===2){if(progress.cops.every(c=>c.dead)){progress.phase=3;state.cutscene=true;
    cut={t:0,fired:false,done:false};slowmo(.35,2200);$('cbarT').style.height='11vh';$('cbarB').style.height='11vh';objective('');}return;}
  if(progress.phase===3){updateCut(dt);return;}}
 if(id==='m2'){
  if(!progress.crate){if(crateObj){crateObj.position.y=1.1+Math.sin(state.t*2.5)*.2;
    crateObj.visible=camera.position.distanceTo(crateObj.position)<CULL;}
   const d=Math.hypot(p.x+206,p.z+206);objective(`EncontrÃ¡ el alijo ðŸ“¦ â€” ${Math.round(d)} m`);
   if(d<2.5){progress.crate=true;scene.remove(crateObj);crateObj=null;state.money+=1200;
    toast('ðŸ“¦ Â¡Alijo encontrado! +$1,200');sfxBlip(1500);progress.phase=2;spawnCops(3,-196,-196);
    state.stars=clamp(state.stars+2,0,5);objective('Â¡Te encontraron! EliminÃ¡ a los polis ðŸ‘®');}}
  else if(progress.cops.every(c=>c.dead))completeMission();
  return;}
 if(id==='m3'){const inSuv=state.inCar&&state.inCar.kind==='suv';
  const d=Math.hypot(p.x-DEPOT.x,p.z-DEPOT.z);
  if(inSuv&&d<12){completeMission();return;}
  objective(inSuv?`LlevÃ¡ la SUV al galpÃ³n ðŸ­ â€” ${Math.round(d)} m`:'RobÃ¡ una SUV del centro ðŸš™ (tecla E)');return;}
 if(id==='m4'){
  if(progress.phase===1){const n=SHOPS.filter(s=>s.done).length;
   objective(`VisitÃ¡ los comercios truchos ðŸ‘ŸðŸ“°ðŸ¥– (${n}/3)`);
   if(n>=3){progress.phase=2;spawnCops(2,-40,-30);state.stars=clamp(state.stars+2,0,5);
    toast('ðŸš¨ Los dueÃ±os llamaron a la cana');objective('Â¡Sacate a los polis de encima! ðŸ‘®');}}
  else if(progress.cops.every(c=>c.dead))completeMission();
  return;}
 if(id==='m5'){progress.timer-=dt;state.stars=5;
  objective(`ðŸ‘‘ SobrevivÃ­: ${Math.max(0,Math.ceil(progress.timer))}s`);
  if(progress.timer<=0){completeMission();return;}
  if(progress.cops.filter(c=>!c.dead).length<2&&Math.random()<dt*.6)spawnCops(1,p.x+rand(-25,25),p.z+rand(-25,25));}}
function updateCut(dt){
 cut.t+=dt;const mp=MILE.av.obj.position;
 if(cut.t<2.2)camera.position.lerp(tmpV2.set(mp.x+2.4,1.7,mp.z+3.4),Math.min(1,dt*2.2));
 else{if(!cut.fired){cut.fired=true;
   for(let i=0;i<7;i++){const a=new THREE.Vector3(mp.x+rand(6,12),1.4,mp.z+rand(4,10));
    const b=mp.clone().add(new THREE.Vector3(rand(-.3,.3),1+rand(-.3,.3),rand(-.3,.3)));tracer(a,b);bloodFx(b);}
   sfxShot();setTimeout(sfxShot,90);setTimeout(sfxShot,180);state.shake=.6;MILE.dead=true;MILE.t=0;
   if(MILE.marker){scene.remove(MILE.marker);MILE.marker=null;}
   banner('ðŸ’” BALACEARON A MILE...',4200,'#5b0e1e','#ae1f3a','#ff7c8e');}
  const a=(cut.t-2.2)*.55;camera.position.set(mp.x+Math.sin(a)*4.2,1.4+(cut.t-2.2)*.14,mp.z+Math.cos(a)*4.2);}
 camera.lookAt(mp.x,.7,mp.z);MILE.av.obj.visible=true;poseAvatar(MILE.av,dt,state.t,{dead:MILE.dead,force:true});
 if(cut.t>5&&!cut.done){cut.done=true;toast('ðŸ“‹ Vitax: "Â¡NOOO! Â¡MILE!"');
  setTimeout(()=>toast('ðŸ“‹ Vitax: "Esto reciÃ©n empieza..."'),1500);
  state.cutscene=false;$('cbarT').style.height='0';$('cbarB').style.height='0';
  merge([box(.16,1,.16,mp.x,.5,mp.z),box(.6,.14,.16,mp.x,.72,mp.z)],M.wood,false);completeMission();}}

/* ============ TIENDAS ============ */
function nearShop(){const p=camTarget();if(inPlant(p.x,p.z))return null;
 if(Math.hypot(p.x-ARMORY.x,p.z-ARMORY.z)<5)return 'gun';
 if(Math.hypot(p.x-STORE.x,p.z-STORE.z)<5)return 'goods';return null;}
function toggleShop(){if(shopOpen){closeShop();return;}
 const w=nearShop();if(!w){toast('ðŸ›’ Acercate a la ArmerÃ­a ðŸ”« o al AlmacÃ©n ðŸ›’');return;}openShop(w);}
function openShop(which){shopOpen=which;
 $('shopTitle').textContent=which==='gun'?`ðŸ”« ARMERÃA Â· ${PJ[state.controlled]}`:'ðŸ›’ ALMACÃ‰N 24H';
 const c=$('shopItems');c.innerHTML='';const o=owned();
 if(which==='gun')WEAPONS.forEach((w,i)=>{const b=document.createElement('button');
  b.className=o[i]?'own':'';b.innerHTML=`<span>${w.n}</span><span>${o[i]?'âœ“ TUYA':(w.price?'$'+w.price:'gratis')}</span>`;
  b.onclick=()=>{if(o[i]){setWeapon(i);toast('âœ… Equipaste '+w.n);closeShop();return;}
   if(w.price&&state.money<w.price){toast('âŒ Te falta plata');return;}
   state.money-=w.price;o[i]=true;setWeapon(i);toast('âœ… Compraste '+w.n);sfxBlip(950);openShop('gun');};
  c.appendChild(b);});
 else GOODS.forEach((g,i)=>{const b=document.createElement('button');
  b.innerHTML=`<span>${g.n}</span><span>$${g.price}</span>`;
  b.onclick=()=>{if(state.money<g.price){toast('âŒ Te falta plata');return;}
   state.money-=g.price;
   if(i===0){state.mates++;toast(`ðŸ§‰ +1 mate (${state.mates}/10)`);if(state.mates>=10)supreme();}
   if(i===1){state.armor=clamp(state.armor+50,0,100);toast('ðŸ¦º +50 armadura');}
   if(i===2){state.hp=state.hpMax;toast('â¤ï¸ Vida llena');}
   sfxBlip(900);openShop('goods');};
  c.appendChild(b);});
 $('shopUI').classList.remove('hidden');}
function closeShop(){shopOpen=null;$('shopUI').classList.add('hidden');}
$('shopX').onclick=closeShop;

/* ============ PLAYER ============ */
function playerControl(dt){
 if(state.cutscene||puzzleOpen())return;
 const av=avatars[state.controlled];if(!av)return;
 av.shootT=Math.max(0,(av.shootT||0)-dt);state.aim=fireHeld;
 if(state.inCar){
  if(CAL.carry)dropCarry();
  av.obj.visible=false;const c=state.inCar;c.ai=false;
  const thr=(keys.KeyW?1:0)+(isMobile?-joyVec.y:0)-(keys.KeyS?1:0);
  const str=(keys.KeyD?1:0)-(keys.KeyA?1:0)+(isMobile?joyVec.x:0);
  const max=(c.kind==='suv'?24:c.kind==='sedan'?26:19)*(state.mateOn?1.3:1);
  c.speed=clamp(c.speed+thr*14*dt,-8,max);c.speed*=1-dt*.6;
  c.heading+=str*dt*clamp(Math.abs(c.speed)*.14,0,1.4)*Math.sign(c.speed||1);
  c.mesh.position.x+=Math.sin(c.heading)*c.speed*dt;c.mesh.position.z+=Math.cos(c.heading)*c.speed*dt;
  c.mesh.rotation.y=c.heading;for(const w of c.wheels)w.rotation.x+=c.speed*dt*2.2;
  carCollide(c);state.moveAmt=0;c.smokeT-=dt;
  if(c.kind==='beater'&&Math.abs(c.speed)>8&&c.smokeT<=0){c.smokeT=.25;
   smoke(c.mesh.position.x-Math.sin(c.heading)*2.4,.5,c.mesh.position.z-Math.cos(c.heading)*2.4,0x777777,.6,1,1,-.3);}
  if(Math.abs(c.speed)>13&&Math.abs(str)>.4&&c.smokeT<=0){c.smokeT=.06;
   for(const s of[-1,1])smoke(c.mesh.position.x-Math.sin(c.heading)*1.4+s*Math.cos(c.heading),.2,
    c.mesh.position.z-Math.cos(c.heading)*1.4-s*Math.sin(c.heading),0xcfcfcf,.7,.8,.6,-.2);}
  for(const n of npcs){if(!n.dead&&Math.hypot(n.av.obj.position.x-c.mesh.position.x,n.av.obj.position.z-c.mesh.position.z)<1.9&&Math.abs(c.speed)>6){
   n.dead=true;n.t=0;if(!n.worker){state.stars=clamp(state.stars+1,0,5);state.money+=100;state.wantedDecay=0;}
   bloodFx(n.av.obj.position.clone().add(new THREE.Vector3(0,1,0)));state.shake=.4;toast('ðŸ’€ atropellado +$100');}}
  return;}
 av.obj.visible=true;
 let mx=(keys.KeyD?1:0)-(keys.KeyA?1:0),mz=(keys.KeyW?1:0)-(keys.KeyS?1:0);
 if(isMobile){mx=joyVec.x;mz=-joyVec.y;}
 const mv=Math.hypot(mx,mz);state.moveAmt=Math.min(mv,1)*(CAL.carry?.85:1);
 if(jumpQ&&state.onGround){state.vy=6.6;state.onGround=false;
  for(let i=0;i<4;i++)smoke(av.obj.position.x+rand(-.3,.3),.1,av.obj.position.z+rand(-.3,.3),0xb9a888,.4,.45,.6,-.2);}
 jumpQ=false;state.vy-=20*dt;state.py+=state.vy*dt;
 if(state.py<=0){if(!state.onGround&&state.vy<-4){
   for(let i=0;i<7;i++)smoke(av.obj.position.x+rand(-.4,.4),.1,av.obj.position.z+rand(-.4,.4),0xb9a888,.55,.55,.5,-.2);
   state.shake=Math.max(state.shake,.12);}
  state.py=0;state.vy=0;state.onGround=true;}
 const running=!!((keys.ShiftLeft||keys.ShiftRight||state.runToggle)&&mv>.1&&!CAL.carry);state.running=running;if(running)state.fov=Math.max(state.fov,.7);
 const sp=4.7*(running?1.75:1)*(state.mateOn?1.4:1)*(world.wet>.5?.94:1)*(CAL.carry?.85:1);
 const fx=-Math.sin(camYaw),fz=-Math.cos(camYaw),rx=Math.cos(camYaw),rz=-Math.sin(camYaw);
 if(mv>.01){
  const dx=(rx*mx+fx*mz)/mv,dz=(rz*mx+fz*mz)/mv;
  av.obj.position.x+=dx*sp*dt*Math.min(mv,1);av.obj.position.z+=dz*sp*dt*Math.min(mv,1);
  const want=Math.atan2(dx,dz);let diff=want-av.yaw;
  while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
  av.yaw+=diff*Math.min(1,dt*10);av.obj.rotation.y=av.yaw;
  state.stepT-=dt;
  if(state.stepT<=0&&state.onGround){state.stepT=running?.18:.28;
   const f=inForest(av.obj.position.x,av.obj.position.z);
   if(world.wet>.4){ringFx(av.obj.position.x,.06,av.obj.position.z,.8,.3);
    smoke(av.obj.position.x,.08,av.obj.position.z,0x9fb4c4,.25,.3,.5,-.2);}
   else smoke(av.obj.position.x-Math.sin(av.yaw)*.3,.08,av.obj.position.z-Math.cos(av.yaw)*.3,f?0x5d7a44:0xaa9a80,.3,.35,.4,-.1);}}
 const[px,pz]=collide(av.obj.position.x,av.obj.position.z,.45);
 av.obj.position.x=px;av.obj.position.z=pz;
 poseAvatar(av,dt,state.t,{move:mv*(running?1.3:1),armed:state.weapon>0,aim:state.aim,noBob:true,force:inPlant(px,pz)});
 av.obj.position.y=state.py;
 if(fireHeld&&!shopOpen)attack();}
function tryCar(){if(state.cutscene)return;
 if(inPlant(camTarget().x,camTarget().z))return;
 if(state.inCar){const c=state.inCar;state.inCar=null;const av=avatars[state.controlled];
  av.obj.position.set(c.mesh.position.x+2.4,0,c.mesh.position.z);state.py=0;av.obj.visible=true;return;}
 let best=null,bd=3.8;
 for(const c of cars){if(c.dead||!c.mesh.visible)continue;
  const d=Math.hypot(c.mesh.position.x-camTarget().x,c.mesh.position.z-camTarget().z);if(d<bd){bd=d;best=c;}}
 if(best){state.inCar=best;best.ai=false;
  toast('ðŸš— '+({beater:'Chatarra oxidada',suv:'SUV moderna',sedan:'SedÃ¡n premium'}[best.kind]));
  if(best.isPolice){state.stars=5;toast('ðŸš” Â¡Robaste un patrullero! 5â˜…');}}}
function updateHUD(){
 $('money').textContent='$'+String(clamp(state.money|0,0,999999)).padStart(6,'0');
 let s='';for(let i=0;i<5;i++)s+=`<span class="${i<Math.round(state.stars)?'':'off'}">â˜…</span>`;
 $('stars').innerHTML=s;$('mateHud').textContent=`ðŸ§‰ ${state.mates}/10`;
 $('hp').style.width=clamp(state.hp/state.hpMax*100,0,100)+'%';
 $('ar').style.width=clamp(state.armor,0,100)+'%';
 let med=0,cull=0;for(const n of npcs){if(n.av.lod===1)med++;else if(n.av.lod===2)cull++;}
 $('lodChip').textContent=`LOD ${med}â—† ${cull}âœ•`;
 let near=false;
 if(!state.inCar&&!inPlant(camTarget().x,camTarget().z))for(const c of cars){if(c.dead)continue;
  if(Math.hypot(c.mesh.position.x-camTarget().x,c.mesh.position.z-camTarget().z)<3.8){near=true;break;}}
 $('hintE').classList.toggle('hidden',!(near||state.inCar));
 $('hintE').textContent=state.inCar?'Presiona [E] para bajar del auto':'Presiona [E] para subir al auto';
 if(progress.active!=='my'&&!(progress.active==='m0'&&progress.phase===1))
  $('hintG').classList.toggle('hidden',!nearShop()||!!shopOpen);}
function checkDeath(){if(state.hp<=0){
 state.inv=3.5;
 if(NET.lastHit&&performance.now()-NET.lastHit.t<9000){netSend({t:'killed',by:NET.lastHit.id});chatSys('â˜  Te eliminÃ³ '+NET.lastHit.name);toast('â˜  Te eliminÃ³ '+NET.lastHit.name);NET.lastHit=null;}
 state.hp=state.hpMax=100;state.armor=0;state.stars=0;state.money=Math.max(0,state.money-200);
 const av=avatars[state.controlled];
 if(progress.active==='m0'){exitPlantScene();stopEpic();av.obj.position.set(160,0,66);}
 else if(progress.active==='my'){cleanupCal();av.obj.position.set(YH.x,0,YH.z+1);}
 else av.obj.position.set(6,0,-6);
 state.py=0;state.cutscene=false;cine=null;CAL.rec=null;$('rec').classList.add('hidden');
 $('cbarT').style.height='0';$('cbarB').style.height='0';$('alarm').style.opacity='0';
 if(state.inCar){state.inCar=null;av.obj.visible=true;}
 police.forEach(p=>scene.remove(p.mesh));police=[];
 if(progress.active){progress.active=null;progress.phase=0;placeMarker();toast('âŒ MisiÃ³n fallida â€” reintentÃ¡ en el marcador â—');}
 toast('ðŸ¥ Te llevaron al hospital... -$200');}}

/* ============ MAPA ============ */
/* ============ MAPA estilo GTA + GPS ============ */
const ROAD_LIST=[];
(function(){const add=(x,z,w,l,v,t)=>ROAD_LIST.push({x,z,hx:v?w/2:l/2,hz:v?l/2:w/2,t});
 for(const[x,z,w,l,v]of[[44,0,13,480,1],[-44,0,13,480,1],[0,44,480,13,0],[0,-44,480,13,0]])add(x,z,w,l,v,'main');
 for(const x of[86,128,170,212,-86,-128,-170,-212])add(x,-145,8,190,1,'main');
 for(const z of[-86,-128,-170,-212])add(145,z,190,8,0,'main');
 for(const z of[86,128,170,212])add(-145,z,7,190,0,'dirt');
 for(const x of[-86,-128,-170])add(x,145,7,190,1,'dirt');
 for(const z of[96,150,204])add(145,z,9,190,0,'gray');
 for(const x of[96,150,204])add(x,145,9,190,1,'gray');})();
const MAP_LABELS=[['SECTOR NORTE',0,-150],['SECTOR SUDOESTE',-150,150],['SECTOR SUDESTE',150,150],['BOSQUE',-190,-190],['PLAZA',0,-26]];
const MAPUI={hover:null};
let MAPCAN=null;
function buildMapCanvas(){
 const S=1536,k=S/480,W=x=>(x+240)*k;
 const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');
 g.fillStyle='#98a693';g.fillRect(0,0,S,S);
 // manchas de terreno
 for(let i=0;i<170;i++){g.globalAlpha=.13;g.fillStyle=i%2?'#8a9d86':'#a6b1a0';g.beginPath();g.arc(W(rand(-240,240)),W(rand(-240,240)),rand(5,22)*k,0,7);g.fill();}
 g.globalAlpha=1;
 // sectores
 g.fillStyle='#a49f92';g.fillRect(W(-245),W(50),W(190),W(190));
 g.fillStyle='#a7aaac';g.fillRect(W(55),W(50),W(190),W(190));
 g.fillStyle='#a8aba6';g.fillRect(W(-245),W(-245),W(490),W(190));
 g.fillStyle='#7c9477';g.fillRect(W(-244),W(-244),W(106),W(106));
 g.fillStyle='#6a8566';for(let i=0;i<260;i++){g.beginPath();g.arc(W(rand(-240,-140)),W(rand(-240,-140)),2.6,0,7);g.fill();}
 g.fillStyle='#8aa886';g.beginPath();g.arc(W(0),W(0),40*k,0,7);g.fill();
 g.strokeStyle='#b7c4b0';g.lineWidth=3*k;g.beginPath();g.arc(W(0),W(0),12*k,0,7);g.stroke();
 // calles: halo + asfalto
 const halo=r=>{g.fillRect(W(r.x-r.hx-.9),W(r.z-r.hz-.9),(r.hx*2+1.8)*k,(r.hz*2+1.8)*k);};
 const fill=r=>{g.fillRect(W(r.x-r.hx),W(r.z-r.hz),r.hx*2*k,r.hz*2*k);};
 g.fillStyle='rgba(238,240,235,.30)';for(const r of ROAD_LIST)halo(r);
 for(const t of['dirt','gray','main']){g.fillStyle=t==='main'?'#17181a':t==='gray'?'#2b2d31':'#46423b';for(const r of ROAD_LIST)if(r.t===t)fill(r);}
 // edificios
 for(const b of AABB){if(inPlant(b.x,b.z))continue;
  g.fillStyle='#b7bab4';g.fillRect(W(b.x-b.hx),W(b.z-b.hz),b.hx*2*k,b.hz*2*k);
  g.strokeStyle='rgba(70,76,72,.55)';g.lineWidth=.9;g.strokeRect(W(b.x-b.hx),W(b.z-b.hz),b.hx*2*k,b.hz*2*k);}
 MAPCAN=c;}

/* ---------- GPS ---------- */
const GPS={dest:null,path:[],len:0,t:0,grid:null,mesh:null,beam:null,ring:null};
const GC=3,GN=160,GO=-240;
function buildGpsGrid(){const cost=new Float32Array(GN*GN);
 for(let j=0;j<GN;j++)for(let i=0;i<GN;i++){const x=GO+(i+.5)*GC,z=GO+(j+.5)*GC;let c=2.8;
  if(Math.abs(x)>236||Math.abs(z)>236||inPlant(x,z))c=0;
  else{if(inForest(x,z))c=4.5;
   for(const r of ROAD_LIST)if(Math.abs(x-r.x)<=r.hx+.8&&Math.abs(z-r.z)<=r.hz+.8)c=Math.min(c,r.t==='main'?1:1.15);
   if(blocked(x,z,1.1))c=0;}
  cost[j*GN+i]=c;}
 GPS.grid=cost;}
function gpsRoute(sx,sz,tx,tz){
 if(!GPS.grid)buildGpsGrid();
 const G=GPS.grid,N=GN*GN;
 const cell=(x,z)=>{const i=clamp((x-GO)/GC|0,0,GN-1),j=clamp((z-GO)/GC|0,0,GN-1);
  if(G[j*GN+i]>0)return j*GN+i;
  for(let r=1;r<14;r++){let best=-1,bd=1e9;
   for(let b=-r;b<=r;b++)for(let a=-r;a<=r;a++){if(Math.max(Math.abs(a),Math.abs(b))!==r)continue;
    const ii=i+a,jj=j+b;if(ii<0||jj<0||ii>=GN||jj>=GN)continue;
    if(G[jj*GN+ii]>0){const d=a*a+b*b;if(d<bd){bd=d;best=jj*GN+ii;}}}
   if(best>=0)return best;}
  return -1;};
 const st=cell(sx,sz),t=cell(tx,tz);if(st<0||t<0)return null;
 const g=new Float32Array(N).fill(1e9),from=new Int32Array(N).fill(-1),done=new Uint8Array(N);
 const hf=[],hi=[];
 const push=(f,i)=>{let n=hf.length;hf.push(f);hi.push(i);while(n>0){const q=(n-1)>>1;if(hf[q]<=hf[n])break;
  [hf[q],hf[n]]=[hf[n],hf[q]];[hi[q],hi[n]]=[hi[n],hi[q]];n=q;}};
 const pop=()=>{const r=hi[0],lf=hf.pop(),li=hi.pop();
  if(hf.length){hf[0]=lf;hi[0]=li;let n=0;for(;;){const l=n*2+1,rr=l+1;let m=n;
   if(l<hf.length&&hf[l]<hf[m])m=l;if(rr<hf.length&&hf[rr]<hf[m])m=rr;if(m===n)break;
   [hf[m],hf[n]]=[hf[n],hf[m]];[hi[m],hi[n]]=[hi[n],hi[m]];n=m;}}
  return r;};
 const ti=t%GN,tj=(t/GN)|0;
 const H=i=>{const a=Math.abs(i%GN-ti),b=Math.abs(((i/GN)|0)-tj);return Math.max(a,b)+.414*Math.min(a,b);};
 g[st]=0;push(H(st),st);
 const D=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];
 let found=false;
 while(hf.length){const u=pop();if(done[u])continue;done[u]=1;if(u===t){found=true;break;}
  const ui=u%GN,uj=(u/GN)|0;
  for(const[dx,dz,sc]of D){const ni=ui+dx,nj=uj+dz;if(ni<0||nj<0||ni>=GN||nj>=GN)continue;
   const n=nj*GN+ni,cn=G[n];if(cn<=0||done[n])continue;
   if(dx&&dz&&(G[uj*GN+ni]<=0||G[nj*GN+ui]<=0))continue;
   const ng=g[u]+sc*(cn+G[u])/2;if(ng<g[n]){g[n]=ng;from[n]=u;push(ng+H(n),n);}}}
 if(!found)return null;
 let pts=[];for(let u=t;u!==-1;u=from[u])pts.push({x:GO+(u%GN+.5)*GC,z:GO+(((u/GN)|0)+.5)*GC});
 pts.reverse();pts[0]={x:sx,z:sz};pts.push({x:tx,z:tz});
 const out=[pts[0]];
 for(let i=1;i<pts.length-1;i++){const a=out[out.length-1],b=pts[i],c=pts[i+1];
  if(Math.abs((b.x-a.x)*(c.z-b.z)-(b.z-a.z)*(c.x-b.x))>.01)out.push(b);}
 out.push(pts[pts.length-1]);
 if(out.length<3)return out;
 const sm=[out[0]];
 for(let i=0;i<out.length-1;i++){const a=out[i],b=out[i+1];
  sm.push({x:a.x*.75+b.x*.25,z:a.z*.75+b.z*.25},{x:a.x*.25+b.x*.75,z:a.z*.25+b.z*.75});}
 sm.push(out[out.length-1]);return sm;}
function gpsMeshClear(){for(const k of['mesh','beam','ring']){if(GPS[k]){scene.remove(GPS[k]);GPS[k].geometry?.dispose();GPS[k]=null;}}}
function gpsBuildRibbon(){
 if(GPS.mesh){scene.remove(GPS.mesh);GPS.mesh.geometry.dispose();GPS.mesh=null;}
 const pts=GPS.path;if(!pts||pts.length<2)return;
 const pos=[],w=.75,y=.3;
 for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,nx=-dz/l*w,nz=dx/l*w;
  pos.push(a.x+nx,y,a.z+nz, a.x-nx,y,a.z-nz, b.x+nx,y,b.z+nz, b.x+nx,y,b.z+nz, a.x-nx,y,a.z-nz, b.x-nx,y,b.z-nz);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));
 const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0xb05cff,transparent:true,opacity:.85,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
 m.frustumCulled=false;m.renderOrder=3;scene.add(m);GPS.mesh=m;}
function gpsSet(x,z){
 x=clamp(x,-236,236);z=clamp(z,-236,236);
 gpsMeshClear();GPS.dest={x,z};GPS.t=0;GPS.path=[];
 const beam=new THREE.Mesh(new THREE.CylinderGeometry(.55,.55,90,12,1,true),
  new THREE.MeshBasicMaterial({color:0xb05cff,transparent:true,opacity:.38,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,side:THREE.DoubleSide}));
 beam.position.set(x,45,z);beam.frustumCulled=false;scene.add(beam);GPS.beam=beam;
 const ring=new THREE.Mesh(new THREE.RingGeometry(1.4,2,32),new THREE.MeshBasicMaterial({color:0xd9b8ff,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide}));
 ring.rotation.x=-Math.PI/2;ring.position.set(x,.35,z);scene.add(ring);GPS.ring=ring;
 toast('ðŸ“ Destino marcado â€” seguÃ­ la lÃ­nea violeta');sfxBlip(1000);}
function gpsClear(){if(!GPS.dest)return;GPS.dest=null;GPS.path=[];GPS.len=0;gpsMeshClear();
 $('gpsChip').style.display='none';toast('ðŸ“ GPS quitado');}
function gpsUpdate(dt){
 if(!GPS.dest)return;
 const p=camTarget();
 if(GPS.beam){GPS.beam.material.opacity=.3+.12*Math.sin(state.t*4);}
 if(GPS.ring){GPS.ring.scale.setScalar(1+.18*Math.sin(state.t*5));}
 if(inPlant(p.x,p.z)){$('gpsChip').style.display='';$('gpsChip').textContent='ðŸ“ fuera de la ciudad';return;}
 const d=Math.hypot(GPS.dest.x-p.x,GPS.dest.z-p.z);
 if(d<6){toast('ðŸ“ Â¡Llegaste a tu destino!');sfxBlip(1300);gpsClear();return;}
 GPS.t-=dt;
 if(GPS.t<=0){GPS.t=1.6;
  let path=null;try{path=gpsRoute(p.x,p.z,GPS.dest.x,GPS.dest.z);}catch(e){path=null;}
  if(!path)path=[{x:p.x,z:p.z},{x:GPS.dest.x,z:GPS.dest.z}];
  GPS.path=path;let L=0;for(let i=1;i<path.length;i++)L+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);GPS.len=L;
  gpsBuildRibbon();}
 const chip=$('gpsChip');chip.style.display='';chip.textContent='ðŸ“ '+Math.round(GPS.len||d)+' m';}
function gpsMission(){
 const B=blips().filter(b=>!b.fac&&['â—','ðŸŽ¥','ðŸ’›','ðŸ“¦','ðŸ­','ðŸ”§','ðŸšª'].includes(b.i));
 if(!B.length){toast('No hay un objetivo de misiÃ³n para marcar');return;}
 gpsSet(B[0].x,B[0].z);}

function blips(){const B=[];
 if(state.mode==='story'&&!progress.active){const m=nextMission();if(m)B.push({x:m.pos[0],z:m.pos[1],i:'â—'});}
 if(progress.active==='m0'&&progress.phase===1)B.push({x:FAC.panel.x,z:FAC.panel.z,i:'ðŸ”§',fac:true});
 if(progress.active==='m0'&&progress.phase===2)B.push({x:FAC.exit.x,z:FAC.exit.z,i:'ðŸšª',fac:true});
 if(progress.active==='my'&&progress.phase<=2)B.push({x:SET.x,z:SET.z,i:'ðŸŽ¥'});
 if(progress.active==='my'&&progress.phase===3&&!CAL.gun)B.push({x:CAL.cache.position.x,z:CAL.cache.position.z,i:'ðŸ”«'});
 if(progress.active==='m1'&&MILE&&!MILE.dead)B.push({x:MILE.av.obj.position.x,z:MILE.av.obj.position.z,i:'ðŸ’›'});
 if(progress.active==='m2'&&!progress.crate)B.push({x:-206,z:-206,i:'ðŸ“¦'});
 if(progress.active==='m3')B.push({x:DEPOT.x,z:DEPOT.z,i:'ðŸ­'});
 for(const c of progress.cops)if(!c.dead)B.push({x:c.av.obj.position.x,z:c.av.obj.position.z,i:'ðŸ‘®'});
 for(const c of CAL.cops)if(!c.dead)B.push({x:c.av.obj.position.x,z:c.av.obj.position.z,i:'ðŸ‘®'});
 B.push({x:ARMORY.x,z:ARMORY.z,i:'ðŸ”«'},{x:STORE.x,z:STORE.z,i:'ðŸ›’'},{x:TIENDA.x,z:TIENDA.z,i:'ðŸª'},
  {x:-190,z:-190,i:'ðŸŒ²'},{x:160,z:66,i:'â˜¢'});
 for(const s of SHOPS)B.push({x:s.x,z:s.z,i:'ðŸ‘Ÿ'});
 for(const m of mates)B.push({x:m.x,z:m.z,i:'ðŸ§‰'});
 for(const p of police)B.push({x:p.mesh.position.x,z:p.mesh.position.z,i:'ðŸš”'});
 for(const id in NET.peers)B.push({x:NET.peers[id].av.obj.position.x,z:NET.peers[id].av.obj.position.z,i:'ðŸŒ'});
 if(GPS.dest)B.push({x:GPS.dest.x,z:GPS.dest.z,i:'ðŸ“'});
 return B;}
function drawMini(){
 const mc=$('mini'),g=mc.getContext('2d'),S=mc.width,C=S/2;
 const p=camTarget(),fac=inPlant(p.x,p.z);
 const yaw=state.inCar?state.inCar.heading:(avatars[state.controlled]?.yaw||0),th=yaw-Math.PI;
 g.clearRect(0,0,S,S);g.save();g.beginPath();g.arc(C,C,C-2,0,7);g.clip();
 if(fac){const s=S/74;
  g.fillStyle='#101a14';g.fillRect(0,0,S,S);
  g.translate(C,C);g.rotate(th);g.scale(s,s);g.translate(-p.x,-p.z);
  g.fillStyle='#2f4038';g.fillRect(PLANT.x-PLANT.w/2,PLANT.z-PLANT.d/2,PLANT.w,PLANT.d);
  g.fillStyle='#57ff9a';g.beginPath();g.arc(PLANT.x,PLANT.z+2,4.2,0,7);g.fill();
  g.fillStyle='#5a6470';for(const b of AABB){if(!inPlant(b.x,b.z))continue;g.fillRect(b.x-b.hx,b.z-b.hz,b.hx*2,b.hz*2);}
  g.restore();g.save();g.beginPath();g.arc(C,C,C-2,0,7);g.clip();
  g.font='15px serif';g.textAlign='center';
  for(const b of blips()){if(!b.fac)continue;const dx=b.x-p.x,dz=b.z-p.z;
   g.fillText(b.i,C+(dx*Math.cos(th)-dz*Math.sin(th))*s,C+(dx*Math.sin(th)+dz*Math.cos(th))*s+5);}
 }else{const s=S/110;
  g.translate(C,C);g.rotate(th);g.scale(s,s);g.translate(-p.x,-p.z);
  if(MAPCAN)g.drawImage(MAPCAN,-240,-240,480,480);
  if(GPS.dest&&GPS.path.length>1){g.lineJoin='round';g.lineCap='round';g.beginPath();
   GPS.path.forEach((q,i)=>i?g.lineTo(q.x,q.z):g.moveTo(q.x,q.z));
   g.strokeStyle='#2a0850';g.lineWidth=4.6;g.stroke();g.strokeStyle='#b05cff';g.lineWidth=3;g.stroke();}
  g.restore();g.save();g.beginPath();g.arc(C,C,C-2,0,7);g.clip();
  g.font='13px serif';g.textAlign='center';
  for(const b of blips()){if(b.fac)continue;const dx=b.x-p.x,dz=b.z-p.z;
   let rx=(dx*Math.cos(th)-dz*Math.sin(th))*s,ry=(dx*Math.sin(th)+dz*Math.cos(th))*s;
   const d=Math.hypot(rx,ry);if(d>C-10){rx*=(C-10)/d;ry*=(C-10)/d;}g.fillText(b.i,C+rx,C+ry+4);}}
 g.restore();
 g.fillStyle='#fff';g.beginPath();g.moveTo(C,C-7);g.lineTo(C-5,C+6);g.lineTo(C+5,C+6);g.closePath();g.fill();
 g.fillStyle='#ffd400';g.font='bold 11px Arial';g.textAlign='center';
 g.fillText('N',C+Math.sin(th)*(C-16),C-Math.cos(th)*(C-16)+4);}
function toggleMap(){const b=$('bigmap');b.classList.toggle('hidden');if(!b.classList.contains('hidden'))drawBig();}
function drawBig(){const c=$('bigc'),g=c.getContext('2d'),S=c.width,k=S/480,W=x=>(x+240)*k,f=S/560;
 g.clearRect(0,0,S,S);if(MAPCAN)g.drawImage(MAPCAN,0,0,S,S);
 g.textAlign='center';g.fillStyle='rgba(28,36,30,.5)';g.font='700 '+(12*f)+'px Segoe UI, Arial';
 for(const[t,x,z]of MAP_LABELS)g.fillText(t,W(x),W(z));
 // ruta GPS
 if(GPS.dest&&GPS.path.length>1){g.lineJoin='round';g.lineCap='round';g.beginPath();
  GPS.path.forEach((q,i)=>i?g.lineTo(W(q.x),W(q.z)):g.moveTo(W(q.x),W(q.z)));
  g.strokeStyle='#2a0850';g.lineWidth=9*f;g.stroke();g.strokeStyle='#b05cff';g.lineWidth=5.4*f;g.stroke();}
 g.font=(16*f)+'px serif';
 for(const b of blips()){if(b.fac||b.i==='ðŸ“')continue;g.fillText(b.i,W(b.x),W(b.z)+5*f);}
 // destino
 if(GPS.dest){const dx=W(GPS.dest.x),dz=W(GPS.dest.z),pu=1+.18*Math.sin(state.t*5);
  g.fillStyle='rgba(176,92,255,.28)';g.beginPath();g.arc(dx,dz,15*f*pu,0,7);g.fill();
  g.fillStyle='#b05cff';g.strokeStyle='#fff';g.lineWidth=2.4*f;g.beginPath();g.arc(dx,dz,7*f,0,7);g.fill();g.stroke();}
 const p=camTarget();
 if(inPlant(p.x,p.z)){g.fillStyle='#57ff9a';g.font='bold '+(13*f)+'px Arial';g.fillText('â˜¢ ESTÃS EN LA PLANTA NUCLEAR',S/2,S-14*f);}
 // jugador (flecha blanca orientada)
 const yaw=state.inCar?state.inCar.heading:(avatars[state.controlled]?.yaw||0);
 g.save();g.translate(W(clamp(p.x,-238,238)),W(clamp(p.z,-238,238)));g.rotate(Math.PI-yaw);
 g.fillStyle='#fff';g.strokeStyle='#000';g.lineWidth=2*f;g.beginPath();g.moveTo(0,-11*f);g.lineTo(-7.5*f,8*f);g.lineTo(0,4*f);g.lineTo(7.5*f,8*f);g.closePath();g.fill();g.stroke();g.restore();
 // cruz del cursor + etiqueta
 const h=MAPUI.hover;
 if(h){const hx=W(h.x),hz=W(h.z);
  g.lineWidth=2.4*f;g.strokeStyle='rgba(0,0,0,.35)';g.beginPath();g.moveTo(hx,0);g.lineTo(hx,S);g.moveTo(0,hz);g.lineTo(S,hz);g.stroke();
  g.lineWidth=1.2*f;g.strokeStyle='rgba(245,245,245,.92)';g.beginPath();g.moveTo(hx,0);g.lineTo(hx,S);g.moveTo(0,hz);g.lineTo(S,hz);g.stroke();
  const dist=Math.round(Math.hypot(h.x-p.x,h.z-p.z)),txt='Clic: marcar destino Â· '+dist+' m';
  g.font='600 '+(12*f)+'px Segoe UI, Arial';const tw=g.measureText(txt).width+14*f,th=20*f;
  let bx=hx+12*f,by=hz-th-10*f;if(bx+tw>S-4)bx=hx-tw-12*f;if(by<4)by=hz+12*f;
  g.fillStyle='rgba(8,10,14,.92)';g.fillRect(bx,by,tw,th);g.strokeStyle='#3a3d44';g.lineWidth=1;g.strokeRect(bx,by,tw,th);
  g.fillStyle='#fff';g.textAlign='left';g.fillText(txt,bx+7*f,by+14*f);g.textAlign='center';}}

/* ============ UI ============ */
function toast(m){const d=document.createElement('div');d.className='toast';d.textContent=m;
 $('toasts').appendChild(d);setTimeout(()=>d.remove(),3400);
 while($('toasts').children.length>5)$('toasts').firstChild.remove();}
let videoURL=null;
$('nameInput').value=ME.name;$('myIdLbl').textContent=ME.id;$('nameEdit').value=ME.name;
$('swatches').innerHTML=PAL.map((p,i)=>`<div class="sw ${i===ME.ci?'on':''}" data-i="${i}" style="background:${p.hex}"></div>`).join('');
$('swatches').querySelectorAll('.sw').forEach(s=>s.onclick=()=>{ME.ci=+s.dataset.i;
 try{localStorage.setItem('gty_ci',ME.ci);}catch(e){}
 $('swatches').querySelectorAll('.sw').forEach(x=>x.classList.toggle('on',x===s));if(NET.mode!=='off')netSend({t:'hello'});});
$('nameInput').addEventListener('change',()=>{ME.name=($('nameInput').value||'Yeye').slice(0,16);
 try{localStorage.setItem('gty_name',ME.name);}catch(e){}$('nameEdit').value=ME.name;renderNet();});
document.querySelectorAll('.ccard').forEach(c=>c.onclick=()=>{
 document.querySelectorAll('.ccard').forEach(x=>x.classList.remove('on'));c.classList.add('on');state.startChar=+c.dataset.i;});
$('btnFace').textContent=FACE_FLIP?'ðŸ§­ 180Â°':'ðŸ§­ 0Â°';
function applyQuality(v){
 if((v==='ultra')!==IS_ULTRA){
  if(!confirm('Cambiar a/desde ULTRA requiere recargar la pÃ¡gina para regenerar texturas y distancia de dibujado (en modo historia se guarda sola). Â¿Continuar?')){$('qSel').value=tierName;$('qSelStart').value=tierName;return;}
  try{localStorage.setItem('gty_q',v);if(state.running&&state.mode==='story')writeSave(state.slot,collectSave());}catch(e){}
  location.reload();return;}
 tierName=v;try{localStorage.setItem('gty_q',v);}catch(e){}
 resolveTier();
 renderer.setPixelRatio(Q.pr);renderer.setSize(innerWidth,innerHeight);
 renderer.shadowMap.enabled=Q.shadow>0;
 sun.castShadow=Q.shadow>0;
 if(Q.shadow){sun.shadow.mapSize.set(Q.shadow,Q.shadow);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
 buildComposer();
 if(composer)composer.setSize(Math.round(innerWidth*PPK()),Math.round(innerHeight*PPK()));
 $('qSel').value=v;$('qSelStart').value=v;
 toast('ðŸŽš Calidad: '+({auto:'Auto ('+resolveTier()+')',low:'Baja',med:'Media',high:'Alta',ultra:'ULTRA'}[v]));}
$('qSel').value=tierName;$('qSelStart').value=tierName;
$('qSel').onchange=e=>applyQuality(e.target.value);
$('qSelStart').onchange=e=>{const v=e.target.value;
 try{localStorage.setItem('gty_q',v);}catch(err){}
 if((v==='ultra')!==IS_ULTRA){location.reload();return;}
 tierName=v;resolveTier();$('qSel').value=tierName;};
$('mapX').onclick=toggleMap;$('btnMap').onclick=toggleMap;$('btnFace').onclick=toggleFace;
{const bigc=$('bigc');
 const mapPos=e=>{const r=bigc.getBoundingClientRect();return{x:clamp((e.clientX-r.left)/r.width,0,1)*480-240,z:clamp((e.clientY-r.top)/r.height,0,1)*480-240};};
 bigc.addEventListener('pointermove',e=>{MAPUI.hover=mapPos(e);});
 bigc.addEventListener('pointerdown',e=>{MAPUI.hover=mapPos(e);});
 bigc.addEventListener('pointerleave',()=>{MAPUI.hover=null;});
 bigc.addEventListener('click',e=>{const m=mapPos(e);
  let best=null,bd=9;for(const b of blips()){if(b.fac||!['â—','ðŸ”«','ðŸ›’','ðŸª','ðŸ‘Ÿ','ðŸŒ²','â˜¢','ðŸ­','ðŸŽ¥','ðŸ“¦','ðŸ’›'].includes(b.i))continue;
   const d=Math.hypot(b.x-m.x,b.z-m.z);if(d<bd){bd=d;best=b;}}
  if(best){m.x=best.x;m.z=best.z;}
  gpsSet(m.x,m.z);});
 bigc.addEventListener('contextmenu',e=>{e.preventDefault();gpsClear();});}
$('btnGps').onclick=()=>toggleMap();
$('gpsClear').onclick=gpsClear;$('gpsMission').onclick=gpsMission;$('gpsChip').onclick=gpsClear;
const setRun=v=>{state.runToggle=v;$('btnRun').classList.toggle('on',v);$('tRun').classList.toggle('on',v);toast(v?'ðŸƒ Correr: activado':'ðŸš¶ Correr: desactivado (usÃ¡ SHIFT)');};
$('btnRun').onclick=()=>setRun(!state.runToggle);$('tRun').onclick=()=>setRun(!state.runToggle);
$('savesX').onclick=()=>toggleSaves(false);$('savesClose').onclick=()=>toggleSaves(false);
$('saveChip').onclick=()=>toggleSaves(true);
$('doSaveNow').onclick=()=>{if(state.mode!=='story'){toast('ðŸŒ En juego libre no se guarda historia');return;}autoSave('manual');};
$('btnWx').onclick=()=>{world.forceRain=!world.forceRain;world.raining=world.forceRain;
 toast(world.forceRain?'ðŸŒ§ Lluvia forzada â€” el asfalto mojado refleja las luces':'â˜€ï¸ Lluvia desactivada');bakeEnv();};
$('btnTime').onclick=()=>{world.time=(world.time+3)%24;toast('ðŸ• Son las '+String(Math.floor(world.time)).padStart(2,'0')+':00');bakeEnv();};
$('netX').onclick=()=>toggleNet(false);$('btnNet').onclick=()=>toggleNet();$('srvChip').onclick=()=>toggleNet(true);
$('doHost').onclick=()=>{NET.retry=0;hostRoom();};
$('doJoin').onclick=()=>{NET.retry=0;joinRoomOnline($('joinCode').value);};
$('doRetry').onclick=()=>{NET.retry=0;if(NET.code&&NET.mode==='online'){NET.isHost?hostRoom(NET.code):joinRoomOnline(NET.code);}else hostRoom();};
$('doLeave').onclick=()=>leaveRoom();
$('doLocal').onclick=()=>joinLocal($('localRoom').value);
$('doRelay').onclick=connectRelay;
$('doCopyRoom').onclick=async()=>{
 if(!NET.code){toast('Primero creÃ¡ una sala');return;}
 const u=new URL(location.href);u.searchParams.set('room',NET.code);
 try{await navigator.clipboard.writeText(u.toString());toast('ðŸ”— Invite copiado â€” pasÃ¡selo a tus amigos');}
 catch(e){toast('ðŸ”— '+u.toString());}};
$('joinCode').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'');});
$('chatSend').onclick=sendChat;
$('saveName').onclick=()=>{const v=$('nameEdit').value.trim();if(!v)return;
 ME.name=v.slice(0,16);try{localStorage.setItem('gty_name',ME.name);}catch(e){}
 $('nameInput').value=ME.name;if(NET.mode!=='off')netSend({t:'hello'});toast('âœï¸ Nombre actualizado');renderNet();};
document.querySelectorAll('#netTabs button').forEach(b=>b.onclick=()=>{NET.tab=b.dataset.tab;
 document.querySelectorAll('#netTabs button').forEach(x=>x.classList.toggle('on',x===b));
 $('tabOn').classList.toggle('hidden',NET.tab!=='on');$('tabPly').classList.toggle('hidden',NET.tab!=='ply');
 $('tabChat').classList.toggle('hidden',NET.tab!=='chat');$('tabAdv').classList.toggle('hidden',NET.tab!=='adv');renderNet();});
(async()=>{
 try{const r=await fetch('YEYE.mp4',{method:'HEAD'});if(r.ok)videoURL='YEYE.mp4';}catch(e){}
 await findEpic();
 $('introStat').textContent=(videoURL?'ðŸŽ¬ YEYE.mp4 âœ“':'ðŸŽ¬ intro manual')+' Â· '+(epicURL?'ðŸŽµ epic song.mp3 âœ“':'ðŸŽµ epic sintetizada');
 const room=PARAMS.get('room');
 if(room){$('joinCode').value=room.toUpperCase();
  netStatus('ðŸ”— Te invitaron a la sala <b>'+room.toUpperCase()+'</b>. EntrÃ¡ al juego y se conecta solo.','warn');}})();
$('vidFile').onchange=e=>{const f=e.target.files[0];if(f){videoURL=URL.createObjectURL(f);toast('ðŸŽ¬ Intro cargada âœ“');}};
function playIntro(){
 if(!videoURL)return Promise.resolve();
 return new Promise(res=>{
  const wrapEl=$('intro'),v=$('introVid');
  let done=false;
  const finish=()=>{if(done)return;done=true;clearInterval(iv);clearTimeout(safety);
   wrapEl.classList.add('hidden');try{v.pause();}catch(e){}v.onended=null;v.onerror=null;res();};
  wrapEl.classList.remove('hidden');
  v.onerror=finish;v.onended=finish;$('skipIntro').onclick=finish;
  try{v.src=videoURL;v.currentTime=0;const p=v.play();if(p&&p.catch)p.catch(()=>{});}catch(e){finish();return;}
  const iv=setInterval(()=>{if(wrapEl.classList.contains('hidden'))finish();},200);
  const safety=setTimeout(finish,90000);
  setTimeout(()=>{if(!done&&(v.readyState<2||v.error))finish();},4500);});}
$('btnIntro').onclick=()=>{if(!videoURL){toast('No hay intro cargada');return;}playIntro();};
$('btnMute').onclick=()=>{Radio.init();if(!Radio.ctx)return;Radio.muted=!Radio.muted;
 Radio.master.gain.value=Radio.muted?0:+$('vol').value;$('btnMute').textContent=Radio.muted?'ðŸ”‡':'ðŸ”Š';};
$('btnWeapon').onclick=()=>cycleWeapon(1);
$('radioBtn').onclick=()=>$('radio').classList.toggle('hidden');
$('radioX').onclick=()=>$('radio').classList.add('hidden');
$('radioPause').onclick=()=>{Radio.paused=!Radio.paused;$('radioPause').textContent=Radio.paused?'â–¶ Seguir':'â¸ Pausa';};
document.querySelectorAll('.st').forEach(b=>b.onclick=()=>{stopEpic();Radio.play(+b.dataset.i);});
$('mp3File').onchange=e=>{if(e.target.files[0])loadMP3(e.target.files[0]);};
$('vol').oninput=e=>{if(Radio.master&&!Radio.muted)Radio.master.gain.value=e.target.value;};

/* ============ BUILD ============ */
async function buildAvatars(){
 GAEL=await loadR15('GAEL.glb',{...PAL[0],vest:0xff9d00});
 YAEL=await loadR15('YAEL.glb',{...PAL[1],longHair:true});
 VITAX=r15Blocky({skin:0xf2e8de,shirt:0x2456c8,pants:0x1a2b52,hair:0xf5f5f5,tie:0x1440a0,shoe:0x111111});
 GAEL.owned=[true,false,false,false,false];YAEL.owned=[true,false,false,false,false];
 VITAX.owned=[true,true,false,false,false];
 for(const a of[GAEL,YAEL,VITAX]){a.obj.position.set(4,0,52);scene.add(a.obj);}
 avatars=[GAEL,YAEL,VITAX];}
function guaranteeAvatars(){
 if(avatars.length===3&&avatars.every(Boolean))return;
 const defs=[{...PAL[0],vest:0xff9d00},{...PAL[1],longHair:true},
  {skin:0xf2e8de,shirt:0x2456c8,pants:0x1a2b52,hair:0xf5f5f5,tie:0x1440a0,shoe:0x111111}];
 avatars=[0,1,2].map(i=>{
  if(avatars[i])return avatars[i];
  const a=r15Blocky(defs[i]);a.obj.position.set(4,0,52);scene.add(a);return a;});
 GAEL=avatars[0];YAEL=avatars[1];VITAX=avatars[2];
 avatars[0].owned=[true,false,false,false,false];
 avatars[1].owned=[true,false,false,false,false];
 avatars[2].owned=[true,true,false,false,false];}
const steps=[
 ['Generando texturas PBR...',()=>{buildTextures();buildMaterials();vfxInit();}],
 ['Cargando arbol.glb...',loadTree],
 ['Suelo y calles...',()=>{buildGround();buildRoads();}],
 ['Centro...',buildCentro],
 ['Barrio residencial...',buildResidencial],
 ['Casa de Yael + set Calzoski...',buildYaelHouse],
 ['Villa Yeye + casa de Vitax...',buildVilla],
 ['Zona industrial + torres...',buildIndustrial],
 ['Plaza, armerÃ­a y almacÃ©n...',()=>{buildPlaza();buildTienda();buildShops();}],
 ['Plantando el Bosque de los Yeyes...',buildForest],
 ['Ãrboles y farolas...',buildProps],
 ['Montando la Planta Nuclear...',buildPlant],
 ['Lluvia, reflejos y atmÃ³sfera...',buildWeather],
 ['Fabricando chatarra, SUV y sedanes...',spawnTraffic],
 ['Pintando el mapa GTA...',buildMapCanvas],
 ['Rigs R15 + ciudad viva...',async()=>{await buildAvatars();spawnNPCs();spawnMates();bakeEnv();}]];
let built=false;
async function ensureBuilt(){
 if(built)return;built=true;
 $('loading').classList.remove('hidden');
 for(let i=0;i<steps.length;i++){
  $('loadMsg').textContent=steps[i][0];$('loadBar').style.width=(i/steps.length*100)+'%';
  await new Promise(r=>setTimeout(r,20));
  try{await steps[i][1]();}catch(err){console.error(err);toast('âš ï¸ '+steps[i][0]+' â€” respaldo aplicado');}}
 try{guaranteeAvatars();}catch(e){console.error(e);}
 $('loadBar').style.width='100%';await new Promise(r=>setTimeout(r,200));$('loading').classList.add('hidden');}
function enterPlay(){
 $('hud').classList.remove('hidden');state.running=true;
 const av=avatars[state.controlled];
 $('rigChip').textContent=`${av.rig} ${av.parts}/15`;
 $('pjHud').textContent='ðŸŽ­ '+PJ[state.controlled];
 $('wname').textContent=WEAPONS[state.weapon].n;
 $('tFire').textContent=state.weapon===0?'ðŸ‘Š GOLPE':'ðŸ”« FUEGO';
 attachWeapon(av,state.weapon);
 avatars.forEach((a,i)=>a.obj.visible=i===state.controlled);
 updateSaveChip();renderQuick();renderNet();
 Radio.init();if(Radio.ctx&&Radio.ctx.state==='suspended')Radio.ctx.resume().catch(()=>{});
 if(Radio.station<0&&!epicSynth&&!epicAudio)Radio.play(0);}
async function startGame(slot,fresh){
 try{
  $('start').classList.add('hidden');$('saves').classList.add('hidden');$('net').classList.add('hidden');
  await playIntro();await ensureBuilt();
  state.mode='story';state.slot=clamp(slot|0,0,2);
  progress.done=[];progress.active=null;progress.phase=0;progress.told=false;progress.cops=[];
  exitPlantScene();cleanupCal();stopEpic();
  state.cutscene=false;cine=null;$('cbarT').style.height='0';$('cbarB').style.height='0';
  if(fresh){delSave(state.slot);
   state.money=500;state.mates=0;state.hp=100;state.hpMax=100;state.armor=0;state.playtime=0;world.time=8.4;
   avatars[0].owned=[true,false,false,false,false];avatars[1].owned=[true,false,false,false,false];
   avatars[2].owned=[true,true,false,false,false];
   SHOPS.forEach(s=>{s.done=false;s.t=0;s.rv.visible=false;});
   state.controlled=clamp(state.startChar,0,2);
   avatars.forEach(a=>a.obj.position.set(4,0,52));
   state.weapon=0;writeSave(state.slot,collectSave());
  }else applySave(readSave(state.slot));
  state.inCar=null;state.py=0;state.vy=0;state.onGround=true;state.stars=0;
  enterPlay();placeMarker();renderSlots();
  $('welcome').classList.remove('hidden');setTimeout(()=>$('welcome').classList.add('hidden'),3200);
  setTimeout(()=>toast('â˜¢ Primera misiÃ³n: Planta Nuclear â€” andÃ¡ al â— del mapa'),4200);
  setTimeout(()=>toast('ðŸŽ¬ DespuÃ©s: el video CALZOSKI de Yael en el barrio residencial'),9000);
  autoSave('inicio de sesiÃ³n');
  autoConnectRoom();
 }catch(err){console.error(err);
  $('loading').classList.add('hidden');
  try{guaranteeAvatars();state.mode='story';state.slot=0;state.controlled=0;state.weapon=0;enterPlay();placeMarker();
   toast('âš ï¸ Arranque en modo seguro â€” la historia estÃ¡ disponible');}catch(e2){toast('âŒ Error al iniciar: '+err.message);}}}
async function startFree(){
 try{
  $('start').classList.add('hidden');$('saves').classList.add('hidden');
  await playIntro();await ensureBuilt();
  state.mode='free';progress.active=null;progress.done=[];progress.cops=[];
  exitPlantScene();cleanupCal();stopEpic();
  if(missionMarker){scene.remove(missionMarker);missionMarker=null;}
  state.controlled=clamp(state.startChar,0,2);
  state.weapon=Math.max(0,avatars[state.controlled].owned.findIndex(Boolean));
  state.inCar=null;state.py=0;state.cutscene=false;cine=null;
  enterPlay();objective('');
  const room=PARAMS.get('room');
  if(room){toggleNet(true);await joinRoomOnline(room);}
  else{joinLocal('YEYE-LIBRE');toast('ðŸŒ Juego libre â€” [N] para crear una sala online');}
 }catch(err){console.error(err);$('loading').classList.add('hidden');
  try{guaranteeAvatars();state.mode='free';state.controlled=0;state.weapon=0;enterPlay();}catch(e2){}}}
async function autoConnectRoom(){
 const room=PARAMS.get('room');if(!room)return;
 toggleNet(true);await joinRoomOnline(room);}
$('btnStory').onclick=()=>{renderSlots();toggleSaves(true);};
$('btnOnline').onclick=async()=>{
 if(!state.running)await startFree();
 toggleNet(true);
 const b=document.querySelector('#netTabs button[data-tab="on"]');if(b)b.click();};
$('btnFree').onclick=startFree;
renderQuick();renderNet();
addEventListener('beforeunload',()=>{if(state.running&&state.mode==='story')writeSave(state.slot,collectSave());leaveRoom(true);});

/* ============ LOOP ============ */
let last=performance.now(),recycleT=0,fpsAcc=0,fpsN=0,fpsT=0;
function loop(now){
 requestAnimationFrame(loop);
 const rdt=Math.min(.05,(now-last)/1000);last=now;const dt=rdt*state.ts;
 fpsAcc+=rdt;fpsN++;fpsT+=rdt;
 if(fpsT>1){const fps=Math.round(fpsN/fpsAcc);$('fpsChip').textContent=fps+' fps';
  $('fpsChip').style.color=fps<24?'#ff9d9d':fps<45?'#ffe6bd':'#9fe89f';fpsAcc=0;fpsN=0;fpsT=0;}
 if(state.running&&avatars.length){
  state.t+=dt;state.playtime+=rdt;
  state.fireCd=Math.max(0,state.fireCd-dt);state.inv=Math.max(0,state.inv-dt);
  if(state.mateOn){state.mateT-=dt;if(state.mateT<=0){state.mateOn=false;state.hpMax=100;state.hp=Math.min(state.hp,100);toast('ðŸ§‰ Se terminÃ³ el modo mate...');}}
  playerControl(dt);updateNPCs(dt);updateMission(dt);updateTraffic(dt);updatePolice(dt);updateWanted(dt);
  updateMates();updateShops(dt);vfxUpdate(dt);updateNuke(dt);netUpdate(rdt);updateWeather(dt);checkDeath();
  recycleT+=dt;if(recycleT>.6){recycleT=0;recycleNPCs();}
  for(const c of cars)c.mesh.visible=!c.dead&&camera.position.distanceTo(c.mesh.position)<CULL+20;
  const pp=camTarget();
  for(const s of smokeSrc)if(Math.random()<dt*2.4&&camera.position.distanceTo(s)<CULL)
   smoke(s.x+rand(-1.4,1.4),s.y,s.z+rand(-1.4,1.4),0xdadada,rand(3,5),3.6,1.7,-.25);
  if(inForest(pp.x,pp.z)&&Math.random()<dt*3)leafFx(new THREE.Vector3(pp.x+rand(-8,8),rand(2,6),pp.z+rand(-8,8)));
  if(progress.active==='m0'&&progress.phase>=2){
   $('alarm').style.opacity=String(.35+.35*Math.sin(state.t*7));
   for(const a of FAC.alarms)a.material.emissiveIntensity=1+Math.sin(state.t*8)*.9;
   if(Math.random()<dt*6)ember(FAC.panel.x+rand(-6,6),rand(1,5),PLANT.z+rand(-6,6),rand(.2,.4),rand(1,2.4),rand(-2,2),rand(1,4),rand(-2,2));}
  if(FAC.core)FAC.core.rotation.y+=dt*.25;
  if(CAL.recLight&&progress.active!=='my')CAL.recLight.material.emissiveIntensity=.8+Math.sin(state.t*2)*.4;
  if(!state.cutscene)updateCamera(dt);
  updateHUD();gpsUpdate(dt);drawMini();
  if(!$('bigmap').classList.contains('hidden'))drawBig();}
 if(composer)composer.render();else renderer.render(scene,camera);}
requestAnimationFrame(loop);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
 renderer.setSize(innerWidth,innerHeight);
 if(composer)composer.setSize(Math.round(innerWidth*PPK()),Math.round(innerHeight*PPK()));
 if(gradePass){gradePass.uniforms.uAspect.value=innerWidth/innerHeight;gradePass.uniforms.uRes.value.set(innerWidth*PPK(),innerHeight*PPK());}
 if(puzzleOpen())renderPuzzle();});

