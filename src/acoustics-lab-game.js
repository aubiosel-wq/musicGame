import {
  LAB_FUNDAMENTAL, limitedPickup, modeReadout, practiceEvidence, PRACTICE,
  trialOrder, trialSpec, gradeTrial,
} from './acoustics-lab-model.js';
import { mountAcousticsScene } from './acoustics-lab-scene.js';

const $ = (name) => document.getElementById('ac-' + name);
const controls = [...document.querySelectorAll('[data-ac-mode]')];
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const percent = (n) => (n * 100).toFixed(1) + '%';
const floor = { harmonic: 2, pickup: .32, step: 0, excited: false };
let practice = { ...floor };
let mode = 'practice';
let bank = [];
let lastTrial = '';
let work = null;
let scene = null;
let context = null;
let voice = null;
let audioEnabled = false;

const briefs = [
  ['让二次谐波消失', '激振第 2 谐波。移动拾音器，找到接收信号低于或等于满量程 10% 的位置；再记录证据。弦可以继续振动。'],
  ['让声音回来', '保持第 2 谐波不变。沿弦移动拾音器，使接收峰值达到满量程 90% 或以上。声音变化来自位置，不是音高。'],
  ['在同一区域听到基频', '选第 1 谐波，把拾音器移到弦的中央附近，再记录达到满量程 90% 或以上的信号。对比同一位置的第 2 谐波。'],
];

function updateStatus(message) {
  if ($('status').textContent !== message) $('status').textContent = message;
}

function mountScene() {
  scene = mountAcousticsScene($('canvas'), setPickup);
  $('canvas').hidden = !scene.available;
  $('no-canvas').hidden = scene.available;
}

function refreshScene() {
  const isTrial = mode === 'trial';
  const revealed = isTrial && work.answer !== null;
  scene?.render({
    pickup: isTrial ? work.pickup : practice.pickup,
    harmonic: isTrial ? revealed ? work.answer.expectedHarmonic : 1 : practice.harmonic,
    excited: isTrial ? revealed : practice.excited,
    reducedMotion: motionPreference.matches || isTrial,
    blind: isTrial && !revealed,
    locked: isTrial && revealed,
    reviewNode: revealed ? work.answer.expectedPosition : undefined,
  });
}

function dialPosition(value) {
  $('pickup').value = Math.round(value * 1000);
  $('pickup').setAttribute('aria-valuetext', percent(value) + ' 弦长');
  $('position').textContent = percent(value) + ' L';
}

function meter() {
  const info = modeReadout(practice.harmonic, practice.pickup, LAB_FUNDAMENTAL);
  const amount = practice.excited ? info.amplitude : 0;
  $('frequency').textContent = info.hz + ' Hz';
  $('wavelength').textContent = info.wavelengthByLength.toFixed(3);
  $('meter').value = amount;
  $('meter').textContent = percent(amount);
  $('amplitude').textContent = percent(amount);
  return info;
}

function stopVoice() {
  if (!voice || !context) return;
  const { oscillator, gain } = voice;
  voice = null;
  const at = context.currentTime;
  gain.gain.cancelScheduledValues(at);
  gain.gain.setTargetAtTime(0,at,.012);
  try {oscillator.stop(at+.06);} catch { /* already stopped */ }
}

function syncVoice(info = modeReadout(practice.harmonic,practice.pickup)) {
  if (mode !== 'practice' || !practice.excited || !audioEnabled || context?.state !== 'running') {
    stopVoice();
    return;
  }
  const at = context.currentTime;
  if (voice && voice.hz !== info.hz) stopVoice();
  if (!voice) {
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = info.hz;
    gain.gain.value = 0;
    oscillator.connect(gain).connect(context.destination);
    oscillator.addEventListener('ended',()=>{oscillator.disconnect();gain.disconnect();},{once:true});
    oscillator.start(at);
    voice = { oscillator, gain, hz: info.hz };
  }
  voice.gain.gain.cancelScheduledValues(at);
  voice.gain.gain.setTargetAtTime(info.signed*.17,at,.017);
}

