// Original S08 catalog exercise. A and V are fictional shelf labels, not
// issued identifiers. The demonstrations do not assign an ISRC, establish a
// rights claim, or identify an arbitrary audiovisual work.
// Reference: IFPI's International ISRC Agency FAQ, questions 11–13.
const packet=(id,title,file,workEvidence,mediaEvidence,identityEvidence,media,identity,work='link-work')=>
  Object.freeze({id,title,file,workEvidence,mediaEvidence,identityEvidence,work,media,identity});
const study=(title,brief,items)=>Object.freeze({title,brief,items:Object.freeze(items)});

export const MEDIA_CASES=Object.freeze({
  guide:study('空港灯 · 声轨相同，来件不同',
    '已核档案：同一作品《空港灯》，纯声音源条目 A（港灯母带）与独立音乐录像条目 V（港灯影像）。两者共用一条声轨。试听只能核对声音，来件身份仍要看交付凭据。',
    [
      packet('audio','空港灯','空港灯 · 01.m4a',
        '作品册「候鸟」的条目及创作者签收记录与交付单一致。',
        '轨道验收单只列一条音频轨；此交付件不包含画面轨。',
        '交接单将来件溯到原声音母带；仅转换封装和编码，录音内容无改动。',
        'audio','use-a'),
      packet('video','空港灯','空港灯 · 02.mov',
        '同步用曲表指向作品册「候鸟」的同一条目。',
        '验收单载明这是为这首曲子制作的正式音乐录像，不是带静态封面的声音试听。',
        '成片验收签名与影像柜的初次母版一致；声音沿用原母带，独立成片不是声音条目的副本。',
        'video','use-v'),
      packet('reencode','空港灯','空港灯 · 03.mp4',
        '母版随附的用曲清单和作品册「候鸟」仍对应同一条目。',
        '内容校验单记载这是同一音乐录像的兼容交付副本；音轨和画面两栏都完整。',
        '转换记录链回已核的那份音乐录像；只换格式，剪辑、画面顺序和声音内容均未更动。',
        'video','use-v'),
      packet('unknown','空港灯','空港灯 · 04.mp4',
        '作曲者附来的作品凭条已单独核对，仍指向「候鸟」同一条目。',
        '该占位文件名只跟了一段核试听；没有完整交付文件或轨道清单。',
        '无交付签收和母版交接链。即使试听一样，也不能确认这份交付是纯声音母带还是那份音乐录像。',
        'hold','hold'),
    ]),
  transfer:study('石桥回声 · 交换交接顺序',
    '已核档案：作品《石桥回声》关联条目「折页」；A 表示原声音录音，V 表示使用同一声轨的独立音乐录像。逐件审核交付方的作品申报；需有该件已核的作品凭条，不能抄另一件的登记。文件名和试听也不是作品凭据。',
    [
      packet('reencode','桥面归档','桥面归档 · 41.mov',
        '旧交付表指向作品册「折页」，新来件的作品申报却填了另一个作品名，且缺创作者签收，尚不能确认该件申报。',
        '兼容版质检表记录从开场到片尾都有一致画面，音乐录像类出库项不变。',
        '兼容版入库单追溯到已验收的影像成片，画面与声音没有实质改变，未重新制作成片。',
        'video','use-v','hold'),
      packet('unknown','桥面归档','桥面归档 · 17.mov',
        '项目的用曲单及签收已经确认「折页」，与媒体交付是否完整无关。',
        '只有云端预览的声带和占位档名，收件缺轨道表，无法判断交付物类别。',
        '标签没有母版校验记录，旧供应商也未提供能关联任一版原件的行项。',
        'hold','hold'),
      packet('video','桥面归档','桥面归档 · 83.mov',
        '音乐录像交付附的作品清单经核准，仍只列作品「折页」。',
        '导演交付单载明完整音乐录像及独立画面母版；装入了原录音的声音而未重混。',
        '交付签收与档案里唯一的成片母版匹配；不能把可试听的原声音条目当作该成片条目。',
        'video','use-v'),
      packet('audio','桥面归档','桥面归档 · 55.mov',
        '录音来历和原作者签收均与作品「折页」的条目相符。',
        '虽然封装与其他来件同名同类，实际轨道表只列音频，不含画面。',
        '质检签收沿用原声音母带；只更改编码，没有再演奏或改录音内容。',
        'audio','use-a'),
    ]),
});
const own=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.hasOwn(x,k)?x[k]:undefined;
const getCase=id=>typeof id==='string'&&Object.hasOwn(MEDIA_CASES,id)?MEDIA_CASES[id]:null;

export function createMediaDraft(caseId){
  return Object.fromEntries((getCase(caseId)?.items??[]).map(({id})=>
    [id,{work:null,media:null,identity:null}]));
}

export function gradeMediaIdentity(caseId,draft){
  const study=getCase(caseId);
  if(!study)return {passed:false,work:false,media:false,identity:false,items:[]};
  const items=study.items.map(({id,work,media,identity})=>{
    const answer=own(draft,id);
    return {id,work:own(answer,'work')===work,media:own(answer,'media')===media,
      identity:own(answer,'identity')===identity};
  });
  const work=items.every(x=>x.work),media=items.every(x=>x.media),identity=items.every(x=>x.identity);
  return {passed:work&&media&&identity,work,media,identity,items};
}

export const MEDIA_PREVIEW_SECONDS=1.6;
// The case motif is the entire preview source for all its packets. Packet
// provenance selects the answer, never the audio. Durations leave a quiet tail.
const motifs={
  guide:{notes:[62,65,69,67,64,62],start:[.075,.29,.51,.745,.955,1.18],
    duration:[.155,.16,.163,.17,.157,.275],second:.22,third:.055,decay:1.65},
  transfer:{notes:[67,62,64,60,62,67],start:[.055,.245,.435,.68,.9,1.15],
    duration:[.15,.15,.19,.17,.17,.32],second:.085,third:.19,decay:2.1},
};
const tau=2*Math.PI;
export function renderMediaPreview(caseId,packetId,sampleRate=48000){
  if(!getCase(caseId)?.items.some(({id})=>id===packetId)||
    !Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000)return new Float32Array(0);
  const motif=motifs[caseId],output=new Float32Array(Math.round(MEDIA_PREVIEW_SECONDS*sampleRate));
  for(const [i,midi] of motif.notes.entries()){
    const start=Math.round(motif.start[i]*sampleRate),length=Math.round(motif.duration[i]*sampleRate);
    const hz=440*2**((midi-69)/12),rate=tau*hz/sampleRate;
    for(let n=0;n<length;n++){
      const t=n/sampleRate,tEnd=(length-1-n)/sampleRate,x=rate*n;
      const attack=Math.min(1,t/.016),release=Math.min(1,tEnd/.043);
      const voice=Math.sin(x)+motif.second*Math.sin(2*x)+motif.third*Math.sin(3*x);
      output[start+n]=.255*attack*release*Math.exp(-motif.decay*t)*voice;
    }
  }
  return output;
}
