export const ACADEMY_SAVE_KEY = 'overtone-academy-v1';

// Keep the exact bytes loaded by this tab, not a re-serialized version of them.
// The storage getter is optional, including when accessing it throws.
export function openAcademySave(getStorage) {
  let storage, expected;
  try {
    const candidate = getStorage();
    expected = candidate.getItem(ACADEMY_SAVE_KEY);
    storage = candidate;
  } catch {
    // No trustworthy starting snapshot: keep play in memory for this tab.
  }
  const initialRaw = expected ?? null;
  let conflicted = false;

  return {
    initialRaw,
    save(prefs) {
      if (conflicted) return 'conflict';
      if (!storage) return 'unavailable';
      try {
        const next = JSON.stringify(prefs);
        if (typeof next !== 'string') return 'unavailable';
        // Best effort, not an atomic compare-and-swap across browser documents.
        if (storage.getItem(ACADEMY_SAVE_KEY) !== expected) {
          conflicted = true;
          return 'conflict';
        }
        if (next === expected) return 'unchanged';
        storage.setItem(ACADEMY_SAVE_KEY, next);
        expected = next;
        return 'saved';
      } catch {
        return 'unavailable';
      }
    },
  };
}
