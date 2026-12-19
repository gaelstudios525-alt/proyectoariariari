import fs from 'node:fs/promises';
globalThis.self=globalThis;
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
globalThis.THREE=THREE;globalThis.Q={shadow:0};globalThis.blob=()=>{};
globalThis.paint=(g,hex)=>g;globalThis.box=(w,h,d,x=0,y=0,z=0)=>{const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);return g;};
globalThis.BMAT=new THREE.MeshBasicMaterial();
globalThis.solid=m=>new THREE.MeshBasicMaterial({color:0xffffff});
globalThis.tmpV=new THREE.Vector3();
globalThis.FACE_FLIP=false;
globalThis.BGU=await import('three/addons/utils/BufferGeometryUtils.js');
const loader=new GLTFLoader();globalThis.loader=loader;
let CURRENT=null;
loader.loadAsync=async u=>{if(u!==CURRENT)throw new Error('nf '+u);
  const buf=await fs.readFile('/workspace/'+u);
  return new Promise((res,rej)=>loader.parse(buf.buffer,buf.length,res,rej));};
const html=await fs.readFile('/workspace/index.html','utf8');
function grab(start,end){const a=html.indexOf(start);const b=html.indexOf(end,a);if(a<0||b<0)throw new Error('not found '+start);return html.slice(a,b);}
globalThis.eval(grab("const R15=['head'","async function loadR15").replace(/^const /gm,'globalThis.').replace(/;function/,';globalThis.function'));
globalThis.eval(grab('async function loadR15(url,fallback,quiet)','function attachWeapon').replace('async function loadR15','globalThis.loadR15=async function'));
for(const f of ['GAEL.glb','YAEL.glb','vitax.glb']){
  CURRENT=f;
  const av=await globalThis.loadR15(f,{skin:0xff0000},true);
  console.log(f,'=> rig:',av.rig,'| parts:',av.parts,'| joints:',Object.keys(av.J||{}).filter(k=>av.J[k]).length);
}
