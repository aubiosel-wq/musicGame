import { atlasRooms, searchAtlas } from './learning-atlas-model.js';

const MAX_QUERY_LENGTH = 120;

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
  const orderedIds = orderedRooms.map(({ id }) => id);
  // Atlas substitutes "00" for an unset number. Sidebar links have no
  // numbers, so give its matcher a two-character, normalized-away placeholder.
  const searchableRooms = orderedRooms.map(room => ({ ...room, rank: '  ' }));

  return query => {
    const phrase = typeof query === 'string' ? query.slice(0, MAX_QUERY_LENGTH).trim() : '';
    if (!phrase) return { active: false, ids: new Set(orderedIds) };
    // Decorative punctuation alone is not the same as clearing the field.
    if (!/[\p{L}\p{N}]/u.test(phrase.normalize('NFKD'))) return { active: true, ids: new Set() };
    const matching = new Set(searchAtlas(searchableRooms, phrase).map(({ id }) => id));
    return { active: true, ids: new Set(orderedIds.filter(id => matching.has(id))) };
  };
}
