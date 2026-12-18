export const TRADITION=Object.freeze({name:'Uilleann piping',scope:'爱尔兰 uilleann 风笛实践',background:'https://ich.unesco.org/en/RL/uilleann-piping-01264'});
const c=(title,short,english)=>Object.freeze({title,short,english});
export const PLACES=Object.freeze({
 studio:c('都柏林 · ITMA 文献录制','文献录制','ARCHIVE STUDIO'),
 festival:c('阿马 · William Kennedy 风笛音乐节剧场','音乐节剧场','FESTIVAL THEATRE'),
 dance:c('社区舞会 · 未附具名录制证据','舞会假设','UNVERIFIED DANCE'),
 poetry:c('都柏林 · ITMA／Poetry Ireland 诗乐现场','诗乐现场','POETRY & MUSIC'),
 release:c('Poetry Day Ireland 2020 · 发布条目','网页发布','WEB RELEASE'),
 recital:c('Miltown Malbay · Willie Clancy 暑期学校午间独奏','午间独奏','COMMUNITY RECITAL')
});
function record(id,title,display,credit,venue,source,field,actual,access,catalogue,rights,series){
 return Object.freeze({id,title,display,credit,venue,source,field,actual,access,catalogue,rights,series});
}
const rightsListed='馆方选集中标注 In Copyright，并说明演者同意馆方在线呈现；本游戏没有获得转用许可。';
export const ITEMS=Object.freeze({
 browne:record('browne','Munster buttermilk, jig','Munster buttermilk','Peter Browne · uilleann pipes','studio','browne-source','1995-studio',
  '1995 年 6 月 20 日；Irish Traditional Music Archive，63 Merrion Square，Dublin 2。',
  'https://www.itma.ie/playlists/itma-studio-recordings-1994-1995/','https://itmacatalogues.ie/Portal/Default/en-GB/RecordView/Index/19593',rightsListed,'ITMA 36-ITMA-SVHS'),
 hannan:record('hannan','Gorman’s reel ; Dinny O’Brien’s reel','Gorman’s reel / Dinny O’Brien’s reel',
  'Robbie Hannan · uilleann pipes；Dermot McLaughlin · fiddle','festival','hannan-source','2006-theatre',
  '2006 年 11 月 18 日；第 13 届 William Kennedy Piping Festival，Market Place Theatre，Armagh。',
  'https://www.itma.ie/playlists/hannan-mclaughlin/','https://itmacatalogues.ie/Portal/Default/en-GB/RecordView/Index/19754',rightsListed,'ITMA 294-ITMA-DVCAM'),
 moran:record('moran','The green linnet, air','The green linnet','Jimmy O’Brien Moran · uilleann pipes','recital','moran-source','2011-hall',
  '2011 年 7 月 8 日；Willie Clancy Summer School，Halla an Phobail（Community Hall），Miltown Malbay，Co Clare。',
  'https://www.itma.ie/playlists/dunne-and-obrien-moran/','https://itmacatalogues.ie/Portal/Default/en-GB/RecordView/Index/21310',rightsListed,'ITMA 515-ITMA-DVD'),
 keane:record('keane','Fáinne Geal an Lae','Fáinne Geal an Lae',
  'Tommy Keane · uilleann pipes；同场诗人 Mary O’Malley','poetry','keane-source','2018-event',
  '2018 年 6 月 20 日；Soul Clap Its Hands and Sing，Poetry Ireland 总部，Parnell Square，Dublin。档案于 2020 年 Poetry Day Ireland 活动呈现。',
  'https://www.itma.ie/blog/poetry-day-ireland-2020-mary-omalley-tommy-keane/',null,
  'ITMA 说明 Mary O’Malley 和 Tommy Keane 同意馆方分享所列读诗与奏曲；来源没有提供通用的第三方转用许可。','ITMA／Poetry Ireland 活动录像摘录')
});
function source(title,tag,what,link,aux=null){return Object.freeze({title,tag,what,link,aux});}
export const SOURCES=Object.freeze({
 'browne-source':source('ITMA Studio Video Recordings, 1994 & 1995','馆方选集 ＋ 原始条目 19593',
  'ITMA 说明录制系列为记录演奏材料与技法而设。原始条目的创作地点为 63 Merrion Square 的馆内录制空间，日期为 1995 年 6 月 20 日；内容列表明确列出 Peter Browne 的这首吉格。',
  ITEMS.browne.access,ITEMS.browne.catalogue),
 'hannan-source':source('Robbie Hannan & Dermot McLaughlin at the William Kennedy Piping Festival 2006','馆方选集 ＋ 原始条目 19754',
  '馆方发布页列出两首 reel 的合奏，明确说明这是风笛与小提琴的音乐会。原始条目注明 2006 年 11 月 18 日于 Armagh 的 Market Place Theatre 录制。选集编者文字标的是 2016 年，不是演出日期。',
  ITEMS.hannan.access,ITEMS.hannan.catalogue),
 'moran-source':source('Lunchtime Uilleann Pipes Recitals, WCSS 2011','馆方选集 ＋ 原始条目 21310',
  '馆方选集列出这首 air 的独奏。原始条目的场地是 Miltown Malbay 的 Community Hall，载明 2011 年 7 月 8 日的暑期学校午间独奏会；曲目表中的这首 air 出现在 24:01–26:44。',
  ITEMS.moran.access,ITEMS.moran.catalogue),
 'keane-source':source('Poetry Day Ireland 2020: Mary O’Malley & Tommy Keane','录制机构的发布说明',
  '馆方说明这支曲子与读诗来自 2018 年 6 月 20 日的 Soul Clap Its Hands and Sing 现场。录制地点是都柏林 Parnell Square 的 Poetry Ireland 总部；页面标题的 2020 是后来呈现摘录的契机。',
  ITEMS.keane.access),
 'tradition-source':source('UNESCO · Uilleann piping','具名传统背景，非单项录制档案',
  '这是传统实践的背景性资料，不是这里任何一支录音的曲目、日期或场地记录。',
  TRADITION.background)
});
export const FIELDS=Object.freeze({
 '1995-studio':'创作地点与日期：馆内 63 Merrion Square · 1995-06-20',
 '2006-theatre':'创作地点与日期：Market Place Theatre · 2006-11-18',
 '2011-hall':'创作地点与日期：Community Hall · 2011-07-08',
 '2018-event':'实际诗乐现场：Poetry Ireland 总部 · 2018-06-20',
 'published-2020':'发布页面的活动标记：Poetry Day Ireland 2020',
 'genre-name':'来源标题里的 jig／reel／air 等曲种词'
});
const scene=(title,code,items,bays,sources,fields)=>Object.freeze({title,code,items:Object.freeze(items),bays:Object.freeze(bays),sources:Object.freeze(sources),fields:Object.freeze(fields)});
export const CASES=Object.freeze({
 guide:scene('从工作室到剧场','FIELD GUIDE / 01',['browne','hannan'],['festival','dance','studio'],
  ['hannan-source','tradition-source','browne-source'],['genre-name','2006-theatre','1995-studio']),
 transfer:scene('现场与发布之间','NEW SHIPMENT / 02',['keane','moran'],['release','poetry','recital'],
  ['moran-source','keane-source','tradition-source'],['published-2020','2011-hall','2018-event','genre-name'])
});
export const blankDispatch=ticket=>Object.fromEntries(ticket.items.map(id=>[id,{venue:'',source:'',field:''}]));
export function routeCard(ticket,plan,recordId,venue){
 if(!ticket.items.includes(recordId)||(venue!==''&&!ticket.bays.includes(venue)))return plan;
 return {...plan,[recordId]:{...plan[recordId],venue}};
}
export function attachEvidence(ticket,plan,recordId,key,value){
 const options=key==='source'?ticket.sources:key==='field'?ticket.fields:null;
 if(!options||!ticket.items.includes(recordId)||(value!==''&&!options.includes(value)))return plan;
 return {...plan,[recordId]:{...plan[recordId],[key]:value}};
}
export function checkDispatch(ticket,plan,visited){
 const open=new Set(visited||[]);
 const rows=ticket.items.map(id=>{
  const c=ITEMS[id],p=plan?.[id];
  const venue=p?.venue===c.venue,source=p?.source===c.source&&open.has(c.source),
   field=p?.field===c.field;
  return {id,venue,source,field,score:Number(venue)+Number(source)+Number(field)};
 });
 const score=rows.reduce((n,x)=>n+x.score,0);
 return {rows,score,pass:score===ticket.items.length*3};
}
