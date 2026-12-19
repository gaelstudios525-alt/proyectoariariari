import fs from 'node:fs/promises';
globalThis.self=globalThis;
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const R15=['head','upperTorso','lowerTorso','leftUpperArm','leftLowerArm','leftHand','rightUpperArm','rightLowerArm','rightHand',
'leftUpperLeg','leftLowerLeg','leftFoot','rightUpperLeg','rightLowerLeg','rightFoot'];
const norm=s=>(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const NAME_MAP=[['leftlowerarm','leftLowerArm'],['rightlowerarm','rightLowerArm'],['lefthand','leftHand'],['righthand','rightHand'],
['leftupperarm','leftUpperArm'],['rightupperarm','rightUpperArm'],['leftarm','leftUpperArm'],['rightarm','rightUpperArm'],
['leftupperleg','leftUpperLeg'],['rightupperleg','rightUpperLeg'],['leftlowerleg','leftLowerLeg'],['rightlowerleg','rightLowerLeg'],
['leftfoot','leftFoot'],['rightfoot','rightFoot'],['leftleg','leftUpperLeg'],['rightleg','rightUpperLeg'],
['uppertorso','upperTorso'],['lowertorso','lowerTorso'],['head','head'],['torso','upperTorso']];
function matchPart(n){const s=norm(n);if(!s)return null;for(const[k,v]of NAME_MAP)if(s.includes(k))return v;return null;}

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

const loader=new GLTFLoader();
for(const f of ['GAEL.glb','YAEL.glb','vitax.glb']){
  console.log('========',f);
  const buf=await fs.readFile(f);
  const g=await new Promise((res,rej)=>loader.parse(buf.buffer,buf.length,res,rej));
  const root=g.scene;
  let bb=new THREE.Box3().setFromObject(root);const H=1.8,s=H/(bb.getSize(new THREE.Vector3()).y||1);
  root.scale.multiplyScalar(s);root.updateMatrixWorld(true);
  bb=new THREE.Box3().setFromObject(root);
  const c0=bb.getCenter(new THREE.Vector3());root.position.set(-c0.x,-bb.min.y,-c0.z);root.updateMatrixWorld(true);
  bb=new THREE.Box3().setFromObject(root);const W=Math.max(.4,bb.max.x-bb.min.x);
  const nodes=[];root.traverse(o=>{if(o.isMesh&&o.geometry?.attributes.position)nodes.push(o);});
  const prep=o=>{let gg=o.geometry.clone();if(gg.index)gg=gg.toNonIndexed();gg.applyMatrix4(o.matrixWorld);
    if(!gg.attributes.normal)gg.computeVertexNormals();
    if(!gg.attributes.uv)gg.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count*2),2));
    for(const k of Object.keys(gg.attributes))if(!['position','normal','uv'].includes(k))gg.deleteAttribute(k);return gg;};
  const named={};for(const o of nodes){const k=matchPart(o.name)||matchPart(o.parent?.name);if(k&&!named[k])named[k]=o;}
  let slots,totalChunks=0;
  if(Object.keys(named).length>=8){console.log('named path');}
  else{const chunks=[];
   for(const o of nodes){const gg=prep(o),mat=o.material;
     let comps=components(gg);if(comps.length<2)comps=[gg];
     for(const cg of comps){cg.computeBoundingBox();const b=cg.boundingBox;
       const pieces=(b.min.x<-W*.02&&b.max.x>W*.02)?splitX(cg):[cg];
       for(const pc of pieces)chunks.push({geo:pc,mat});}}
   totalChunks=chunks.length;
   const parts=chunks.map(p=>{p.geo.computeBoundingBox();return{...p,box:p.geo.boundingBox,c:p.geo.boundingBox.getCenter(new THREE.Vector3())};});
   slots=segmentR15(parts,H,W);}
  for(const side of['left','right']){const key=side+'UpperLeg',other=(side==='left'?'right':'left')+'UpperLeg';
    const l=slots[key];if(!l||!l.length)continue;const keep=[],move=[];
    for(const p of l){const sg=side==='left'?-1:1;(Math.sign(p.c.x||sg)===sg?keep:move).push(p);}
    if(move.length){slots[key]=keep;slots[other].push(...move);}}
  const filled=Object.keys(slots).filter(k=>slots[k].length).length;
  console.log('chunks=',totalChunks,'filled=',filled,filled<4?'BLOCKY ⚠️':'RÍGIDO ✓');
  for(const k of R15){const l=slots[k];if(!l.length)continue;
    const b=new THREE.Box3();for(const p of l)b.union(p.box);
    console.log(` ${k}: n=${l.length} y=${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)} x=${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)}`);}
}
