// Two fixed rehearsal stems. Scope changes never change the score or start time.
export const AUDITION_FADE_SECONDS = .045;
export const AUDITION_SCOPE_GAINS = Object.freeze({
  mix: Object.freeze({ a: 1, b: 1 }),
  a: Object.freeze({ a: 1, b: 0 }),
  b: Object.freeze({ a: 0, b: 1 }),
});

const validTime = (seconds) => Number.isFinite(seconds) && seconds >= 0;
const mixState = (scope, start, end, from) =>
  Object.freeze({ scope, start, end, from, to: AUDITION_SCOPE_GAINS[scope] });

export function freshAuditionMix(seconds) {
  return validTime(seconds) ? mixState('mix', seconds, seconds, AUDITION_SCOPE_GAINS.mix) : null;
}

export function auditionMixAt(state, seconds) {
  if (!state || !validTime(seconds)) return null;
  if (seconds >= state.end) return state.to;
  if (seconds <= state.start) return state.from;
  const part = (seconds - state.start) / (state.end - state.start);
  return Object.freeze({
    a: state.from.a + (state.to.a - state.from.a) * part,
    b: state.from.b + (state.to.b - state.from.b) * part,
  });
}

export function transitionAuditionMix(state, scope, seconds) {
  if (!state || typeof scope !== 'string' || !Object.hasOwn(AUDITION_SCOPE_GAINS, scope) ||
    !validTime(seconds) || seconds < state.start || seconds + AUDITION_FADE_SECONDS <= seconds) return null;
  if (scope === state.scope) return state;
  return mixState(scope, seconds, seconds + AUDITION_FADE_SECONDS, auditionMixAt(state, seconds));
}
