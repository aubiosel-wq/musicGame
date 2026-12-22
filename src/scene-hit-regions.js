// Rectangles and pointer coordinates use CSS pixels, not canvas bitmap pixels.
// Prepare once per published layout. Do not shrink ambiguous or clipped targets
// to make them pass: a scene can retain its native fallback without that layout.
export function prepareSceneHitRegions(targets, bounds) {
  if (!Array.isArray(targets) || !bounds || typeof bounds !== 'object') return null;
  const { width, height, origin = 'top-left' } = bounds;
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0 ||
      (origin !== 'top-left' && origin !== 'center')) return null;

  const ids = new Set(), regions = [], edges = [], overlaps = [];
  for (const target of targets) {
    if (!target || typeof target !== 'object') return null;
    const { id, x: rawX, y: rawY, w, h } = target;
    if (typeof id !== 'string' || !id.trim() || ids.has(id) ||
        !Number.isFinite(rawX) || !Number.isFinite(rawY) ||
        !Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) return null;
    const x = origin === 'center' ? rawX - w / 2 : rawX;
    const y = origin === 'center' ? rawY - h / 2 : rawY;
    const right = x + w, bottom = y + h;
    if (x < 0 || y < 0 || right > width || bottom > height || right <= x || bottom <= y) return null;

    for (const before of edges) {
      if (x < before.right && before.x < right && y < before.bottom && before.y < bottom)
        overlaps.push(Object.freeze([before.id, id]));
    }
    ids.add(id);
    regions.push(Object.freeze({ id, x, y, w, h }));
    edges.push({ id, x, y, right, bottom });
  }

  const hasOverlap = overlaps.length !== 0;
  function pick(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    let found = null;
    for (const r of edges) {
      // Left/top inclusive; right/bottom exclusive. Adjacent rectangles may
      // share an edge without dispatch depending on registration order.
      if (x >= r.x && x < r.right && y >= r.y && y < r.bottom) {
        if (!hasOverlap) return r.id;
        if (found !== null) return null;
        found = r.id;
      }
    }
    return found;
  }

  return Object.freeze({ regions: Object.freeze(regions), overlaps: Object.freeze(overlaps), pick });
}
