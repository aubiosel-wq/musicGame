'use strict';

// These two named first-player fixtures reserve exit 2 for a missed native input-time
// witness. A marker never overrides the real exit/signal. Keep a narrow, fixed
// terminal protocol; arbitrary diagnostic sentences are not evidence.
const fixture = 'first-player-rhythm-route.cjs';
const continuousFixture = 'first-player-three-room.cjs';
const isTimingFixture = name => name === fixture || name === continuousFixture;
const marker = 'FIRST_PLAYER_ROUTE_TIMING_INCONCLUSIVE_V1';
const diagnostic = 'First-player timing evidence: ';
const timingLogLimit = 64 * 1024;
function hasTimingMarker(raw, expectedEngine) {
  if (typeof raw !== 'string' && !Buffer.isBuffer(raw)) return false;
  if (Buffer.byteLength(raw) > timingLogLimit) return false;
  const log = raw.toString();
  const stamp = marker + '\n';
  const at = log.length - stamp.length;
  if (at <= 0 || !log.endsWith(stamp) || log[at - 1] !== '\n' || log.indexOf(marker) !== at) return false;
  const prior = log.slice(log.lastIndexOf('\n',at-2)+1,at-1);
  if (!prior.startsWith(diagnostic)) return false;
  const payload = prior.slice(diagnostic.length);
  let row;
  try {
    row = JSON.parse(payload);
    // Refuse duplicate keys, padded/noncanonical fields and serialized objects
    // that differ from the child protocol. Keep evidence strings inert.
    if (!row || JSON.stringify(row) !== payload ||
        Object.keys(row).sort().join(',') !== 'driverLeadMs,engine,errorMs,kind,reason,slot,type') return false;
  } catch { return false; }
  const {reason,engine,kind,type,slot,driverLeadMs,errorMs} = row;
  if (!['chromium','webkit'].includes(engine) || (expectedEngine && engine !== expectedEngine) ||
      !['guide','blind'].includes(kind) || !['correct','late-together'].includes(type) ||
      (kind === 'blind' && type !== 'correct') || !Number.isInteger(slot) || slot < 0) return false;
  if (['neutral-clock-unavailable','neutral-key-unavailable'].includes(reason))
    return slot < 5 && driverLeadMs === null && errorMs === null;
  if (slot >= (type === 'late-together' ? 10 : 8) || !Number.isFinite(driverLeadMs) ||
      driverLeadMs < 0 || driverLeadMs > 50) return false;
  if (reason === 'target-clock-unavailable') return errorMs === null;
  return reason === 'native-input-budget' && (errorMs === null || Number.isFinite(errorMs) && Math.abs(errorMs) > 22);
}

module.exports = { fixture, continuousFixture, isTimingFixture, marker, diagnostic, timingLogLimit, hasTimingMarker };
