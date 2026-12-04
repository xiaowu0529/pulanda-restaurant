import { project } from './project.js';
import { draftKey,isLocal,validConfig,pictureURL } from './layout.js';

let config;
const draft=isLocal && new URLSearchParams(location.search).has('draft');
const layoutEditing=draft && new URLSearchParams(location.search).has('layout') && parent!==window;
try {
  const input=draft ? JSON.parse(localStorage.getItem(draftKey) || 'null') : await fetch('./client-project.json').then(r=>r.ok?r.json():null);
  if(input) config=validConfig(input);
} catch {}
if(config){
  if(config.title?.trim()) document.getElementById('brand-name').textContent=config.title;
  if(config.subtitle!==undefined) document.getElementById('brand-subtitle').textContent=config.subtitle;
  for(const space of project.spaces){
    const value=config.spaces[space.number];
    if(value?.title?.trim()) space.title=value.title;
    if(value?.note!==undefined) space.note=value.note;
    if(value?.pictures) space.pictures=value.pictures;
  }
  if(Object.values(config.spaces).some(space=>space.pictures)){
    const known=new Set();
    project.pictures=project.spaces.flatMap(space=>space.pictures).filter(picture=>{
      const key=pictureURL(picture);
      if(known.has(key))return false;
      known.add(key);return true;
    });
  }
}

const get = id => document.getElementById(id);
const stage = document.querySelector('.stage');
const image = get('image');
const dialog = get('lightbox');
const plan = {file:'plan.webp', title:'平面布置图'};
const modeButtons = [...document.querySelectorAll('[data-mode]')].filter(element => element.tagName === 'BUTTON');
const all = {title:'全店概览', note:'选择模型上的热点，查看对应空间和原方案效果图。', pictures:project.pictures, materials:[]};
const spaces = [all,...project.spaces];
let selection = all;
let mode = 'model';
let pictureIndex = 0;
let tour;
let tourRequest;
const spaceButtons = new Map();
const planPins = new Map();
const editing = ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  && new URLSearchParams(location.search).has('edit');
const paletteOverrides = await fetch('./palette.json').then(response=>response.ok ? response.json() : {}).catch(()=>({}));
if (editing) {
  try { Object.assign(paletteOverrides,JSON.parse(localStorage.getItem('restaurant-palette') || '{}')); } catch {}
}
for (const space of project.spaces) {
  space.materials=space.materials.map(([name,color],index)=>{
    const entry=paletteOverrides[space.number]?.[index];
    return typeof entry?.[0]==='string' && /^#[\da-f]{6}$/i.test(entry?.[1]) ? entry : [name,color];
  });
  if(config?.spaces[space.number]?.materials) space.materials=config.spaces[space.number].materials;
}
const overviewHint = matchMedia('(hover: none)').matches
  ? '点选空间 · 拖动旋转 · 双指缩放'
  : '悬停预览 · 点击进入 · 拖动旋转 · 缩放浏览';

function showHover(space) {
  for (const [entry,button] of spaceButtons) button.classList.toggle('is-hovered',entry===space);
  if (mode === 'model' && selection===all) {
    get('caption').textContent=space?.title || overviewHint;
  }
  get('hover-materials').hidden=!space;
  if (space) showMaterials(space,get('hover-materials'));
}

function showMaterials(space,target=get('materials')) {
  target.replaceChildren(...space.materials.map(([name,color],index) => {
    const item=document.createElement('li');
    if (editing && target.id==='materials') {
      const label=document.createElement('input');
      label.value=name;
      label.setAttribute('aria-label','材质名称 '+(index+1));
      const swatch=document.createElement('input');
      swatch.type='color'; swatch.value=color;
      swatch.setAttribute('aria-label','材质颜色 '+(index+1));
      function save() {
        space.materials[index]=[label.value.trim() || name,swatch.value];
        paletteOverrides[space.number]=space.materials;
        localStorage.setItem('restaurant-palette',JSON.stringify(paletteOverrides));
      }
      label.addEventListener('change',save);
      swatch.addEventListener('input',save);
      item.append(swatch,label);
    } else {
      const swatch=document.createElement('i');
      swatch.style.background=color;
      swatch.setAttribute('aria-hidden','true');
      item.append(swatch,name);
    }
    return item;
  }));
}

