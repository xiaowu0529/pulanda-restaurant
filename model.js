import * as THREE from 'three';
import { OrbitControls } from './vendor/examples/jsm/controls/OrbitControls.js';
import { buildFurniture } from './furniture.js';
import { defaultTables,tablePosition } from './layout.js';
import { rectPlanes, sectionCap, sectionEdges } from './section.js';

const modelUrl = name => new URL('./model/' + name, import.meta.url);
const fromSketchUp = ([x, y, z]) => new THREE.Vector3(x, z, -y);

async function getFile(name) {
  const response = await fetch(modelUrl(name), {signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error(name + ' HTTP ' + response.status);
  return response;
}

export async function createTour(mount, onSpace, onHover, onBack, tables=defaultTables, editor) {
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:false});
  try {
    return await loadTour(mount, onSpace, onHover, onBack, renderer, tables, editor);
  } catch (error) {
    renderer.dispose();
    renderer.domElement.remove();
    throw error;
  }
}

async function loadTour(mount, onSpace, onHover, onBack, renderer, tables, editor) {
  const manifest = await (await getFile('manifest.json')).json();
  const chunks = await Promise.all(Array.from({length:manifest.chunks}, async (_, i) => {
    const response = await getFile('geometry-' + String(i).padStart(2,'0') + '.bin.gz');
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }));
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.localClippingEnabled = true;
  renderer.setClearColor('#eee9de');
  mount.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 3, 7000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = .11;
  controls.minDistance = 12;
  controls.maxDistance = 4500;
  controls.maxPolarAngle = Math.PI * .77;
  scene.add(new THREE.HemisphereLight(0xfff1d8, 0xa29a8a, 2.15));
  const sun = new THREE.DirectionalLight(0xfff3db, 1.55);
  sun.position.set(-250,600,450);
  scene.add(sun);

  const textureLoader = new THREE.TextureLoader();
  const materials = manifest.materials.map(({color,opacity,texture,cutout}) => {
    const map = texture ? textureLoader.load(modelUrl(texture).href, repaint) : null;
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    }
    const rgb = new THREE.Color().setRGB(...color.map(channel => channel / 255), THREE.SRGBColorSpace);
    return new THREE.MeshStandardMaterial({
      color:map ? 0xffffff : rgb, map, side:THREE.DoubleSide, roughness:.82,
      opacity, transparent:opacity < .99, depthWrite:opacity >= .99,
      alphaTest:cutout ? .45 : 0
    });
  });
  function repaint() { if (mount.clientWidth) renderer.render(scene,camera); }
  const root = new THREE.Group();
  root.rotation.x = -Math.PI / 2;
  scene.add(root);
  const visibleMeshes = [];
  const geometryCache = new Map();
  function addDefinition(id, parent, inheritedMaterial, sceneMask) {
    const [primitives, instances] = manifest.definitions[id];
    for (const primitive of primitives) {
      const [material, chunk, offset, count, stride, mask] = primitive;
      const visibility = sceneMask & BigInt(mask);
      if (!visibility || !count) continue;
      let geometry = geometryCache.get(primitive);
      if (!geometry) {
        const source = new Float32Array(chunks[chunk], offset, count * stride);
        const buffer = new THREE.InterleavedBuffer(source, stride);
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer,3,0));
        if (stride >= 5) geometry.setAttribute('uv', new THREE.InterleavedBufferAttribute(buffer,2,3));
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        geometryCache.set(primitive,geometry);
      }
      const mesh = new THREE.Mesh(geometry, materials[material < 0 ? inheritedMaterial : material]);
      parent.add(mesh);
      visibleMeshes.push([mesh, visibility]);
    }
    for (const [child, matrix, material, mask] of instances) {
      const visibility = sceneMask & BigInt(mask);
      if (!visibility) continue;
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.matrix.fromArray(matrix);
      parent.add(group);
      addDefinition(child, group, material < 0 ? inheritedMaterial : material, visibility);
    }
  }
  const combinedMask = manifest.views.reduce((mask,view) => mask | BigInt(view.mask), 0n);
  addDefinition(manifest.root,root,0,combinedMask);
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  if (bounds.isEmpty()) throw new Error('模型没有可显示的几何');
  const furniture = buildFurniture(tables);
  root.add(furniture);
  furniture.updateWorldMatrix(true,true);
  const center = bounds.getCenter(new THREE.Vector3());
  const restaurantCenter = fromSketchUp([413,720,36]);
  const overviewPlanes = rectPlanes([95,728,245,1205]);
  const cut = manifest.views.find(view => view.name === '横剖图');
  const caps = new Map();
  let activeCaps = [];
  const floorEdge = new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:'#171613'}));
  floorEdge.visible=false;
  scene.add(floorEdge);
  const outlines = sectionEdges(visibleMeshes,BigInt((cut || manifest.views[0]).mask),furniture);
  scene.add(outlines);
  const clay = {value:1};
  const reveal = {value:new THREE.Vector4()};
  const backEdge = {value:1e6};
  const surfaceMaterials = [...materials,...furniture.children.map(mesh=>mesh.material)];
  for (const material of surfaceMaterials) {
    material.onBeforeCompile = shader => {
      shader.uniforms.clayMode=clay;
      shader.uniforms.revealRect=reveal;
      Object.assign(shader.uniforms,{backEdge});
      shader.vertexShader = 'varying vec2 tourPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        vec4 tourPosition = vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          tourPosition = instanceMatrix * tourPosition;
        #endif
        vec3 tourWorld = (modelMatrix * tourPosition).xyz;
        tourPoint = vec2(tourWorld.x,-tourWorld.z);
        #include <project_vertex>
      `);
      shader.fragmentShader = 'varying vec2 tourPoint; uniform float clayMode; uniform vec4 revealRect; uniform float backEdge;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        bool revealed = tourPoint.x >= revealRect.x && tourPoint.x <= revealRect.y
          && tourPoint.y >= revealRect.z && tourPoint.y <= revealRect.w;
        if (clayMode > 0.5 && !revealed) {
          vec3 surfaceDirection = abs(inverseTransformDirection(normal, viewMatrix));
          float tone = 0.55 + 0.35 * surfaceDirection.y + 0.09 * surfaceDirection.x;
          outgoingLight = vec3(tone, tone * 0.99, tone * 0.975);
        }
        float backFade = smoothstep(backEdge+8.0,backEdge+95.0,cameraPosition.z);
        if (-tourPoint.y > backEdge-35.0 && abs(inverseTransformDirection(normal,viewMatrix).y)<0.42
          && fract(dot(gl_FragCoord.xy,vec2(0.75488,0.56984))) < backFade*0.64) discard;
        #include <opaque_fragment>
      `);
    };
  }
  let currentView = -1;
  let currentRegion = null;
  let hovered = null;
  let motion = null;
  let curtainOpen = false;
  let opening = 0;
  let planes = [];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function hover(space) {
    const next = currentView < 0 && !currentRegion ? space : null;
    if (next === hovered) return;
    hovered = next;
    reveal.value.set(...(next?.region || [1,0,1,0]));
    onHover(next);
    repaint();
  }

  function resize() {
    if (!mount.clientWidth || !mount.clientHeight) return;
    renderer.setSize(mount.clientWidth,mount.clientHeight,false);
    camera.aspect = mount.clientWidth / mount.clientHeight;
    camera.updateProjectionMatrix();
    repaint();
  }
  new ResizeObserver(resize).observe(mount);
  resize();

  function show(index, region = null, animated = true) {
    currentView = index;
    currentRegion = region;
    floorEdge.visible=Boolean(region);
    if(region){
      const [left,right,back,front]=region.region;
      floorEdge.position.set((left+right)/2,-3.99,-(back+front)/2);
      floorEdge.scale.set(right-left,7.8,front-back);
    }
    hover(null);
    curtainOpen = region?.number === '05';
    const view = index < 0 ? (cut || manifest.views[0]) : manifest.views[index];
    const mask = BigInt(view.mask);
    for (const [mesh, visibility] of visibleMeshes) mesh.visible = Boolean(mask & visibility);
    planes = view.rootPlanes.map(([x,y,z,d]) => new THREE.Plane(fromSketchUp([x,y,z]),d));
    const limits = region ? rectPlanes(region.region) : index < 0 ? overviewPlanes : [];
    planes.push(...limits);
    clay.value = index < 0 && !region && !editor ? 1 : 0;
    for (const cap of activeCaps) cap.visible=false;
    const capPlanes=region ? planes : planes.slice(0,view.rootPlanes.length);
    activeCaps=capPlanes.map(plane=>{
      const key=mask+':'+plane.normal.toArray()+':'+plane.constant;
      if(!caps.has(key)){
        const cap=sectionCap(visibleMeshes,mask,plane);
        scene.add(cap);
        caps.set(key,cap);
      }
      const cap=caps.get(key);
      cap.visible=true;
      cap.material.clippingPlanes=planes.filter(other=>other!==plane);
      return cap;
    });
    backEdge.value=region && region.number!=='02' ? -region.region[2] : 1e6;
    outlines.visible = index < 0 && !region && !editor;
    outlines.material.clippingPlanes = planes;
    for (const material of surfaceMaterials) material.clippingPlanes = planes;
    let eye;
    let target;
    let fov = 42;
    if (index < 0 || !view.camera) {
      target = region ? fromSketchUp(region.position) : restaurantCenter.clone();
      const fit = region ? region.viewDistance || 520 : 1480;
      const distance = fit * Math.max(1, .97 / camera.aspect);
      eye = target.clone().add(new THREE.Vector3(.44, .87, -.40).normalize().multiplyScalar(distance));
    } else {
      const position = view.camera;
      eye = fromSketchUp(position.eye);
      const direction = fromSketchUp(position.target).sub(eye).normalize();
      target = eye.clone().addScaledVector(direction, Math.max(40,center.clone().sub(eye).dot(direction)));
      fov = position.fov || 42;
      if (position.verticalFov === false) fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) / camera.aspect));
      if (camera.aspect < 1) fov = Math.min(100,THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) / camera.aspect)));
    }
    camera.fov = fov;
    camera.updateProjectionMatrix();
    if (!animated || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      motion = null;
      camera.position.copy(eye);
      controls.target.copy(target);
      controls.update();
    } else {
      motion = {start:performance.now(), fromTarget:controls.target.clone(), fromOrbit:new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), toOrbit:new THREE.Spherical().setFromVector3(eye.clone().sub(target)), target};
      motion.toOrbit.theta=motion.fromOrbit.theta+Math.atan2(Math.sin(motion.toOrbit.theta-motion.fromOrbit.theta),Math.cos(motion.toOrbit.theta-motion.fromOrbit.theta));
    }
    repaint();
  }

  const pins = new Map();
  const markerLayer = document.createElement('div');
  markerLayer.className = 'model-markers';
  mount.append(markerLayer);
  function addMarkers(spaces) {
    for (const space of spaces.filter(item => item.position)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = space.number;
      button.title = space.title;
      button.setAttribute('aria-label',space.title);
      button.addEventListener('click', () => onSpace(space));
      button.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse') hover(space)});
      button.addEventListener('pointerleave',()=>hover(null));
      markerLayer.append(button);
      pins.set(space,{button, point:fromSketchUp(space.position)});
    }
  }
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const canvas = renderer.domElement;
  const pickable = visibleMeshes.map(([mesh])=>mesh);
  function pick(event) {
    if (editor || currentRegion || currentView >= 0) return null;
    const hit = hitAt(event);
    if (!hit) return null;
    return [...pins.keys()].find(({region:[left,right,back,front]})=>
      hit.point.x>=left && hit.point.x<=right && -hit.point.z>=back && -hit.point.z<=front) || null;
  }
  function hitAt(event, includeFurniture=false) {
    const rect = canvas.getBoundingClientRect();
    cursor.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(cursor,camera);
    return ray.intersectObjects(includeFurniture?[...pickable,...furniture.children,floorEdge]:pickable,false).find(({object,point})=>
      object.visible && planes.every(plane=>plane.distanceToPoint(point)>=-.01));
  }
  canvas.addEventListener('dblclick',event=>{if(currentRegion && !hitAt(event,true)) onBack()});
  let start = null;
  canvas.addEventListener('pointerdown',event=>{if(event.isPrimary) start=[event.clientX,event.clientY]},true);
  if(editor){
    const floor=new THREE.Plane(new THREE.Vector3(0,1,0),0);
    const point=new THREE.Vector3();
    const records=new Map(tables.map(table=>[table.id,{...table,originalX:table.x,originalY:table.y}]));
    let drag;
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0 || !event.isPrimary)return;
      hitAt(event);
      const hit=ray.intersectObjects(furniture.children,false).find(({object,instanceId,point})=>
        object.userData.tableIds[instanceId] && planes.every(plane=>plane.distanceToPoint(point)>=-.01));
      const id=hit?.object.userData.tableIds[hit.instanceId];
      if(!id || !ray.ray.intersectPlane(floor,point))return;
      const table=records.get(id);
      drag={table,offsetX:table.x-point.x,offsetY:table.y+point.z};
      editor.select(id);
      controls.enabled=false;
      canvas.setPointerCapture(event.pointerId);
      event.stopImmediatePropagation();
    },true);
    canvas.addEventListener('pointermove',event=>{
      if(!drag)return;
      hitAt(event);
      if(!ray.ray.intersectPlane(floor,point))return;
      const {table,offsetX,offsetY}=drag;
      Object.assign(table,tablePosition(table,point.x+offsetX,-point.z+offsetY));
      furniture.userData.moveTable(table.id,table.x-table.originalX,table.y-table.originalY);
      repaint();
      event.stopImmediatePropagation();
    },true);
    function finish(){
      if(!drag)return;
      const {id,x,y}=drag.table;
      controls.enabled=true;drag=null;
      editor.move(id,x,y);
    }
    canvas.addEventListener('pointerup',finish);
    canvas.addEventListener('lostpointercapture',finish);
  }
  canvas.addEventListener('pointercancel',()=>{start=null});
  canvas.addEventListener('pointermove',event=>{
    if (event.pointerType!=='mouse') return;
    if (event.buttons) {hover(null);return;}
    hover(pick(event));
    canvas.style.cursor = hovered ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointerleave',()=>hover(null));
  canvas.addEventListener('click',event=>{
    const tapped = start && Math.hypot(event.clientX-start[0],event.clientY-start[1])<6;
    start=null;
    if (!tapped || event.button!==0) return;
    const space = pick(event);
    if (space) onSpace(space);
  });
  controls.addEventListener('start', () => {motion = null});
  renderer.setAnimationLoop(time => {
    if (mount.hidden) return;
    const animating = Boolean(motion);
    if (motion) {
      const progress = Math.min(1,(time - motion.start) / 450);
      const eased = 1 - (1 - progress) ** 3;
      controls.target.lerpVectors(motion.fromTarget,motion.target,eased);
      const {fromOrbit:a,toOrbit:b}=motion;
      camera.position.setFromSphericalCoords(
        THREE.MathUtils.lerp(a.radius,b.radius,eased),
        THREE.MathUtils.lerp(a.phi,b.phi,eased),
        THREE.MathUtils.lerp(a.theta,b.theta,eased)).add(controls.target);
      if (progress === 1) motion = null;
    }
    const changed = controls.update();
    const desired = Number(curtainOpen);
    const curtainMoving = Math.abs(opening-desired)>.002;
    const breeze = !reducedMotion.matches && (currentRegion?.number==='02' || hovered?.number==='02');
    if (curtainMoving || breeze) {
      opening = reducedMotion.matches ? desired : THREE.MathUtils.lerp(opening,desired,.09);
      furniture.userData.animate(time,opening,breeze);
    }
    if (animating || changed || curtainMoving || breeze) repaint();
    for (const [space, {button,point}] of pins) {
      const screen = point.clone().project(camera);
      button.hidden = Boolean(editor) || currentView >= 0 || Boolean(currentRegion) || Math.abs(screen.x) > .94 || Math.abs(screen.y) > .94 || screen.z > 1 || screen.z < -1;
      if (button.hidden) continue;
      button.style.left = ((screen.x + 1) * 50) + '%';
      button.style.top = ((1 - screen.y) * 50) + '%';
      button.setAttribute('aria-current',String(currentRegion === space));
    }
  });
  show(-1,null,false);
  return {show, resize, hover, addMarkers, setCurtain:open=>{curtainOpen=open}, names:manifest.views.map(view=>view.name), reset:()=>show(currentView,currentRegion)};
}
