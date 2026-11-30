import * as THREE from "./three.module.min.js";
import { OrbitControls } from "./OrbitControls.js";

const base = "./";
const savedViews = [{"name":"左侧外立面","eye":[1112.0475537,1421.7342178,99.1959064],"target":[-1568.0138474,-1087.7943531,-84.7428975],"up":[-0.0365232,-0.0341992,0.9987474],"fov":35.0,"plane":[],"hidden":[]},{"name":"外立面","eye":[465.0999181,1283.9476253,144.4607526],"target":[622.2898956,-2386.4452225,11.0294982],"up":[0.001553,-0.0362629,0.9993411],"fov":35.0,"plane":[],"hidden":[]},{"name":"左侧剖面","eye":[1099.8587803,527.3871904,91.2950947],"target":[-2556.6452237,152.9603496,27.426044],"up":[-0.0172834,-0.0017698,0.9998491],"fov":35.0,"plane":[-1.0,-0.0,-0.0,661.8977098],"hidden":[]},{"name":"右侧剖面","eye":[-86.3333487,650.3586575,87.6613256],"target":[3399.9188501,-508.9761674,-39.9498651],"up":[0.0329394,-0.0109538,0.9993973],"fov":35.0,"plane":[1.0,-0.0,0.0,-275.1027111],"hidden":[]},{"name":"明档口","eye":[476.5729071,630.8113311,61.3836036],"target":[707.3652383,-3037.9727408,28.9093238],"up":[0.0005546,-0.0088163,0.999961],"fov":35.0,"plane":[],"hidden":[]},{"name":"横剖图","eye":[501.9765143,1443.0680798,753.8433268],"target":[433.8723091,-1795.1608235,-1611.2758482],"up":[-0.0123999,-0.5895932,0.8076051],"fov":35.0,"plane":[-0.0,-0.0,-1.0,117.6268556],"hidden":[8]},{"name":"顶部造型详图","eye":[553.8920015,1438.6050964,-151.6092742],"target":[269.3888514,-2356.2899177,1114.2434481],"up":[0.0235966,0.314747,0.9488822],"fov":35.0,"plane":[],"hidden":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,25,26,27,28,29,30]}];
const outsideView = {name:"外摆区",eye:[955,1420,182],target:[417,1095,30],up:[0,0,1],fov:42,plane:[],hidden:[1,25]};
const views = [...savedViews,outsideView];
const toWeb = ([x,y,z]) => new THREE.Vector3(x,z,-y);

