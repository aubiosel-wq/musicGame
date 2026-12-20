// Watchdog for an entire fixture, not a permitted frame, interaction, or page load time.
const BASE_LIMIT_MS=90_000, FULL_SMOKE_CAP_MS=360_000;
function fixtureDeadline(name,registeredRooms) {
  // Four separate native/visual configurations exercise the full 7/8 bank.
  if(name==='concert-hall-seven-bank-visual.cjs')return 180_000;
  // Several genuine twenty-second retakes plus the authored correction.
  if(name==='opera-pit-handoff.cjs')return 150_000;
  if(name!=='smoke-field-studies.cjs')return BASE_LIMIT_MS;
  if(!Number.isSafeInteger(registeredRooms)||registeredRooms<0)throw new TypeError('Room inventory must be a nonnegative integer');
  // Route smoke visits every registered room at multiple widths and walks legacy shortcuts.
  // Keep the inner browser waits exactly as configured; only scale the parent watchdog.
  return Math.min(FULL_SMOKE_CAP_MS,Math.max(BASE_LIMIT_MS,30_000+2_400*registeredRooms));
}
module.exports={fixtureDeadline};
