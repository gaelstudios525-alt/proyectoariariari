import fs from 'node:fs/promises';
import * as THREE from 'three';
globalThis.self=globalThis;
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const loader=new GLTFLoader();
for(const f of ['GAEL.glb','YAEL.glb','vitax.glb']){
  console.log('========',f);
  try{
    const buf=await fs.readFile(f);
    const g=await new Promise((res,rej)=>loader.parse(buf.buffer,buf.length,(x)=>res(x),rej));
    const bones=[],meshes=[];
    g.scene.traverse(o=>{if(o.isBone)bones.push(o.name);if(o.isMesh)meshes.push({n:o.name,p:o.parent?o.parent.name:'',sk:o.isSkinnedMesh});});
    console.log('bones('+bones.length+'):',JSON.stringify(bones));
    console.log('meshes('+meshes.length+'):',JSON.stringify(meshes.map(m=>m.n+(m.sk?'*':'')+(m.p&&m.p!==m.n?' <-'+m.p:''))));
    const bb=new THREE.Box3().setFromObject(g.scene);const sz=bb.getSize(new THREE.Vector3());
    console.log('bbox size',sz.toArray().map(v=>v.toFixed(2)).join(','),'min y',bb.min.y.toFixed(2));
  }catch(e){console.log('ERROR',e.message);}
}
