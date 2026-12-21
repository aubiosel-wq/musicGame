import { DISTRICTS, atlasRooms, createAtlasSearchIndex } from './learning-atlas-model.js';

const MAX_QUERY_LENGTH = 120;
const DISTRICT_IDS = new Set(DISTRICTS.map(({ id }) => id));
const DISTRICT_LABELS = Object.freeze({
  pulse: 'Rhythm Court',
  score: 'Score Gallery',
  sound: 'Acoustics Hall',
  stage: 'Ensemble Stage',
  culture: 'Tradition Hall',
  field: 'New Studios',
});

// The filter uses the same district inventory and order as the Atlas. The
// English labels belong to the Academy sidebar, not the lesson manifest.
export const ACADEMY_STUDY_DISTRICTS = Object.freeze([
  Object.freeze({ id: 'all', label: 'All districts' }),
  ...DISTRICTS.map(({ id, name }) => Object.freeze({ id, label: DISTRICT_LABELS[id] ?? name })),
]);

// The Academy sidebar filters the registered route list in place. Reuse the
// Atlas's descriptions and matching, but do not use its search ranking to
// rearrange links or create a new link for an attached practice.
export function createAcademyStudyMatcher(manifest = []) {
  const entries = (Array.isArray(manifest) ? manifest : []).filter(entry =>
    typeof entry?.id === 'string' && typeof entry.file === 'string' &&
    typeof entry.title === 'string' && entry.title.trim());
  const byId = new Map(atlasRooms(entries).map(room => [room.id, room]));
  const atlas = entries.find(({ id, file }) => id === 'learning-atlas' && file === 'learning-atlas.html');
  if (atlas) byId.set(atlas.id, { id: atlas.id, file: atlas.file, title: atlas.title });
  const orderedRooms = [...new Set(entries.filter(({ id, file }) => byId.get(id)?.file === file)
    .map(({ id }) => byId.get(id)))];
  // Match the Atlas floor layout: legacy/unknown room metadata goes into New
  // Studios. The standalone Atlas index is only visible in the full catalogue.
  const districtIds = new Map(ACADEMY_STUDY_DISTRICTS.map(({ id }) => [id, new Set()]));
  for (const { id, area } of orderedRooms) {
    districtIds.get('all').add(id);
    if (id !== 'learning-atlas') districtIds.get(DISTRICT_IDS.has(area) ? area : 'field').add(id);
  }

  // Blank/district-only browsing needs no text index. Each room is indexed
  // when its district first needs it; the same normalized fields are reused
  // in All and across district changes. Atlas otherwise substitutes "00" for
  // an unset rank, a number the sidebar does not display or search.
  let search;

  return (query, district = 'all') => {
    const candidates = districtIds.get(district);
    // An explicit unknown district is not the same as selecting All.
    if (!candidates) return { active: true, ids: new Set() };
    const phrase = typeof query === 'string' ? query.slice(0, MAX_QUERY_LENGTH).trim() : '';
    if (!phrase) return { active: district !== 'all', ids: new Set(candidates) };
    // Decorative punctuation alone is not the same as clearing the field.
    if (!/[\p{L}\p{N}]/u.test(phrase.normalize('NFKD'))) return { active: true, ids: new Set() };
    search ??= createAtlasSearchIndex(orderedRooms.map(room => ({ ...room, rank: '  ' })), { ranked: false, lazy: true });
    const ids = new Set();
    for (const { id } of search(phrase, district === 'all' ? undefined : room => candidates.has(room.id))) ids.add(id);
    return { active: true, ids };
  };
}
