import { estimateTapOffset, metronomePlan } from './timing-calibration-model.js';

const AHEAD = .17;
const WINDOW = .215;
const signed = (ms) => (ms > 0 ? '+' : ms < 0 ? '−' : '') + Math.abs(ms) + ' ms';
const originText = { output:'输出时钟', fallback:'当前时间回退估计', mixed:'来源切换', null:'来源未定' };
const issueText = {
  insufficient:'有效拍点不足', unstable:'击拍离散、重复或偏移过大', 'clock-changed':'计时来源中途切换',
};

export function mountTimingCalibration(container, {
  clock, ensureAudio, isMuted = () => false, onStart = () => {}, canApply = true,
}) {
  if (!container) return { cancel() {}, profile:()=>null, busy:()=>false };
  const markup = '<details class="timing-cal">' +
    '<summary>可选：跟拍检查</summary><div class="timing-cal-body">' +
    '<p>先听两拍，然后跟接下来的十拍。试着预判拍点，不要等响后再追。用与练习相同的音频设备和输入方式。</p>' +
    '<div class="timing-cal-controls"><button class="timing-cal-button" type="button" data-cal-start>播放并测量</button>' +
    '<button class="timing-cal-button" type="button" data-cal-tap aria-keyshortcuts="Space" disabled>击拍 <kbd>空格</kbd></button></div>' +
    (canApply ? '<label class="timing-cal-use"><input type="checkbox" data-cal-apply disabled> 对后续击拍应用测得的偏移</label>' :
      '<p>阅谱以首音作为参照，恒定偏移在相对时间里已抵消。这里的测量不改变评分。</p>') +
    '<p class="timing-cal-status" data-cal-status role="status">未测量 · 默认不修正。</p>' +
    '<p class="timing-cal-note">这不是设备延迟测量。结果混合了跟拍习惯、输入路径和浏览器计时；未校验实际硬件。换设备或输入方式后请重新测量。本页关闭后不保留。</p>' +
    '</div></details>';
  container.innerHTML=markup;
  const details=container.querySelector('details');
  const start=container.querySelector('[data-cal-start]');
  const tap=container.querySelector('[data-cal-tap]');
  const apply=container.querySelector('[data-cal-apply]');
  const status=container.querySelector('[data-cal-status]');
  let active=null,pending=false,serial=0,estimate=null;
  const say=(message)=>{status.textContent=message;};
  const busy=()=>Boolean(active||pending);
  function cancel(message){
    const wasBusy=busy();
    pending=false;serial++;
    const round=active;active=null;
    if(round){
      clearTimeout(round.timer);
      for(const tone of round.sources){try{tone.stop(round.audio.currentTime+.012);}catch{/* already ended */}}
    }
    tap.disabled=true;
    start.textContent='播放并测量';
    if(wasBusy&&message)say(message);
  }
  function finish(round){
    if(active!==round)return;
    const analysis=estimateTapOffset(round.plan.targets,round.events);
    cancel();
    estimate=analysis;
    if(apply)apply.disabled=!analysis.valid;
    const sample='，'+analysis.used+'/'+analysis.targetCount+' 个有效样本'+
      (analysis.madMs===null?'':'，中位绝对偏差 '+analysis.madMs+' ms')+
      '；重复拍点 '+analysis.duplicateTargets+'，离群样本 '+analysis.rejected+'；'+originText[analysis.source];
    if(analysis.valid)say('偏移 '+signed(analysis.offsetMs)+sample+'。'+
      (canApply?'默认不应用；勾选后仅用于同一计时来源的后续轮次。':'仅供参考，不修改相对起音评分。'));
    else say('不应用：'+issueText[analysis.quality]+sample+'。可再测一次。');
  }
  async function play(){
    if(busy()){cancel('测量停止 · 未应用修正。');return;}
    if(isMuted()){say('请先取消静音，再播放测量拍点。');return;}
    onStart();
    const attempt=++serial;
    pending=true;estimate=null;
    if(apply){apply.checked=false;apply.disabled=true;}
    say('等待浏览器开启声音…');
    start.textContent='取消测量';
    try{
      const audio=await ensureAudio();
      if(attempt!==serial)return;
      if(!audio||isMuted())throw new Error('Audio unavailable');
      pending=false;
      const plan=metronomePlan(audio.currentTime+AHEAD);
      const round=active={audio,plan,events:[],sources:[],timer:0};
      tap.disabled=false;tap.focus({preventScroll:true});
      say('先听两个预备拍，再跟拍。测量没有视觉拍点。');
      for(const [i,at] of plan.pulses.entries()){
        const oscillator=audio.createOscillator(),gain=audio.createGain();
        oscillator.type='sine';oscillator.frequency.value=i<2?825:555;
        gain.gain.setValueAtTime(.0001,at);
        gain.gain.exponentialRampToValueAtTime(.13,at+.004);
        gain.gain.exponentialRampToValueAtTime(.0001,at+.065);
        oscillator.connect(gain).connect(audio.destination);
        oscillator.start(at);oscillator.stop(at+.076);
        round.sources.push(oscillator);
        oscillator.addEventListener('ended',()=>{oscillator.disconnect();gain.disconnect();},{once:true});
      }
      round.timer=setTimeout(()=>finish(round),(plan.duration+AHEAD+.11)*1000);
    }catch{
      if(attempt===serial){cancel();say('浏览器未能播放测量节拍 · 未应用修正。');}
    }
  }
  function record(event){
    const round=active;
    if(!round||round.events.length>=50)return;
    const sample=clock.read(event);
    const targets=round.plan.targets;
    if(sample.seconds<targets[0]-WINDOW||sample.seconds>targets.at(-1)+WINDOW)return;
    round.events.push(sample);
  }
  start.addEventListener('click',play);
  tap.addEventListener('pointerdown',(event)=>{if(event.button===0&&event.isPrimary!==false)record(event);});
  tap.addEventListener('click',(event)=>{if(event.detail===0)record(event);});
  tap.addEventListener('keydown',(event)=>{
    if(event.code!=='Space')return;
    event.preventDefault();
    if(!event.repeat)record(event);
  });
  details.addEventListener('toggle',()=>{if(!details.open)cancel('测量停止 · 未应用修正。');});
  if(apply)apply.addEventListener('change',()=>say(apply.checked&&estimate?.valid?
    '后续同来源轮次将修正 '+signed(estimate.offsetMs)+' 的测得偏移。硬件延迟仍未校验。':
    '修正已关闭。后续使用未修正击拍。'));
  return { cancel, busy, profile:()=>apply?.checked&&estimate?.valid?estimate:null };
}
