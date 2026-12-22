'use strict';

// QA-only replay of a captured clock read. This function does not read a live
// clock, affect the driver's deadline, or provide a timestamp to the game.
// The resume-screened lane is a comparison, not a production scoring witness:
// an observed native resume may differ from the game's ownership/mark instant.
function traceAudioClock(sample) {
  const {state, currentSeconds, nowMs, stampMs: rawStamp, pair, resumedAtMs, pairRead} = sample ?? {};
  const finite = x => Number.isFinite(x) ? x : null;
  const value = x => Number.isFinite(x) && x >= 0 ? x : null;
  const seconds = value(currentSeconds);
  const now = value(nowMs);
  const rawStampMs = finite(rawStamp);
  let stampSource;
  if (now === null) stampSource = 'clock-unavailable';
  else if (rawStampMs === null) stampSource = 'missing-or-invalid';
  else if (rawStampMs <= 0) stampSource = 'non-positive';
  else if (Math.abs(rawStampMs - now) >= 1000) stampSource = 'outside-performance-window';
  else stampSource = 'provided';
  const stampMs = stampSource === 'provided' ? rawStampMs : now;
  const contextTime = finite(pair?.contextTime);
  const performanceTime = finite(pair?.performanceTime);
  const resume = value(resumedAtMs);
  const resumeAgeMs = now === null || resume === null ? null : now - resume;
  const resumeKnown = resumeAgeMs !== null && resumeAgeMs >= 0;
  const pairAgeMs = now === null || performanceTime === null ? null : now - performanceTime;
  const pairSinceResumeMs = !resumeKnown || performanceTime === null ? null : performanceTime - resume;

  let pairStatus;
  if (state !== 'running') pairStatus = 'context-not-running';
  else if (seconds === null || now === null) pairStatus = 'invalid-clock';
  else if (pairRead === 'threw') pairStatus = 'read-threw';
  else if (pair == null) pairStatus = 'missing';
  else if (contextTime === null || performanceTime === null) pairStatus = 'invalid-pair';
  else if (contextTime <= 0 || performanceTime <= 0) pairStatus = 'non-positive-pair';
  else if (Math.abs(pairAgeMs) >= 1000) pairStatus = 'outside-performance-window';
  else if (contextTime > seconds + .125) pairStatus = 'ahead-of-context';
  else pairStatus = 'eligible';

  const usable = state === 'running' && seconds !== null && now !== null;
  const fallbackSeconds = usable ? finite(seconds + (stampMs - now) / 1000) : null;
  const outputSeconds = pairStatus === 'eligible' ? finite(contextTime + (stampMs - performanceTime) / 1000) : null;
  const observerSource = !usable ? 'unavailable' : outputSeconds === null ? 'fallback' : 'output';
  let resumeStatus;
  if (outputSeconds === null) resumeStatus = 'not-applicable';
  else if (!resumeKnown) resumeStatus = 'unknown';
  else if (performanceTime < resume - 2) resumeStatus = 'pre-resume';
  else resumeStatus = 'within-resume-bound';
  const screenedSource = resumeStatus === 'unknown' ? 'unknown' : resumeStatus === 'pre-resume' ? 'fallback' : observerSource;
  const observerSeconds = observerSource === 'output' ? outputSeconds : fallbackSeconds;
  const screenedSeconds = screenedSource === 'output' ? outputSeconds : screenedSource === 'fallback' ? fallbackSeconds : null;

  return {
    state: ['running','suspended','closed','interrupted'].includes(state) ? state : null,
    nowMs: now, currentSeconds: seconds, rawStampMs, stampMs, stampSource,
    pair: pair == null ? null : {contextTime, performanceTime},
    pairStatus, resumedAtMs: resume, resumeAgeMs, pairAgeMs, pairSinceResumeMs, resumeStatus,
    candidates: {outputSeconds, fallbackSeconds},
    observer: {source: observerSource, seconds: observerSeconds},
    resumeScreened: {source: screenedSource, seconds: screenedSeconds},
    deltaMs: observerSeconds === null || screenedSeconds === null ? null : finite((observerSeconds - screenedSeconds) * 1000),
  };
}

module.exports = {traceAudioClock};