function select(space, switchToImages = false) {
  const changed = selection !== space;
  selection = space;
  pictureIndex = 0;
  if (switchToImages) mode = 'render';
  if (tour && (changed || mode === 'model')) {
    get('views').value = '-1';
    tour.show(-1, selection.position ? selection : null, mode === 'model');
    get('curtain').setAttribute('aria-pressed',String(selection.number==='05'));
  }
  update();
}

for (const space of spaces) {
  const button = document.createElement('button');
  button.type = 'button';
  button.append(space.title);
  if (space.number) {
    const number = document.createElement('span');
    number.textContent = space.number;
    number.setAttribute('aria-hidden','true');
    button.append(number);
  }
  button.addEventListener('click',()=>select(space));
  button.addEventListener('pointerenter',event=>{if(mode==='model' && event.pointerType==='mouse') tour?.hover(space===all?null:space)});
  button.addEventListener('pointerleave',()=>tour?.hover(null));
  button.addEventListener('focus',()=>{if(mode==='model')tour?.hover(space===all?null:space)});
  button.addEventListener('blur',()=>tour?.hover(null));
  get('spaces').append(button);
  spaceButtons.set(space,button);
  if (!space.plan) continue;
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.textContent = space.number;
  pin.title = space.title;
  pin.setAttribute('aria-label',space.title);
  pin.style.left = space.plan[0] + '%';
  pin.style.top = space.plan[1] + '%';
  pin.addEventListener('click',()=>select(space,true));
  get('hotspots').append(pin);
  planPins.set(space,pin);
}

function layoutPins() {
  if (mode !== 'plan' || !image.naturalWidth) return;
  const scale = Math.min(image.clientWidth/image.naturalWidth,image.clientHeight/image.naturalHeight);
  const width = image.naturalWidth*scale;
  const height = image.naturalHeight*scale;
  Object.assign(get('hotspots').style,{
    width:width+'px',height:height+'px',
    left:(image.clientWidth-width)/2+'px',top:(image.clientHeight-height)/2+'px'
  });
}
image.addEventListener('load',layoutPins);
new ResizeObserver(layoutPins).observe(get('images'));

function currentPicture() {
  return mode === 'plan' ? plan : selection.pictures[pictureIndex];
}

function update() {
  stage.dataset.mode = mode;
  const isolate = mode === 'model' && selection !== all;
  document.querySelector('.workspace').classList.toggle('is-isolated',isolate);
  for (const button of modeButtons) button.setAttribute('aria-pressed',String(button.dataset.mode === mode));
  for (const [space,button] of spaceButtons) button.setAttribute('aria-current',String(space === selection));
  for (const [space,pin] of planPins) pin.setAttribute('aria-current',String(space === selection));
  get('detail-title').textContent = selection.title;
  get('detail-note').textContent = selection.note;
  showMaterials(selection);
  if(mode!=='model')get('hover-materials').hidden=true;
  const modelMode = mode === 'model';
  get('images').hidden = modelMode;
  get('hotspots').hidden = mode !== 'plan';
  get('model').hidden = !modelMode;
  get('model-tools').hidden = !modelMode || !tour;
  get('model-status').hidden = !modelMode || Boolean(tour);
  get('paging').hidden = mode !== 'render' || selection.pictures.length < 2;
  get('space-gallery').hidden = !modelMode || selection === all || !selection.pictures.length;
  get('side-gallery').hidden = !isolate || !selection.pictures.length;
  get('curtain').hidden = !isolate || selection.number !== '05';
  get('reset').textContent = isolate ? '返回全店' : '复位视角';
  if (modelMode) {
    get('caption').textContent = selection === all ? overviewHint : selection.title;
    if (isolate && selection.pictures.length) {
      const current=currentPicture();
      get('side-image').src=pictureURL(current);
      get('side-image').alt=current.title;
      get('side-caption').textContent=current.title+' · '+(pictureIndex+1)+' / '+selection.pictures.length;
    }
    if (dialog.open) fillLightbox();
    return;
  }
  const current = currentPicture();
  get('zoom').hidden=!current;
  if(!current){get('caption').textContent='暂无效果图';return;}
  image.src = pictureURL(current);
  image.alt = current.title;
  get('caption').textContent = current.title;
  get('counter').textContent = (pictureIndex + 1) + ' / ' + selection.pictures.length;
  if (dialog.open) fillLightbox();
}

