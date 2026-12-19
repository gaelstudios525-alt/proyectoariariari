import fs from 'node:fs/promises';
globalThis.self=globalThis;
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

globalThis.THREE=THREE;globalThis.blob=()=>{};globalThis.Q={shadow:0};globalThis.paint=(g,hex)=>g;globalThis.box=(w,h,d,x=0,y=0,z=0)=>{const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);return g;};globalThis.BMAT=new THREE.MeshBasicMaterial();globalThis.BGU=await import('three/addons/utils/BufferGeometryUtils.js');
const html=await fs.readFile('/workspace/index.html','utf8');
// extract needed functions from index.html
function grab(start,end){const a=html.indexOf(start);const b=html.indexOf(end,a);if(a<0||b<0)throw new Error('not found '+start);return html.slice(a,b);}
const src=grab("const R15=['head'","async function loadR15");
globalThis.eval(src);
// build loadR15 body without toast/loader deps: replicate patched logic by extracting the function text and stubbing
let fnText=grab('async function loadR15(url,fallback,quiet)','function attachWeapon');
const loader=new GLTFLoader();
const tmpV=new THREE.Vector3();
const toast=m=>console.log('TOAST:',m);
const solid=m=>new THREE.MeshBasicMaterial({color:0xffffff});
const blob=(g,x)=>{};
const BGU=await import('three/addons/utils/BufferGeometryUtils.js');
const Q={shadow:0};
let FACE_FLIP=false;
globalThis.eval(fnText.replace('async function loadR15','globalThis.loadR15=async function'));
for(const f of ['GAEL.glb','YAEL.glb','vitax.glb']){
  const buf=await fs.readFile('/workspace/'+f);
  // monkey: intercept loader.loadAsync -> use parse
  loader.loadAsync=async u=>{if(u!==f)throw new Error('nf');return new Promise((res,rej)=>loader.parse(buf.buffer,buf.length,res,rej));};
  const av=await globalThis.loadR15(f,{skin:0xff0000},true);
  console.log(f,'=> rig:',av.rig,'parts:',av.parts,'J keys:',Object.keys(av.J||{}).filter(k=>av.J[k]).length);
}
