export const draftKey='pulanda-workspace-v1';
const half=Math.PI;
const sides=[[-25,-9,-half/2],[-25,9,-half/2],[25,-9,half/2],[25,9,half/2]];
const ends=[[-9,-24,0],[9,-24,0],[-9,24,half],[9,24,half]];
export const types={
  dining:{label:'四人方桌',width:33,depth:38,seats:sides},
  center:{label:'四人餐桌',width:32,depth:35,seats:ends},
  wall:{label:'靠墙餐桌',width:29,depth:33,seats:[[-25,0,-half/2]]},
  entry:{label:'入口四人桌',width:34,depth:37,seats:sides},
  side:{label:'双人餐桌',width:28,depth:27,seats:[[-7,23,half],[8,23,half]]},
  terrace:{label:'外摆四人桌',width:31,depth:39,outdoor:true,seats:sides},
  terracePair:{label:'外摆双人桌',width:32,depth:28,outdoor:true,seats:[[-24,0,-half/2],[24,0,half/2]]},
  round:{label:'外摆圆桌',width:39,depth:39,round:true,outdoor:true,seats:Array.from({length:4},(_,i)=>{
    const a=half/4+i*half/2;return [Math.sin(a)*27,-Math.cos(a)*27,a];
  })}
};
const positions=[
  ...[375,421,475].map(y=>['dining',405,y]),
  ...[411,496].flatMap(y=>[509,567].map(x=>['center',x,y])),
  ...[379,444,506].map(y=>['wall',666,y]),
  ...[582,654].map(x=>['entry',x,736]),
  ...[555,618,682].map(x=>['side',x,641]),
  ...[166,248,328,407].map(x=>['terrace',x,1140]),
  ...[166,296].map(x=>['terracePair',x,1069]),
  ...[531,643].map(x=>['round',x,1120])
];
export const defaultTables=positions.map(([type,x,y],i)=>({id:'table-'+(i+1),type,x,y,angle:0}));
export function validConfig(input){
  if(!input || input.version!==1 || !Array.isArray(input.tables) || input.tables.length>180) throw Error('无法读取此项目配置');
  const ids=new Set();
  const tables=input.tables.map(({id,type,x,y,angle})=>{
    if(typeof id!=='string' || ids.has(id) || !Object.hasOwn(types,type)
       || ![x,y,angle].every(Number.isFinite) || x<95 || x>728 || y<245 || y>1192) throw Error('项目配置含无效餐桌');
    ids.add(id);
    return {id,type,x,y,angle:angle%360};
  });
  const trim=(text,max)=>typeof text==='string'?text.slice(0,max):undefined;
  const picture=item=>item && typeof item.title==='string' && (
    /^render-\d{2}\.webp$/.test(item.file||'') || /^data:image\/jpeg;base64,[\w+/=]+$/.test(item.src||'') && item.src.length<=520000
  );
  const spaces=Object.fromEntries(Object.entries(input.spaces||{}).filter(([id])=>/^0[1-5]$/.test(id)).map(([id,value])=>
    [id,{title:trim(value?.title,60),note:trim(value?.note,500),
      materials:Array.isArray(value?.materials)?value.materials.slice(0,12).filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&/^#[\da-f]{6}$/i.test(x[1])).map(([name,color])=>[trim(name,60),color]):undefined,
      pictures:Array.isArray(value?.pictures)?value.pictures.slice(0,24).filter(picture).map(({file,src,title})=>({file:src?undefined:file,src:/^data:image\/jpeg;base64,[\w+/=]+$/.test(src||'')&&src.length<=520000?src:undefined,title:trim(title,100)})):undefined}]));
  return {version:1,tables,spaces,title:trim(input.title,80),subtitle:trim(input.subtitle,100)};
}
export const isLocal=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
export const pictureURL=picture=>picture?.src || (picture?.file ? './assets/'+picture.file : '');
export function tablePosition(table,x,y){
  const outdoor=types[table.type].outdoor;
  return {x:Math.round(Math.min(701,Math.max(outdoor?120:326,x))),y:Math.round(Math.min(outdoor?1155:761,Math.max(outdoor?1065:314,y)))};
}
