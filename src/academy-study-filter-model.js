import { DISTRICTS, atlasRooms, searchAtlas } from './learning-atlas-model.js';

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
  // Atlas substitutes "00" for an unset number. Sidebar links have no
  // numbers, so give its matcher a two-character, normalized-away placeholder.
  const searchableRooms = orderedRooms.map(room => ({ ...room, rank: '  ' }));
  // Match the Atlas floor layout: legacy/unknown room metadata goes into New
  // Studios. The standalone Atlas index is not itself a room in any district.
  const districtByRoom = room => room.id === 'learning-atlas'
    ? null : DISTRICT_IDS.has(room.area) ? room.area : 'field';
  const districtRooms = new Map(ACADEMY_STUDY_DISTRICTS.map(({ id }) =>
    [id, id === 'all' ? searchableRooms : searchableRooms.filter(room => districtByRoom(room) === id)]));

  return (query, district = 'all') => {
    const candidates = districtRooms.get(district);
    // An explicit unknown district is not the same as selecting All.
    if (!candidates) return { active: true, ids: new Set() };
    const phrase = typeof query === 'string' ? query.slice(0, MAX_QUERY_LENGTH).trim() : '';
    if (!phrase) return { active: district !== 'all', ids: new Set(candidates.map(({ id }) => id)) };
    // Decorative punctuation alone is not the same as clearing the field.
    if (!/[\p{L}\p{N}]/u.test(phrase.normalize('NFKD'))) return { active: true, ids: new Set() };
    const matching = new Set(searchAtlas(candidates, phrase).map(({ id }) => id));
    return { active: true, ids: new Set(candidates.map(({ id }) => id).filter(id => matching.has(id))) };
  };
}
