export const REGIONS={north:'北岬区',south:'南湾区'};
export const USES={film:'馆内影像配乐',class:'封闭课堂课件',web:'公开档案网视频配乐',stage:'剧场现场影像配乐'};
export const LAYERS={work:'作品层',master:'录音层'};
export const REASONS={covered:'本层有对应凭据且覆盖',use:'用途不在范围内',region:'地点不在范围内',date:'日期不在范围内',missing:'没有对应的范围凭据'};
export const ROUTES={hold:'暂缓，补齐缺口',advance:'两层均齐，进入演练下一步'};
function permission(id,title,object,issuer,use,region,from,to){
 return {id,title,object,issuer,kind:'permission',use,region,from,to};
}
function memo(id,title,object,issuer,text){return {id,title,object,issuer,kind:'memo',text};}
function pd(id,title,object,issuer,region){
 return {id,title,object,issuer,kind:'given-pd',region};
}
function scenario(id,title,master,request,workDocs,masterDocs,melody,bpm){
 const work=workDocs.find(d=>d.kind!=='memo').object;
 return {id,title,work,master,request:{...request,work,master},docs:{work:workDocs,master:masterDocs},melody,bpm};
}
const lead='2027-03-01',end='2027-09-30';
export const CASES=[
 scenario('snow','雪窗短曲','R07-B',{use:'film',region:'north',date:'2027-05-19'},
  [pd('W07-1','档案状态记录','W07','虚构北岬资料室','north'),memo('W07-2','节目单草样','W07','虚构策展组','已列曲名与作曲署名；这只是节目资料，没有权利状态说明。')],
  [permission('R07-1','版本使用回函','R07-A','虚构棱镜音馆','film','north',lead,end),permission('R07-2','版本使用回函','R07-B','虚构棱镜音馆','class','north',lead,end)],
  [60,64,67,64,62,60],92),
 scenario('copper','铜铃走廊','R18-A',{use:'stage',region:'north',date:'2027-06-11'},
  [memo('W18-1','创作与演奏简介','W18','虚构曲作者闻灯','我写了这首曲子，也负责演奏及制作为 R18-A 的录音。这份简介没有授予使用范围。'),permission('W18-2','作品使用书','W18','虚构曲作者闻灯（本案设定作品权利人）','stage','north',lead,end)],
  [permission('R18-1','录音使用书','R18-A','虚构曲作者闻灯（本案设定录音权利人）','stage','north','2027-05-01','2027-05-31'),memo('R18-2','目录页','R18-A','虚构铜钟剧场','由闻灯制作与授权；目录未填写许可证的使用期限，期限以授权原件为准。')],
  [67,65,62,65,69,67],116),
 scenario('river','橙河信号','R29-B',{use:'web',region:'south',date:'2027-07-01'},
  [permission('W29-1','作品使用书','W29','虚构向阳曲库（本案设定作品权利人）','web','north',lead,end),memo('W29-2','邮件往来摘记','W29','虚构南湾档案组','已申请南湾区的额外范围；尚无答复。这不是授权。')],
  [memo('R29-1','交付单','R29-B','虚构赤亭声音社','交付监听用文件，不载任何授权范围。'),permission('R29-2','录音使用书','R29-B','虚构赤亭声音社（本案设定录音权利人）','web','south',lead,end)],
  [65,69,70,72,69,65],108),
 scenario('leaf','纸叶序曲','R41-A',{use:'class',region:'south',date:'2027-09-30'},
  [memo('W41-1','展柜文字','W41','虚构活动策划组','计划在南湾教学，也列出作者名字；展柜文字不是授权。'),permission('W41-2','作品使用书','W41','虚构九枝曲库（本案设定作品权利人）','class','south',lead,end)],
  [permission('R41-1','录音使用书','R41-A','虚构白页制作组（本案设定录音权利人）','class','south','2027-06-01',end),permission('R41-2','录音使用书','R41-B','虚构白页制作组（本案设定录音权利人）','class','south','2027-06-01','2027-10-30')],
  [62,65,69,67,65,62],80),
];
export function summarize(d){
 if(d.kind==='memo')return d.text;
 if(d.kind==='given-pd')return '本虚构案件事先指定：此原作品在'+REGIONS[d.region]+'已在公有领域。本记录不涉及现代编曲或任何具体录音。无需根据年份推算。';
 return '仅就 '+d.object+' 授予：'+USES[d.use]+'；范围限 '+REGIONS[d.region]+'；'+d.from+' 至 '+d.to+'（含首尾）。不授权其他对象、用法、地区或日期。';
}
export function inspect(d,request,layer){
 if(!d||!request||!Object.hasOwn(LAYERS,layer)||d.object!==request[layer]||d.kind==='memo')return {matched:false,gaps:[]};
 if(d.kind==='given-pd')return layer==='work'?{matched:true,gaps:d.region===request.region?[]:['region']}:{matched:false,gaps:[]};
 if(d.kind!=='permission')return {matched:false,gaps:[]};
 const gaps=[];
 if(d.use!==request.use)gaps.push('use');
 if(d.region!==request.region)gaps.push('region');
 if(request.date<d.from||request.date>d.to)gaps.push('date');
 return {matched:true,gaps};
}
export const blank=()=>({work:{doc:'',reason:''},master:{doc:'',reason:''},route:''});
export function assess(c,answer){
 const layers={};
 for(const [layer,list] of Object.entries(c.docs)){
  // In this training deck, exactly one authenticated scope/status document can resolve each target layer.
  const reference=list.find(d=>inspect(d,c.request,layer).matched);
  const evidence=inspect(reference,c.request,layer),expected=evidence.matched?(evidence.gaps[0]??'covered'):'missing';
  const submitted=answer?.[layer];
  layers[layer]={reference,expected,evidenceOk:Boolean(reference)&&submitted?.doc===reference.id,reasonOk:submitted?.reason===expected};
 }
 const expectedRoute=Object.values(layers).every(x=>x.expected==='covered')?'advance':'hold';
 const routeOk=answer?.route===expectedRoute;
 return {layers,expectedRoute,routeOk,pass:routeOk&&Object.values(layers).every(x=>x.evidenceOk&&x.reasonOk)};
}
export function sample(c,take){
 if(take!=='A'&&take!=='B')return [];
 const t=60/c.bpm/2,gap=[0,1,2,4,5,6];
 return c.melody.map((m,i)=>({midi:m,hz:440*2**((m-69)/12),time:gap[i]*t,duration:t*(take==='A'?.80:.61),type:take==='A'?'triangle':'sine',accent:take==='A'?(i%3===0?.16:.10):(i%3===1?.14:.09)}));
}
