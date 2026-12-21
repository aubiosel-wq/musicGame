import { ACADEMY_STUDY_DISTRICTS } from './academy-study-filter-model.js';

export const ACADEMY_STUDY_RETURN_KEY = 'overtoneAcademyStudyReturn';
const VERSION = 1;
const districts = new Set(ACADEMY_STUDY_DISTRICTS.map(({ id }) => id));
const markerKeys = ['version', 'academyHref', 'destinationHref', 'studyId', 'query', 'district', 'emptyBefore'];

function plainRecord(value) {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function academyUrl(href) {
  if (typeof href !== 'string') return null;
  try {
    const url = new URL(href);
    if (url.href === href && (url.protocol === 'https:' || url.protocol === 'http:') &&
        !url.username && !url.password && /\/(?:index\.html)?$/.test(url.pathname)) return url;
  } catch {
    // History state is not evidence that a URL exists or can be navigated to.
  }
  return null;
}

export function createAcademyStudyReturnPolicy(manifest, matchStudies) {
  const files = new Map();
  const duplicates = new Set();
  for (const entry of Array.isArray(manifest) ? manifest : []) {
    const { id, file } = entry ?? {};
    if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || file !== `${id}.html`) continue;
    if (files.has(id)) duplicates.add(id);
    files.set(id, file);
  }
  for (const id of duplicates) files.delete(id);

  function valid({ academyHref, destinationHref, studyId, query, district }) {
    // The Academy search box uses maxlength=120. Reject a malformed snapshot
    // rather than trimming it or falling back to a different room.
    if (typeof query !== 'string' || query.length > 120 || /[\r\n]/.test(query) ||
        typeof district !== 'string' || !districts.has(district)) return false;
    const url = academyUrl(academyHref);
    const file = files.get(studyId);
    return Boolean(url && file && destinationHref === new URL(file, url).href &&
      matchStudies(query, district).ids.has(studyId));
  }

  function readMarker(state) {
    if (!plainRecord(state) || !Object.hasOwn(state, ACADEMY_STUDY_RETURN_KEY)) return null;
    const memo = state[ACADEMY_STUDY_RETURN_KEY];
    if (!plainRecord(memo) || Object.keys(memo).length !== markerKeys.length ||
        !markerKeys.every(key => Object.hasOwn(memo, key)) ||
        memo.version !== VERSION || typeof memo.emptyBefore !== 'boolean') return null;
    return memo;
  }

  return Object.freeze({
    // undefined means do not touch the existing history entry. Other state is
    // carried through unchanged; non-record state is not ours to replace.
    capture(state, input) {
      if ((state !== null && !plainRecord(state)) || !plainRecord(input) || !valid(input)) return undefined;
      const { academyHref, destinationHref, studyId, query, district } = input;
      const emptyBefore = state === null ||
        (readMarker(state)?.emptyBefore === true && Object.keys(state).length === 1);
      return {
        ...state,
        [ACADEMY_STUDY_RETURN_KEY]: { version: VERSION, academyHref, destinationHref, studyId, query, district, emptyBefore },
      };
    },
    restore(state, academyHref) {
      const memo = readMarker(state);
      if (!memo || memo.academyHref !== academyHref || !valid(memo)) return null;
      const { studyId, query, district } = memo;
      return Object.freeze({ studyId, query, district });
    },
    clear(state) {
      if (!plainRecord(state) || !Object.hasOwn(state, ACADEMY_STUDY_RETURN_KEY)) return undefined;
      const next = { ...state };
      delete next[ACADEMY_STUDY_RETURN_KEY];
      return readMarker(state)?.emptyBefore === true && !Object.keys(next).length ? null : next;
    },
  });
}
