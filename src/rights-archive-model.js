const row=(id,label)=>Object.freeze({id,label});
export const LICENSES=Object.freeze({
  cc0:{label:'CC0 1.0 · 公共领域贡献工具',url:'https://creativecommons.org/publicdomain/zero/1.0/'},
  bysa:{label:'CC BY-SA 4.0 · 署名-相同方式共享',url:'https://creativecommons.org/licenses/by-sa/4.0/'},
});
export const CHECKED='2026-12-18';
const gold='https://kimikoishizaka.bandcamp.com/album/j-s-bach-open-goldberg-variations-bwv-988-piano';
const frei='https://commons.wikimedia.org/wiki/File:03may2020-tobefree.mp3';
export const JOBS=Object.freeze([
  Object.freeze({id:'goldberg',title:'《开放的哥德堡变奏曲》· 开篇咏叹调',year:2012,
    label:'首单：记录原始钢琴录音；原样引用，不复制封面。',
    source:'performer-release', performer:'ishizaka', license:'cc0', release:'retain-provenance',
    sources:Object.freeze([
      {id:'project-overview',label:'CC0 工具说明',url:LICENSES.cc0.url,scope:'解释工具含义，未指认哪一条录音使用了 CC0。'},
      {id:'score',label:'项目试听导航',url:'https://opengoldbergvariations.org/listen/',scope:'总项目导航。不要把谱面或照片的条款套到录音。'},
      {id:'performer-release',label:'演奏者的发行页',url:gold,scope:'发行页的专辑说明明确适用于所有音轨；演奏及作曲分列。'},
    ])}),
  Object.freeze({id:'frei',title:'03 May 2020 · 钢琴录音',year:2020,
    label:'迁移：记录录音并计划发布经过混音的改作；写明变化和适用许可。',
    source:'file-declaration',performer:'frei',license:'bysa',release:'credit-share-alike',
    sources:Object.freeze([
      {id:'creator-profile',label:'创作者入口',url:'https://commons.wikimedia.org/wiki/User:ToBeFree',scope:'账号身份入口。不能据此替文件决定许可。'},
      {id:'terms',label:'许可组织的通用说明',url:LICENSES.bysa.url,scope:'解释条款含义，但不证明某一文件选用了这个条款。'},
      {id:'file-declaration',label:'作者上传的具体录音文件页',url:frei,scope:'作者自报创作并演奏，文件本身带署名-相同方式共享声明。'},
    ])}),
]);
export const FIELDS=Object.freeze([
  {id:'source',label:'证据出处',options:job=>job.sources},
  {id:'performer',label:'录音演者',options:()=>[row('bach','Johann Sebastian Bach（作曲，不是这次录音的演奏者）'),row('ishizaka','Kimiko Ishizaka'),row('frei','Tobias ToBeFree Frei')]},
  {id:'license',label:'录音文件许可',options:()=>[row('cc0',LICENSES.cc0.label),row('bysa',LICENSES.bysa.label),row('unknown','未见本项明确许可')]},
  {id:'release',label:'交接动作',options:()=>[row('retain-provenance','原样引用；保留出处，供同事复查'),row('credit-share-alike','注明署名、原出处、变化；改作按原许可共享'),row('cover-too','把封面、照片和录音一起列为同一许可'),row('public-domain-all','凭作曲日期声明一切都是公版')]},
]);
export function evaluateRights(job,draft){
  const good=FIELDS.map(({id})=>draft[id]===job[id]);
  return {good,passed:good.every(Boolean)};
}
export function handoffRecord(job,draft){
  if(!evaluateRights(job,draft).passed)return null;
  const src=job.sources.find(x=>x.id===draft.source);
  const pick=id=>FIELDS.find(x=>x.id===id).options(job).find(x=>x.id===draft[id]).label;
  return {documentType:'classroom-recording-provenance',scope:'recording-only',title:job.title,releaseYear:job.year,
    performer:pick('performer'),evidence:{title:src.label,url:src.url,checked:CHECKED},license:{...LICENSES[draft.license]},
    reuseNote:pick('release'),changes:job.id==='frei'?'拟作混音，尚无改作音源':null,
    audioIncluded:false,externalPublication:false};
}
