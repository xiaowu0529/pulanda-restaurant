import * as THREE from "./three.module.min.js";
import { OrbitControls } from "./OrbitControls.js";

const base = "./";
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
  const context = new THREE.Group();
  mesh.add(context);
  const surroundings = new Set([1,10,11,12,25,30]);
  mesh.rotation.x = -Math.PI / 2;
  const instances = new Map();
  function walk(id, world, inherited, isContext = false) {
    const [shapes, children] = spec.definitions[id];
    shapes.forEach(shape => {
      const material = shape[0] < 0 ? inherited : shape[0];
      if (!instances.has(shape)) instances.set(shape,[new Map(),new Map()]);
      const batches = instances.get(shape)[isContext ? 1 : 0];
      if (!batches.has(material)) batches.set(material,[]);
      batches.get(material).push(world);
    });
    children.forEach(([nested, values, material], index) => {
      const local = new THREE.Matrix4().fromArray(values);
      walk(nested,new THREE.Matrix4().multiplyMatrices(world,local),material < 0 ? inherited : material,isContext || (id === spec.root && surroundings.has(index)));
    });
  }
  walk(spec.root,new THREE.Matrix4(),0);
  for (const [shape, layers] of instances) {
    const geometry = shapeGeometry(chunks,shape);
    for (const [layer, batches] of layers.entries()) for (const [mat, transforms] of batches) {
      const destination = layer ? context : mesh;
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
  context.visible = false;
  return {model:mesh,context};
}

export async function mount(viewport, progress) {
  const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:"high-performance"});
  try {
    const manifest = await (await request("manifest.json")).json();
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
    const {model,context} = buildModel(manifest,chunks,renderer);
    scene.add(model);
    const box = new THREE.Box3().setFromObject(model);
    if (box.isEmpty()) throw new Error("Empty model");
    const center = new THREE.Vector3(474,85,-510);
    const overviewCenter = box.getCenter(new THREE.Vector3());
    const ceilingCut = new THREE.Plane(new THREE.Vector3(0,-1,0),112);
    let overview = false;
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
      camera.updateProjectionMatrix();
      renderer.setSize(viewport.clientWidth,viewport.clientHeight,false);
      draw();
    };
    const frame = top => {
      renderer.clippingPlanes = top && !overview ? [ceilingCut] : [];
      const target = overview ? overviewCenter : center;
      controls.target.copy(target);
      const distant = (overview ? radius * 2.55 : top ? 805 : 735) * Math.max(1,0.92 / camera.aspect);
      const offset = top ? new THREE.Vector3(0,1,0.001) : new THREE.Vector3(-0.74,0.44,-1.35);
      camera.position.copy(target).addScaledVector(offset.normalize(),distant);
      controls.update();
      draw();
    };
    controls.addEventListener("change",draw);
    new ResizeObserver(resize).observe(viewport);
    document.querySelector("#reset").onclick = () => frame(false);
    document.querySelector("#top-view").onclick = () => frame(true);
    const scope = document.querySelector("#scope");
    scope.onclick = () => {
      overview = !overview;
      context.visible = overview;
      scope.textContent = overview ? "聚焦餐厅" : "全场模型";
      frame(false);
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
    frame(false);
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


