import * as THREE from 'three';

// Positions use the surveyed SketchUp axes and inches. The dining floor is at Z=0.
export function buildFurniture() {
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
  function part(geometry, color, x,y,z, width,depth,height, angle=0, tilt=0, motion=null) {
    const key = geometry.id + ':' + color;
    if (!batches.has(key)) batches.set(key,{geometry,color,matrices:[],motions:[]});
    transform.position.set(x,y,z);
    transform.rotation.set(0,tilt,angle);
    transform.scale.set(width,depth,height);
    transform.updateMatrix();
    batches.get(key).matrices.push(transform.matrix.clone());
    batches.get(key).motions.push(motion);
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

  function pendant(x,y,outdoor=false) {
    if (outdoor) {
      disc('steel',x+14,y,37,1.2,1.2,74);
      block('steel',x+7,y,72,15,1.3,1.3);
    } else {
      disc('steel',x,y,103, .55,.55,25);
    }
    const color = outdoor ? 'white' : 'rust';
    part(shade,color,x,y,outdoor?67:89,19,19,5);
    if (!outdoor) part(shade,color,x,y,85,15,15,3);
    disc('glow',x,y,outdoor?64:83,12,12,1);
  }

  function booth(x,y) {
    for (const side of [-1,1]) {
      block('edge',x,y+side*32,7,65,18,14);
      block('leather',x,y+side*29,15.8,65,19,4);
      block('leather',x,y+side*39,23,65,7,19);
      for (const dx of [-19,0,19]) setting(x+dx,y+side*8);
    }
    table(x,y,57,28);
    block('steel',x+38,y-27,106,2,48,2);
    for (let fold=0;fold<22;fold++) {
      disc('fabric',x+38+(fold%2),y-49+fold*2.1,54,3.2,3.2,102,0,0,{slide:fold*1.57});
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

  const halfTurn = Math.PI;
  const pair = [[-24,0,-halfTurn/2],[24,0,halfTurn/2]];
  const fourSides = [[-25,-9,-halfTurn/2],[-25,9,-halfTurn/2],[25,-9,halfTurn/2],[25,9,halfTurn/2]];
  const fourEnds = [[-9,-24,0],[9,-24,0],[-9,24,halfTurn],[9,24,halfTurn]];

  // Indoor layout: three curtained alcoves, open tables, and wall-side two-tops.
  for (const y of [344,445,548]) booth(265,y);
  for (const y of [375,421,475]) table(405,y,33,38,{seats:fourSides});
  for (const y of [414,498]) for (const x of [501,552]) {
    table(x,y,32,35,{seats:fourEnds});
  }
  for (const y of [379,444,506]) table(666,y,29,33,{seats:[[-25,0,-halfTurn/2]]});
  for (const x of [570,651]) table(x,739,34,37,{seats:fourSides});
  for (const x of [555,618,682]) table(x,641,28,27,{seats:[[-7,23,halfTurn],[8,23,halfTurn]]});
  for (const [x,y] of [[405,400],[405,477],[521,415],[521,499],[572,738],[645,737]]) pendant(x,y);
  for (const [x,y] of [[245,683],[294,732],[671,777],[708,762],[626,550]]) planter(x,y,true);

  // Detached terrace: rectangular seating groups, round tables and planting.
  for (const x of [166,248,328,407]) table(x,1140,31,39,{outdoor:true,seats:fourSides});
  for (const x of [166,296]) table(x,1069,32,28,{outdoor:true,seats:pair});
  for (const x of [531,643]) {
    const seats = Array.from({length:4},(_,i)=>{
      const angle=halfTurn/4+i*halfTurn/2;
      return [Math.sin(angle)*27,-Math.cos(angle)*27,angle];
    });
    table(x,1120,39,39,{round:true,outdoor:true,seats});
  }
  for (const x of [138,272,386,491,590,679]) pendant(x,1152,true);
  for (const [x,y] of [[110,1157],[114,1070],[217,1057],[338,1057],[455,1153],[508,1057],[590,1153],[658,1057],[707,1139]]) planter(x,y,true);
  for (const [x,y] of [[229,1057],[435,1063],[521,1054],[580,1054],[643,1053],[719,1147]]) plant(x,y,true,10);

  const moving=[];
  for (const {geometry,color,matrices,motions} of batches.values()) {
    const material = new THREE.MeshStandardMaterial({
      color:palette[color],roughness:color==='steel'?.48:.78,
      metalness:color==='steel'?.42:0,
      emissive:color==='glow'?palette.glow:0,
      emissiveIntensity:.6
    });
    const mesh = new THREE.InstancedMesh(geometry,material,matrices.length);
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    if (motions.some(Boolean)) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      moving.push({mesh,matrices,motions});
    }
    model.add(mesh);
  }
  const matrix=new THREE.Matrix4();
  const turn=new THREE.Matrix4();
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
