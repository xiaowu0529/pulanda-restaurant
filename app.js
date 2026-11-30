const views = [
  [7,"门头正视","outside"],[8,"入口与外摆","outside"],[9,"外摆正视","outside"],[10,"外摆转角","outside"],
  [11,"外摆座席","outside"],[12,"室内用餐区","inside"],[13,"靠墙座席","inside"],[14,"室内座席与吧台","inside"],[15,"半围合座席","inside"]
];
const plans = [[4,"平面布局"],[6,"效果图视角索引"]];
const page = number => "page-" + String(number).padStart(2,"0") + ".jpg";
const dialog = document.querySelector("#lightbox");
const large = document.querySelector("#large");
const stage = document.querySelector("#stage");
const zoom = document.querySelector("#zoom");
let items = views, index = 0;
function setZoom(value) {
  stage.classList.toggle("zoomed",value);
  stage.scrollTo(0,0);
  zoom.setAttribute("aria-pressed",String(value));
  zoom.textContent = value ? "适合屏幕" : "放大";
}
function show(position) {
  index = (position + items.length) % items.length;
  const [number, title] = items[index];
  large.src = page(number);
  large.alt = title;
  document.querySelector("#caption").textContent = title;
  document.querySelector("#counter").textContent = (index + 1) + " / " + items.length;
  setZoom(false);
}
function tiles(container, list) {
  container.replaceChildren(...list.map(([number,title], position) => {
    const button = document.createElement("button");
    const img = new Image();
    const label = document.createElement("span");
    button.className = "tile";
    button.type = "button";
    img.src = page(number);
    img.loading = "lazy";
    img.alt = "";
    label.textContent = title;
    button.append(img,label);
    button.addEventListener("click",() => {items = list; show(position); dialog.showModal();});
    return button;
  }));
}
const renderList = document.querySelector("#render-list");
tiles(renderList,views);
tiles(document.querySelector("#plan-list"),plans);
document.querySelectorAll("[data-filter]").forEach(button => button.addEventListener("click",() => {
  document.querySelectorAll("[data-filter]").forEach(el => el.setAttribute("aria-pressed",String(el === button)));
  tiles(renderList,button.dataset.filter === "all" ? views : views.filter(view => view[2] === button.dataset.filter));
}));
document.querySelector("#close").onclick = () => dialog.close();
document.querySelector("#prev").onclick = () => show(index - 1);
document.querySelector("#next").onclick = () => show(index + 1);
zoom.onclick = () => setZoom(zoom.getAttribute("aria-pressed") === "false");
dialog.addEventListener("keydown",event => {
  if (!stage.classList.contains("zoomed") && ["ArrowLeft","ArrowRight"].includes(event.key)) {
    event.preventDefault();
    show(index + (event.key === "ArrowLeft" ? -1 : 1));
  }
});
const start = document.querySelector("#start");
start.onclick = async () => {
  const status = document.querySelector("#model-message");
  start.disabled = true;
  status.textContent = "正在加载三维模型…";
  try {
    const { mount } = await import("./model.js?v=black-cut");
    await mount(document.querySelector("#viewer"), message => {status.textContent = message;});
    document.querySelector("#model-start").hidden = true;
    document.querySelector("#model-tools").hidden = false;
    document.querySelector("#view-picker").hidden = false;
  } catch (error) {
    console.error(error);
    status.textContent = "三维模型加载失败。请确认浏览器支持 WebGL，或稍后重试。";
    start.disabled = false;
  }
};