async function request(name) {
  const response = await fetch(base + name);
  if (!response.ok) throw new Error("Asset request failed: " + name);
  return response;
}
function shapeGeometry(chunks, shape) {
  const [, chunk, offset, count, stride] = shape;
  const array = new Float32Array(chunks[chunk],offset,count * stride);
  const data = new THREE.InterleavedBuffer(array,stride);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.InterleavedBufferAttribute(data,3,0));
  if (stride === 5) geometry.setAttribute("uv",new THREE.InterleavedBufferAttribute(data,2,3));
  geometry.computeVertexNormals();
  return geometry;
}
function buildModel(spec, chunks, renderer) {
  const loader = new THREE.TextureLoader();
  const maps = new Map();
  const materials = spec.materials.map(({color,opacity,texture,cutout}) => {
    let map = null;
    if (texture) {
      if (!maps.has(texture)) {
        const image = loader.load(base + texture);
        image.colorSpace = THREE.SRGBColorSpace;
        image.wrapS = image.wrapT = THREE.RepeatWrapping;
        image.anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
        maps.set(texture,image);
      }
      map = maps.get(texture);
    }
    return new THREE.MeshLambertMaterial({
      color: map ? 0xffffff : new THREE.Color().setRGB(...color.map(value => value / 255),THREE.SRGBColorSpace),
      side: THREE.DoubleSide, map, opacity, transparent: opacity < 0.99,
      alphaTest: cutout ? 0.42 : 0, depthWrite: opacity >= 0.99
    });
  });
  const mesh = new THREE.Group();
  const parts = new Map();
  const visibleIn = new Map();
  mesh.rotation.x = -Math.PI / 2;
  const instances = new Map();
  function walk(id, world, inherited, rootIndex = -1) {
    const [shapes, children] = spec.definitions[id];
    shapes.forEach(shape => {
      const material = shape[0] < 0 ? inherited : shape[0];
      if (!visibleIn.has(rootIndex)) {
        const hidden = views.map(view => view.hidden.includes(rootIndex));
        visibleIn.set(rootIndex,hidden.map(Boolean).map(Number).join("") + Number(rootIndex === 1 || rootIndex === 25));
      }
      const signature = visibleIn.get(rootIndex);
      if (!instances.has(shape)) instances.set(shape,new Map());
      const layers = instances.get(shape);
      if (!layers.has(signature)) layers.set(signature,new Map());
      const batches = layers.get(signature);
      if (!batches.has(material)) batches.set(material,[]);
      batches.get(material).push(world);
    });
    children.forEach(([nested, values, material], index) => {
      const local = new THREE.Matrix4().fromArray(values);
      walk(nested,new THREE.Matrix4().multiplyMatrices(world,local),material < 0 ? inherited : material,id === spec.root ? index : rootIndex);
    });
  }
  walk(spec.root,new THREE.Matrix4(),0);
  for (const [shape, layers] of instances) {
    const geometry = shapeGeometry(chunks,shape);
    for (const [layer, batches] of layers.entries()) for (const [mat, transforms] of batches) {
      if (!parts.has(layer)) {
        const part = new THREE.Group();
        mesh.add(part);
        parts.set(layer,part);
      }
      const destination = parts.get(layer);
      const material = materials[mat];
      const positive = transforms.filter(matrix => matrix.determinant() >= 0);
      if (positive.length > 1 && !material.transparent) {
        const batch = new THREE.InstancedMesh(geometry,material,positive.length);
        positive.forEach((matrix,index) => batch.setMatrixAt(index,matrix));
        batch.computeBoundingBox();
        destination.add(batch);
      }
      for (const matrix of transforms) {
        if (positive.length > 1 && !material.transparent && matrix.determinant() >= 0) continue;
        const part = new THREE.Mesh(geometry,material);
        part.matrixAutoUpdate = false;
        part.matrix.copy(matrix);
        destination.add(part);
      }
    }
  }
  return {model:mesh,parts};
}

function buildSectionFills(spec) {
  const material = new THREE.MeshBasicMaterial({
    color:0x000000, side:THREE.DoubleSide, toneMapped:false
  });
  return new Map(Object.entries(spec).map(([index,vertices]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    const mesh = new THREE.Mesh(geometry,material);
    mesh.visible = false;
    return [Number(index),mesh];
  }));
}