function fillLightbox() {
  const current = currentPicture();
  if(!current)return;
  get('large-image').src = pictureURL(current);
  get('large-image').alt = current.title;
  const single = mode === 'plan' || selection.pictures.length < 2;
  get('large-prev').hidden = single;
  get('large-next').hidden = single;
}

function movePicture(delta) {
  if (mode !== 'render' && (mode !== 'model' || selection===all)) return;
  const count = selection.pictures.length;
  pictureIndex = (pictureIndex + delta + count) % count;
  update();
}
get('previous').addEventListener('click',()=>movePicture(-1));
get('next').addEventListener('click',()=>movePicture(1));
get('large-prev').addEventListener('click',()=>movePicture(-1));
get('large-next').addEventListener('click',()=>movePicture(1));
get('side-prev').addEventListener('click',()=>movePicture(-1));
get('side-next').addEventListener('click',()=>movePicture(1));
function openLightbox() {
  fillLightbox();
  dialog.showModal();
  get('close').focus();
}
get('zoom').addEventListener('click',openLightbox);
get('side-zoom').addEventListener('click',openLightbox);
get('close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('keydown',event=>{
  if (event.key === 'ArrowLeft') movePicture(-1);
  if (event.key === 'ArrowRight') movePicture(1);
});

async function loadModel() {
  if (tour) {
    tour.resize();
    return;
  }
  if (tourRequest) return;
  const status = get('model-status');
  status.textContent = '正在载入 SketchUp 模型…';
  const send=(event,data)=>parent.postMessage({kind:'pulanda-layout',event,...data},location.origin);
  const editor=layoutEditing ? {
    select:id=>{get('delete-3d').hidden=false;get('delete-3d').onclick=()=>send('delete',{id});},
    move:(id,x,y)=>send('move',{id,x,y})
  } : null;
  tourRequest = import('./model.js').then(module=>module.createTour(get('model'),select,showHover,()=>select(all),config?.tables,editor));
  try {
    tour = await tourRequest;
    const views = get('views');
    views.append(new Option('空间轴测','-1'));
    tour.names.forEach((name,index)=>{if(name) views.append(new Option(name,String(index)))});
    tour.addMarkers(project.spaces);
    tour.show(-1,selection.position ? selection : null,false);
    get('curtain').setAttribute('aria-pressed',String(selection.number==='05'));
    update();
  } catch (error) {
    console.error(error);
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重试';
    retry.addEventListener('click',loadModel);
    status.replaceChildren('三维模型未能载入。可继续浏览效果图和平面图。 ',retry);
  } finally {
    tourRequest = null;
  }
}
for (const button of modeButtons) button.addEventListener('click',()=>{
  mode = button.dataset.mode;
  update();
  if (mode === 'model') loadModel();
});
get('views').addEventListener('change',event=>{
  selection = all;
  pictureIndex = 0;
  tour.show(Number(event.target.value));
  update();
});
get('reset').addEventListener('click',()=>selection===all ? tour.reset() : select(all));
get('curtain').addEventListener('click',event=>{
  const open=event.currentTarget.getAttribute('aria-pressed')!=='true';
  event.currentTarget.setAttribute('aria-pressed',String(open));
  tour.setCurtain(open);
});
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && !dialog.open && mode==='model' && selection!==all) select(all);
});
get('space-gallery').addEventListener('click',()=>select(selection,true));
get('export-palette').hidden=!editing;
get('export-palette').addEventListener('click',()=>{
  const href=URL.createObjectURL(new Blob([JSON.stringify(paletteOverrides,null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=href; link.download='palette.json'; link.click();
  setTimeout(()=>URL.revokeObjectURL(href),1000);
});
update();
loadModel();