async function enableAudio() {
  if(audioEnabled) {
    audioEnabled=false;
    stopVoice();
    describeAudio();
    updateStatus('声音已关闭。仍可使用振幅仪表完成调校。');
    return;
  }
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if(!Audio) throw new Error('Web Audio unavailable');
    context ??= new Audio({latencyHint:'interactive'});
    if(context.state!=='running') await context.resume();
    if(context.state!=='running') throw new Error('Audio not running');
    if (mode!=='practice' || document.hidden) return;
    audioEnabled = true;
    describeAudio();
    syncVoice();
    updateStatus('声音已开启。移动拾音器可比较同一音高的强弱。');
  } catch {
    audioEnabled = false;
    describeAudio();
    updateStatus('未能开启声音。你仍可根据数字测量完成调校。');
  }
}

function describeAudio() {
  $('audio').setAttribute('aria-pressed',String(audioEnabled));
  $('audio').textContent = audioEnabled ? '关闭声音' : '开启声音';
}

function setPickup(value) {
  const pickup = limitedPickup(value);
  if (mode==='trial') {
    if (work.answer) return;
    work.pickup=pickup;
    dialPosition(pickup);
  } else {
    practice.pickup=pickup;
    dialPosition(pickup);
    syncVoice(meter());
  }
  refreshScene();
}

function redrawPractice() {
  const done=practice.step>=PRACTICE.length;
  const [title,brief]=done ? ['调校完成','同一个位置，对不同谐波的响应不同。下一步没有动态示波或响度提示，需从测得的频率推断谐波，并把拾音器停在指定的内部节点。'] : briefs[practice.step];
  $('job').textContent = done ? '调校工单 / READY' : '调校工单 / ' + (practice.step+1) + ' OF ' + PRACTICE.length;
  $('title').textContent=title;
  $('brief').textContent=brief;
  $('record').textContent=done ? '重新调校' : '记录证据';
  $('harmonic').value=String(practice.harmonic);
  $('excite').setAttribute('aria-pressed',String(practice.excited));
  $('excite').textContent=practice.excited ? '停止激振' : '激振';
  describeAudio();
  dialPosition(practice.pickup);
  meter();
  refreshScene();
}

function makeWork() {
  if (!bank.length) {
    bank=trialOrder();
    if(bank[0].id===lastTrial) [bank[0],bank[1]]=[bank[1],bank[0]];
  }
  const trial=bank.shift();
  lastTrial=trial.id;
  return {trial,pickup:.49,harmonic:null,answer:null};
}

function redrawTrial() {
  const spec=trialSpec(work.trial);
  const graded=work.answer!==null;
  $('job').textContent = '盲测工单 / ' + spec.id.toUpperCase();
  $('title').textContent = '定位第 ' + spec.internalNode + ' 个内部节点';
  $('brief').textContent = '这根弦的基频为 ' + spec.fundamental + ' Hz，故障信号测得 ' + spec.measuredHz +
    ' Hz。推断是哪一谐波，然后从左端数起（不含端点）定位指定节点。位置容差 ±' +
    (spec.tolerance*100).toFixed(1) + '% 弦长。';
  $('blind-note').textContent = graded ? '复盘已解封：舞台固定波形与金色圆点标注正确模态和目标位置。' :
    '诊断封存：音频、振幅包络、模态频率与位置反馈已隐藏。提交后才显示对照。';
  $('harmonic').value=work.harmonic===null ? '' : String(work.harmonic);
  $('harmonic').disabled=graded;
  $('pickup').disabled=graded;
  $('record').hidden=graded;
  $('next').hidden=!graded;
  $('result').hidden=!graded;
  if (graded) {
    const a=work.answer;
    $('result').dataset.result=a.pass?'pass':'retry';
    $('result-title').textContent=a.pass?'维修通过':'需要再校准';
    $('result-detail').textContent=(a.harmonicPass?'谐波正确':'谐波需要调整') + ' · ' +
      (a.nodePass?'位置正确':'位置需要调整') + '。' + spec.measuredHz + ' ÷ ' + spec.fundamental +
      ' = ' + a.expectedHarmonic + '；内部节点 k/n = ' + spec.internalNode + '/' + a.expectedHarmonic +
      '，即 ' + percent(a.expectedPosition) + ' L。你的拾音器位于 ' + percent(work.pickup) + ' L。';
  }
  $('mode-legend').hidden=!graded;
  $('scene-caption').textContent=graded ? '金色圆环：指定节点。青色探针：你的位置。' : '盲测只显示标尺和你的拾音位置。';
  dialPosition(work.pickup);
  refreshScene();
}