export async function mount(viewport, progress) {
  const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:"high-performance"});
  try {
    const [manifest, sectionGeometry] = await Promise.all([
      request("manifest.json").then(response => response.json()),
      request("section-fills.json?v=black-cut").then(response => response.json())
    ]);
    let loaded = 0;
    const chunks = await Promise.all(Array.from({length:manifest.chunks},async (_,index) => {
      const file = "geometry-" + String(index).padStart(2,"0") + ".bin";
      const response = await request(file);
      const buffer = await response.arrayBuffer();
      progress("正在加载三维模型 " + ++loaded + " / " + manifest.chunks);
      return buffer;
    }));
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xded7cc);
    scene.add(new THREE.HemisphereLight(0xfff8eb,0xc2aca1,1.32));
    const light = new THREE.DirectionalLight(0xfff5e8,1.45);
    light.position.set(300,500,250);
    scene.add(light);
    const {model,parts} = buildModel(manifest,chunks,renderer);
    scene.add(model);
    const box = new THREE.Box3().setFromObject(model);
    if (box.isEmpty()) throw new Error("Empty model");
    const sectionFills = buildSectionFills(sectionGeometry);
    sectionFills.forEach(mesh => scene.add(mesh));
    const showSectionFill = index => {
      sectionFills.forEach((mesh,sceneIndex) => { mesh.visible = sceneIndex === index; });
    };
    const center = toWeb([425,675,80]);
    const overviewCenter = box.getCenter(new THREE.Vector3());
    const ceilingCut = new THREE.Plane(new THREE.Vector3(0,-1,0),112);
    let overview = false;
    let currentView = 0;
    const select = document.querySelector("#saved-view");
    const scope = document.querySelector("#scope");
    const radius = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius,1);
    const camera = new THREE.PerspectiveCamera(47,1,Math.max(radius / 2000,0.1),radius * 35);
    renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
    renderer.domElement.setAttribute("aria-label","餐厅三维模型");
    renderer.domElement.id = "model-canvas";
    viewport.prepend(renderer.domElement);
    const controls = new OrbitControls(camera,renderer.domElement);
    controls.minDistance = radius / 180;
    controls.maxDistance = radius * 10;
    controls.zoomToCursor = true;
    const draw = () => renderer.render(scene,camera);
    const resize = () => {
      camera.aspect = viewport.clientWidth / Math.max(1,viewport.clientHeight);
      setFov();
      renderer.setSize(viewport.clientWidth,viewport.clientHeight,false);
      draw();
    };
    function setFov() {
      const fov = currentView < 0 ? 47 : views[currentView].fov;
      const scale = currentView < 0 ? 1 : Math.max(1,1.36 / camera.aspect);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * scale));
      camera.updateProjectionMatrix();
    }
    function showParts() {
      parts.forEach((part,signature) => {
        const index = currentView < 0 ? views.length : currentView;
        part.visible = (overview || signature[index] === "0");
      });
    }
    function showView(index) {
      const view = views[index];
      currentView = index; showSectionFill(index);
      overview = false;
      select.value = String(index);
      scope.textContent = "全场模型";
      showParts();
      const eye = toWeb(view.eye);
      const direction = toWeb(view.target).sub(eye).normalize();
      const distance = Math.max(35,center.clone().sub(eye).dot(direction));
      camera.position.copy(eye);
      camera.up.copy(toWeb(view.up).normalize());
      controls.target.copy(eye).addScaledVector(direction,distance);
      renderer.clippingPlanes = view.plane.length
        ? [new THREE.Plane(toWeb(view.plane),view.plane[3]).normalize()]
        : [];
      setFov();
      controls.update();
      draw();
    }
    function frame(top) {
      currentView = -1; showSectionFill(-1);
      select.value = "";
      showParts();
      renderer.clippingPlanes = top && !overview ? [ceilingCut] : [];
      const target = overview ? overviewCenter : center;
      controls.target.copy(target);
      const distant = (overview ? radius * 2.55 : 1200) * Math.max(1,0.96 / camera.aspect);
      const offset = top ? new THREE.Vector3(0,1,0.001) : new THREE.Vector3(0.82,0.32,-1.35);
      camera.up.set(0,1,0);
      camera.position.copy(target).addScaledVector(offset.normalize(),distant);
      setFov();
      controls.update();
      draw();
    }
    controls.addEventListener("change",draw);
    new ResizeObserver(resize).observe(viewport);
    select.replaceChildren(new Option("自定义视角",""),...views.map((view,index) => new Option(view.name,String(index))));
    select.addEventListener("change",() => {
      if (select.value === "") frame(false);
      else showView(Number(select.value));
    });
    document.querySelector("#reset").onclick = () => showView(currentView < 0 ? 0 : currentView);
    document.querySelector("#top-view").onclick = () => {
      overview = false;
      scope.textContent = "全场模型";
      frame(true);
    };
    scope.onclick = () => {
      if (overview) showView(0);
      else {
        overview = true;
        scope.textContent = "聚焦餐厅";
        frame(false);
      }
    };
    const full = document.querySelector("#full");
    full.onclick = async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (viewport.requestFullscreen) await viewport.requestFullscreen();
      else {
        const expanded = viewport.classList.toggle("expanded");
        document.body.classList.toggle("model-expanded",expanded);
        full.textContent = expanded ? "退出全屏" : "全屏";
      }
    };
    document.addEventListener("fullscreenchange",() => {full.textContent = document.fullscreenElement ? "退出全屏" : "全屏";});
    resize();
    showView(0);
    THREE.DefaultLoadingManager.onLoad = draw;
    const refresh = setInterval(draw,350);
    setTimeout(() => clearInterval(refresh),12000);
    viewport.querySelector(".poster").remove();
  } catch (error) {
    renderer.domElement.remove();
    renderer.dispose();
    throw error;
  }
}


