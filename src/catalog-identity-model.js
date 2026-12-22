// Original fictional catalog exercises. These labels are not real identifiers,
// and the recorded decisions neither assign codes nor establish rights.
function catalogItem(id, title, file, workEvidence, recordingEvidence, work, recording) {
  return Object.freeze({id, title, file, workEvidence, recordingEvidence, work, recording});
}

function catalogCase(title, brief, items) {
  return Object.freeze({title, brief, items: Object.freeze(items)});
}

export const CATALOG_CASES = Object.freeze({
  guide: catalogCase(
    '雨檐：同名来件',
    '已核档案：作品册「纸鹭」收录《雨檐》；原录音入库标签是「云杉」。逐份核对作品凭条和录音来历，标题与文件格式都不能代替证据。',
    [
      catalogItem(
        'format', '雨檐', '雨檐 · AAC',
        '转换单引用作品册「纸鹭」的同一条目；页码与创作者签收记录一致。',
        '编码交接单的输入为入库母带「云杉」；本次只从 WAV 转为 AAC，未重新演奏或混音。',
        'link-work', 'keep-recording',
      ),
      catalogItem(
        'cover', '雨檐', '雨檐 · WAV',
        '新场次的谱页确认单把所演旋律连到作品册「纸鹭」的同一条目。',
        '棚录场次单显示乐手重新从头演奏，交来的音频来自该场，不是母带「云杉」的转码。',
        'link-work', 'new-recording',
      ),
      catalogItem(
        'unverified', '雨檐', '雨檐 · FLAC',
        '上传表只有《雨檐》的文件标签，没有曲作者、谱页或作品册交接。',
        '未提供母带签收、场次或转换单，无法把这份文件追到任何已核录音。',
        'hold', 'hold',
      ),
    ],
  ),
  transfer: catalogCase(
    '潮窗：异地交接',
    '已核档案：作品册「北灯」收录《潮窗》；原录音入库标签是「砂钟」。另有已核母带「贝砂」，作品栏尚未核实。逐件对照交接凭条，不把某一栏的证据当作另一栏的证据。',
    [
      catalogItem(
        'collision', '潮窗', '潮窗 · WAV',
        '来件和库内同名，但创作者栏互不一致；来件没有谱页或已核来源能说明哪条记录成立。',
        '交接单缺失；无法核对它来自「砂钟」、另一个场次，还是未经说明的副本。',
        'hold', 'hold',
      ),
      catalogItem(
        'remix', '潮窗（回廊版）', '潮窗-回廊版 · FLAC',
        '改混工作单把所用作品连到「北灯」原条目，复核记录确认没有改写作品本身。',
        '版本日志显示交付者重新选择已录轨道、重组前景声部并改混，提交的是有实质音乐内容变化的新混音，不是仅转码。',
        'link-work', 'new-recording',
      ),
      catalogItem(
        'partial', '潮窗（异名待核）', '贝砂-交接 · AAC',
        '「贝砂」入库卡的作品栏空白；新填的同名曲名无谱页、创作者来源或与「北灯」的已核关联。',
        '分发交接单注明这份 AAC 由已核母带「贝砂」直接转出，未重新演奏或混音。',
        'hold', 'keep-recording',
      ),
      catalogItem(
        'handoff', '等潮', '等潮 · WAV',
        '分发迁移表的别名栏把《等潮》连回「北灯」原条目；作品来源证明随件。',
        '旧、新分发接收单共同指向同一已核母带「砂钟」，仅更改展示名，没有更动录音内容。',
        'link-work', 'keep-recording',
      ),
    ],
  ),
});

function findCatalogCase(caseId) {
  return typeof caseId === 'string' && Object.hasOwn(CATALOG_CASES, caseId)
    ? CATALOG_CASES[caseId] : null;
}

function readOwn(record, key) {
  return record !== null && typeof record === 'object' && !Array.isArray(record)
    && Object.hasOwn(record, key) ? record[key] : undefined;
}

export function createCatalogDraft(caseId) {
  const scenario = findCatalogCase(caseId);
  return Object.fromEntries((scenario?.items ?? []).map(({id}) => [id, {work: null, recording: null}]));
}

export function gradeCatalogIdentity(caseId, draft) {
  const scenario = findCatalogCase(caseId);
  if (!scenario) return {passed: false, work: false, recording: false, items: []};
  const items = scenario.items.map(({id, work, recording}) => {
    const choice = readOwn(draft, id);
    return {
      id,
      work: readOwn(choice, 'work') === work,
      recording: readOwn(choice, 'recording') === recording,
    };
  });
  const work = items.every(item => item.work);
  const recording = items.every(item => item.recording);
  return {passed: work && recording, work, recording, items};
}
