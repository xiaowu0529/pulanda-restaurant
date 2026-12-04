import * as THREE from 'three';
import { defaultTables, types } from './layout.js';

// Positions use the surveyed SketchUp axes and inches. The dining floor is at Z=0.
export function buildFurniture(tables=defaultTables) {
  const model = new THREE.Group();
  model.name = '按方案补建的餐厅家具';
  const box = new THREE.BoxGeometry(1,1,1);
  const cylinder = new THREE.CylinderGeometry(.5,.5,1,20).rotateX(Math.PI/2);
  const shade = new THREE.CylinderGeometry(.34,.5,1,20).rotateX(Math.PI/2);
  const leaf = new THREE.SphereGeometry(.5,8,5);
  const palette = {
    oak:'#a66d43', edge:'#6c422e', steel:'#65574b', blue:'#2f4d7c',
    green:'#41573d', leather:'#813b34', fabric:'#98724d', rattan:'#bf9b69',
    rust:'#ad4527', white:'#e3d6bd', glow:'#ffdfa1', terra:'#75503a',
    foliage:'#426139', newLeaf:'#62784b'
  };
  const batches = new Map();
  const transform = new THREE.Object3D();
  let layoutTransform;
  let tableId;
  function part(geometry, color, x,y,z, width,depth,height, angle=0, tilt=0, motion=null) {
    const key = geometry.id + ':' + color;
    if (!batches.has(key)) batches.set(key,{geometry,color,matrices:[],motions:[],tableIds:[]});
    transform.position.set(x,y,z);
    transform.rotation.set(0,tilt,angle);
    transform.scale.set(width,depth,height);
    transform.updateMatrix();
    const matrix=transform.matrix.clone();
    if(layoutTransform) matrix.premultiply(layoutTransform);
    batches.get(key).matrices.push(matrix);
    batches.get(key).motions.push(motion);
    batches.get(key).tableIds.push(tableId);
  }
  const block = (...args) => part(box,...args);
  const disc = (...args) => part(cylinder,...args);

  function chair(x,y,angle,outdoor=false) {
    const lx = (a,b) => x + a*Math.cos(angle) - b*Math.sin(angle);
    const ly = (a,b) => y + a*Math.sin(angle) + b*Math.cos(angle);
    for (const a of [-7,7]) for (const b of [-7,7]) {
      block('steel',lx(a,b),ly(a,b),8.5,1.1,1.1,17,angle);
    }
    for (const a of [-7.3,7.3]) block('steel',lx(a,-7),ly(a,-7),23,1.1,1.1,15,angle);
    block(outdoor?'green':'blue',x,y,17,16,16,2.2,angle);
    block(outdoor?'rattan':'oak',lx(0,-7.4),ly(0,-7.4),27,16,1.8,7,angle);
  }

  function table(x,y,width,depth,{round=false,outdoor=false, seats=[]}={}) {
    const top = round ? disc : block;
    top('edge',x,y,28.2,width,depth,1.5);
    top('oak',x,y,29.2,width,depth,1.1);
    if (depth > 51) {
      for (const offset of [-depth*.27,depth*.27]) {
        disc('steel',x,y+offset,.7,15,15,1.4);
        block('edge',x,y+offset,14,5,5,27);
      }
    } else {
      disc('steel',x,y,.7,16,16,1.4);
      block('edge',x,y,14,5,5,27);
    }
    for (const [dx,dy,angle] of seats) {
      chair(x+dx,y+dy,angle,outdoor);
      const scale = .67 / Math.max(Math.abs(dx)/(width/2),Math.abs(dy)/(depth/2));
      setting(x+dx*scale,y+dy*scale);
    }
  }

  function setting(x,y) {
    disc('rust',x,y,29.9,8.8,8.8,.36);
    disc('white',x,y,30.18,6.3,6.3,.28);
  }

  function terraceShade(x,y) {
    part(shade,'white',x,y,66.3,19,19,5);
    disc('glow',x,y,63.7,12,12,1);
  }

  function booth(x,y) {
    for (const side of [-1,1]) {
      block('edge',x,y+side*30,7,57,17,14);
      block('leather',x,y+side*28,15.8,57,17,4);
      block('leather',x,y+side*36,23,57,6,19);
      for (const dx of [-19,0,19]) setting(x+dx,y+side*8);
    }
    table(x,y,54,27);
    block('steel',309,y,106,2.5,91,2);
    for (const side of [-1,1]) {
      block('edge',309,y+side*45,52.5,3,2.3,105);
      for (let fold=0;fold<17;fold++) {
        disc('fabric',310+(fold%2),y+side*(43-fold*2.1),54,3.2,3.2,102,0,0,{slide:-side*fold*1.63});
      }
    }
  }

  function planter(x,y,wide=false) {
    block('terra',x,y,6,wide?25:13,11,12);
    plant(x,y,wide);
  }

  function plant(x,y,wide,base=0) {
    for (let i=0;i<8;i++) {
      const angle=i*2.4;
      const dx=Math.cos(angle)*(wide?9:5);
      const dy=Math.sin(angle)*5;
      disc('foliage',x+dx*.5,y+dy*.5,13+base,.55,.55,12);
      part(leaf,i%2?'foliage':'newLeaf',x+dx,y+dy,15+base+i%4*3,12,5,2,angle,-.4+(i%3)*.35,{phase:angle+x*.03});
    }
  }

  // Indoor layout: three curtained alcoves, open tables, and wall-side two-tops.
  for (const y of [337,440,545]) booth(266,y);
  for (const {id,type,x,y,angle} of tables) {
    tableId=id;
    const spec=types[type];
    layoutTransform=new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(angle)).setPosition(x,y,0);
    table(0,0,spec.width,spec.depth,spec);
  }
  layoutTransform=null;
  tableId=undefined;
  for (const [x,y] of [[245,683],[294,732],[671,777],[708,762]]) planter(x,y,true);

  // Detached terrace: rectangular seating groups, round tables and planting.
  for (const x of [164.85,247.5,330.2,412.9,538.9,657]) terraceShade(x,1139.1);
  for (const x of [164.85,298.7]) terraceShade(x,1072.2);
  for (const [x,y] of [[110,1157],[114,1070],[217,1057],[338,1057],[455,1153],[508,1057],[590,1153],[658,1057],[707,1139]]) planter(x,y,true);
  for (const [x,y] of [[229,1057],[435,1063],[521,1054],[580,1054],[643,1053],[719,1147]]) plant(x,y,true,10);

  const moving=[];
  const editable=new Map();
  for (const {geometry,color,matrices,motions,tableIds} of batches.values()) {
    const material = new THREE.MeshStandardMaterial({
      color:palette[color],roughness:color==='steel'?.48:.78,
      metalness:color==='steel'?.42:0,
      emissive:color==='glow'?palette.glow:0,
      emissiveIntensity:.6
    });
    const mesh = new THREE.InstancedMesh(geometry,material,matrices.length);
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.userData.tableIds=tableIds;
    tableIds.forEach((id,i)=>{
      if(!id)return;
      if(!editable.has(id))editable.set(id,[]);
      editable.get(id).push({mesh,i,matrix:matrices[i]});
    });
    if (motions.some(Boolean)) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      moving.push({mesh,matrices,motions});
    }
    model.add(mesh);
  }
  const matrix=new THREE.Matrix4();
  const turn=new THREE.Matrix4();
  model.userData.moveTable=(id,dx,dy)=>{
    for(const {mesh,i,matrix:original} of editable.get(id)||[]){
      matrix.copy(original);
      matrix.elements[12]+=dx;
      matrix.elements[13]+=dy;
      mesh.setMatrixAt(i,matrix);
      mesh.instanceMatrix.needsUpdate=true;
      mesh.boundingSphere=null;
    }
  };
  model.userData.animate = (time,opening,breeze) => {
    for (const {mesh,matrices,motions} of moving) {
      motions.forEach((motion,i)=>{
        if (!motion) return;
        matrix.copy(matrices[i]);
        if (motion.slide !== undefined) matrix.elements[13]-=motion.slide*opening;
        else if (breeze) {
          turn.makeRotationY(.13*Math.sin(time*.002+motion.phase));
          matrix.multiply(turn);
        }
        mesh.setMatrixAt(i,matrix);
      });
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
  return model;
}
