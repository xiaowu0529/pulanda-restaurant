const picture = (page,title) => ({file:'render-' + String(page).padStart(2,'0') + '.webp',title});
const front = picture(7,'门头正立面');
const approach = picture(8,'入口与外摆');
const terraceFront = picture(9,'外摆正视');
const terraceCorner = picture(10,'外摆转角');
const terraceSeats = picture(11,'外摆就餐区');
const diningFront = picture(12,'主餐区 · 朝向明档');
const diningWall = picture(13,'主餐区 · 主题墙');
const diningBack = picture(14,'主餐区 · 朝向卡座');
const booths = picture(15,'卡座局部');

export const project = {
  pictures:[front,approach,terraceFront,terraceCorner,terraceSeats,diningFront,diningWall,diningBack,booths],
  spaces:[
    {number:'01',title:'门头与入口',plan:[62.3,32.5],position:[603,725,43],region:[490,728,600,845],pictures:[front,approach],
      note:'从商场通道看向餐厅入口，发光顶篷、品牌招牌与入口绿植共同形成门头。',materials:[['木色饰面','#9b7150'],['暖白灯面','#e8d09d']]},
    {number:'02',title:'外摆就餐区',plan:[57.5,7.6],position:[408,1113,38],region:[95,728,1045,1192],viewDistance:840,pictures:[approach,terraceFront,terraceCorner,terraceSeats],
      note:'独立外摆区与入口隔通道相望。长条座区沿廊道展开，种植槽和木格构围合就餐空间。',materials:[['木饰面','#9b7150'],['红棕色座面','#914941'],['绿植','#4d5a3d']]},
    {number:'03',title:'主餐区',plan:[66.0,61.5],position:[520,449,48],region:[322,728,255,600],viewDistance:620,pictures:[diningFront,diningWall,diningBack],
      note:'主餐区以独立餐桌和沿墙座席组织。暖色吊灯、主题墙与蓝色座椅形成室内主要视觉层次。',materials:[['木色家具','#a27a54'],['蓝色座面','#36516e'],['灰色地面','#68635e']]},
    {number:'04',title:'吧台与明档',plan:[51.0,42.5],position:[355,700,52],region:[210,490,600,797],pictures:[diningFront,diningBack],
      note:'从主餐区可看到蓝色档口上楣与开放的出餐界面。平面热点标示入口侧吧台。',materials:[['蓝色档口饰面','#28456a'],['红棕墙砖','#81463a']]},
    {number:'05',title:'卡座',plan:[43.5,62.4],position:[268,449,57],region:[210,322,285,600],pictures:[booths,diningBack],
      note:'沿墙卡座以帘布和木饰面划分就餐空间，暖光照亮背墙与座席。',materials:[['木色饰面','#997550'],['暖棕帘布','#8d6e4c'],['红棕色座面','#7b4239']]}
  ]
};