function selectMode(next) {
  if(!['practice','trial'].includes(next)||next==='trial'&&practice.step<PRACTICE.length) return;
  mode=next;
  practice.excited=false;
  stopVoice();
  const isTrial=mode==='trial';
  for(const button of controls) button.setAttribute('aria-pressed',String(button.dataset.acMode===mode));
  $('trial-mode').disabled=practice.step<PRACTICE.length;
  $('notes').hidden=isTrial;
  $('blind-note').hidden=!isTrial;
  $('telemetry').hidden=isTrial;
  $('audio').hidden=isTrial;
  $('excite').hidden=isTrial;
  $('mode-legend').hidden=isTrial;
  $('scene-indicator').textContent=isTrial?'独立诊断 / 1.00 L':'俯视标尺 / 1.00 L';
  $('scene-caption').textContent='拖动台架上的拾音器，或使用下方滑块。';
  $('harmonic-placeholder').hidden=!isTrial;
  $('pickup').disabled=false;
  $('harmonic').disabled=false;
  $('record').hidden=false;
  $('next').hidden=true;
  $('result').hidden=true;
  if (isTrial) {
    work ??= makeWork();
    redrawTrial();
    updateStatus(work.answer?'请对照复盘，或开启下一故障。':'独立维修已就绪。根据测量结果填写谐波与拾音位置。');
  } else {
    redrawPractice();
    updateStatus('设备待命。先按「激振」，声音可另行开启。');
  }
}

function submit() {
  if (mode==='trial') {
    if(work.answer) return;
    if(work.harmonic===null) {
      updateStatus('提交前先选择你推断的谐波。');
      $('harmonic').focus();
      return;
    }
    work.answer=gradeTrial(work.trial,work.harmonic,work.pickup);
    redrawTrial();
    updateStatus(work.answer.pass?'本次维修通过。':'请对照本次结果后选择下一故障。');
    $('result-title').focus({preventScroll:true});
    return;
  }
  if(practice.step>=PRACTICE.length) {
    practice={...floor};
    work=null;
    selectMode('practice');
    return;
  }
  const result=practiceEvidence(practice.step,practice.harmonic,practice.pickup,practice.excited);
  if(!result.pass) {
    const hint={
      idle:'先激振，再记录这次测量。',
      mode:'当前模态不符合工单。请核对谐波选择。',
      position:practice.step===0?'信号仍然太强。试着沿弦寻找包络交会的位置。':'信号还没有达到目标。在某个波腹附近再测一次。',
    };
    updateStatus(hint[result.reason]??'请调整台架后重试。');
    return;
  }
  practice.step++;
  $('trial-mode').disabled=practice.step<PRACTICE.length;
  redrawPractice();
  updateStatus(practice.step>=PRACTICE.length
    ? '已记录全部三项证据。已解锁「独立维修」。'
    : '已记录本项证据。请继续下一项调校。');
}

const placeholder=document.createElement('option');
placeholder.id='ac-harmonic-placeholder';
placeholder.value='';
placeholder.textContent='选择你的判断';
placeholder.hidden=true;
$('harmonic').prepend(placeholder);
for(const button of controls) button.addEventListener('click',()=>selectMode(button.dataset.acMode));
$('excite').addEventListener('click',()=>{
  practice.excited=!practice.excited;
  redrawPractice();
  syncVoice();
  updateStatus(practice.excited ? '正在激振第 ' + practice.harmonic + ' 谐波。移动拾音器并观察峰值。' : '激振已停止。');
});
$('audio').addEventListener('click',enableAudio);
$('harmonic').addEventListener('change',()=>{
  if(mode==='trial') { work.harmonic=Number($('harmonic').value)||null; return; }
  practice.harmonic=Number($('harmonic').value);
  syncVoice(meter());
  refreshScene();
  if(practice.excited) updateStatus('正在激振第 ' + practice.harmonic + ' 谐波。');
});
$('pickup').addEventListener('input',()=>setPickup(Number($('pickup').value)/1000));
$('record').addEventListener('click',submit);
$('next').addEventListener('click',()=>{
  work=makeWork();
  redrawTrial();
  updateStatus('已开启不同故障。测量数据和目标位置已更换。');
  $('harmonic').focus();
});
motionPreference.addEventListener?.('change',refreshScene);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) {
    practice.excited=false;
    stopVoice();
    if(mode==='practice') redrawPractice();
  }
});
window.addEventListener('pagehide',()=>{stopVoice();scene?.dispose();});
window.addEventListener('pageshow',(e)=>{if(e.persisted){mountScene();refreshScene();}});
mountScene();
redrawPractice();
