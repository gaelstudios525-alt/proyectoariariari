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
  console.log('after scale: H bbox y',bb.min.y.toFixed(2),'->',bb.max.y.toFixed(2),'W',W.toFixed(2));
  const nodes=[];root.traverse(o=>{if(o.isMesh&&o.geometry?.attributes.position)nodes.push(o);});
  for(const o of nodes){
    let geo=o.geometry.clone();if(geo.index)geo=geo.toNonIndexed();geo.applyMatrix4(o.matrixWorld);
    geo.computeBoundingBox();
    const b=geo.boundingBox,c=b.getCenter(new THREE.Vector3());
    const k=matchPart(o.name)||matchPart(o.parent?.name);
    console.log(` mesh "${o.name}" parent="${o.parent?.name}" match=${k} center=(${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)}) box=(${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)}, ${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)}, ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)}) tris=${geo.attributes.position.count/3}`);
  }
  // simulate slotting
  const slots={};for(const k of R15)slots[k]=[];let named=0;
  const splitX=(geo)=>{const pos=geo.attributes.position,tc=pos.count/3,L=[],Rr=[];
    for(let t=0;t<tc;t++){let cx=0;for(let j=0;j<3;j++)cx+=pos.getX(t*3+j);(cx/3<0?L:Rr).push(t);}
    const out=[];if(L.length)out.push('L:'+L.length);if(Rr.length)out.push('R:'+Rr.length);return out;};
  for(const o of nodes){
    const k=matchPart(o.name)||matchPart(o.parent?.name);
    let geo=o.geometry.clone();if(geo.index)geo=geo.toNonIndexed();geo.applyMatrix4(o.matrixWorld);
    geo.computeBoundingBox();const b=geo.boundingBox;
    let pieces=[geo];
    if(!k){if(b.min.x<-W*.02&&b.max.x>W*.02)pieces=splitX(geo);}
    for(const pc of pieces){
      let bb2;
      if(typeof pc==='string'){ // split marker: recompute properly below (approx: use full box halves)
        bb2=b;
      } else bb2=pc.boundingBox;
      const c=bb2.getCenter(new THREE.Vector3());
      const target=k||(c.y>H*.82?'head':(c.y<H*.47?(c.x<0?'leftUpperLeg':'rightUpperLeg'):'upperTorso'));
      if(k)named++;slots[target].push(c);
    }
  }
  console.log('named=',named);
  for(const k of R15)console.log(' slot',k,slots[k].length,slots[k].map(c=>'('+c.x.toFixed(2)+','+c.y.toFixed(2)+')').join(' '));
  const filled=Object.keys(slots).filter(k=>slots[k].length).length;
  console.log('FILLED =',filled,'=> rig would be:',filled<4?'PROCEDURAL BLOCKY ⚠️':'rigido '+filled+'/15');
}
