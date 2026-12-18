import {
  ACADEMY_KEY, ATLAS_KEY, MAX_BYTES, PortableSaveError, RECOVERY_KEY,
  exportLocalSave, exportRecoverySave, previewImport, replaceLocalSave,
} from './portable-save-model.js';

const $ = (id) => document.getElementById('save-' + id);
const watched = new Set([ACADEMY_KEY, ATLAS_KEY, RECOVERY_KEY, null]);
const failures = {
  format: '无法读取这个存档。请使用学院导出的 JSON；本地学习记录未替换。',
  version: '不支持这个存档版本。请用与文件匹配的学院版本；本地学习记录未替换。',
  size: '存档超过 128 KiB，未读取或替换本地学习记录。',
  destination: '当前浏览器的记录无法安全制作恢复副本，未替换；请保留原浏览器数据。',
  conflict: '预览后本地记录有变化，未完成替换。关闭其他学院标签页后，请重新选择文件。',
  storage: '浏览器无法完成保存或替换，原有学院和图谱记录未被覆盖。',
  recovery: '浏览器未能完成替换，也未能完整回滚。请停止编辑，并下载本地恢复副本再恢复。',
};
let plan = null, selection = 0, applying = false;
const status = (message) => { $('status').textContent = message; };
const sayError = (error) => status(failures[error?.code] ?? failures.storage);

function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function showRecovery() {
  try { $('recovery').hidden = exportRecoverySave(localStorage) === null; }
  catch { $('recovery').hidden = true; }
}
function summary({ academy, atlas }, incoming) {
  const none = incoming ? '文件没有；将清除本机对应项。' : '当前没有记录。';
  return [
    '学院：' + (academy ? `作品「${academy.draft}」 · Studio「${academy.session}」 · ${academy.awards} 项本地奖励、${academy.missions} 项进阶记录` : none),
    '图谱：' + (atlas ? `${atlas.visits} 间访问、${atlas.bookmarks} 项收藏、${atlas.rehearsals} 项自记排练` : none),
  ].join('\n');
}
function closePreview() {
  selection++;
  plan = null;
  $('preview').hidden = true;
  $('file').value = '';
  $('confirm').disabled = false;
  $('cancel').disabled = false;
}
$('export').addEventListener('click', () => {
  try {
    download(exportLocalSave(localStorage), 'overtone-save-v1.json');
    status('已发起下载。文件只包含本机这两项记录。');
  } catch (error) { sayError(error); }
});
$('recovery').addEventListener('click', () => {
  try {
    const text = exportRecoverySave(localStorage);
    if (text === null) { showRecovery(); status('当前没有替换前的恢复副本。'); return; }
    download(text, 'overtone-recovery-v1.json');
    status('已发起恢复副本下载。若需恢复，选择这个文件并预览。');
  } catch (error) { sayError(error); }
});
$('file').addEventListener('change', async () => {
  const file = $('file').files?.[0];
  const read = ++selection;
  plan = null;
  $('preview').hidden = true;
  if (!file || applying) return;
  try {
    if (file.size > MAX_BYTES) throw new PortableSaveError('size');
    const bytes = await file.arrayBuffer();
    if (read !== selection) return;
    if (bytes.byteLength > MAX_BYTES) throw new PortableSaveError('size');
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { throw new PortableSaveError('format'); }
    plan = previewImport(localStorage, text);
    $('destination').textContent = summary(plan.summary.destination, false);
    $('incoming').textContent = summary(plan.summary.incoming, true);
    $('preview').hidden = false;
    $('preview-title').focus();
    status('预览就绪。只有确认后才会修改本地学习记录。');
  } catch (error) {
    if (read !== selection) return;
    closePreview();
    sayError(error);
  }
});
$('cancel').addEventListener('click', () => {
  closePreview();
  status('已取消。本地学习记录未修改。');
  $('file').focus();
});
$('confirm').addEventListener('click', async () => {
  const checked = plan;
  if (!checked || applying) return;
  applying = true;
  $('file').disabled = $('confirm').disabled = $('cancel').disabled = true;
  try {
    const commit = () => replaceLocalSave(localStorage, checked);
    // Serialize this tool across tabs where available; ordinary Academy tabs are still
    // independent, so the storage transaction also checks the raw expected values.
    const changed = navigator.locks?.request
      ? await navigator.locks.request(RECOVERY_KEY, commit)
      : commit();
    closePreview();
    status(changed ? '已替换本地记录。重新打开学院或学习图谱即可读取；可下载替换前的恢复副本。'
      : '文件与当前记录相同，没有改动。');
  } catch (error) {
    closePreview();
    sayError(error);
  } finally {
    applying = false;
    $('file').disabled = false;
    showRecovery();
    $('file').focus();
  }
});
window.addEventListener('storage', (event) => {
  if (event.storageArea !== localStorage || !watched.has(event.key)) return;
  showRecovery();
  if (plan && !applying) {
    closePreview();
    status(failures.conflict);
  }
});
showRecovery();
