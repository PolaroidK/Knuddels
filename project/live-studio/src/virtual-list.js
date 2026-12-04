(function registerMischwerkVirtualList(global) {
  function calculateVirtualRange(itemCount, scrollOffset, viewportSize, itemSize, overscan = 10, threshold = 80) {
    const count = Number.isFinite(itemCount) ? Math.max(0, Math.floor(itemCount)) : 0;
    const size = Number.isFinite(itemSize) && itemSize > 0 ? itemSize : 1;
    const viewport = Number.isFinite(viewportSize) ? Math.max(0, viewportSize) : 0;
    const buffer = Number.isFinite(overscan) ? Math.max(0, Math.floor(overscan)) : 0;

    if (count <= threshold) {
      return { start: 0, end: count, top: 0, bottom: 0 };
    }

    const maximumOffset = Math.max(0, count * size - viewport);
    const offset = Number.isFinite(scrollOffset) ? Math.max(0, Math.min(scrollOffset, maximumOffset)) : 0;
    const firstVisible = Math.floor(offset / size);
    const visibleEnd = Math.min(count, firstVisible + Math.max(1, Math.ceil(viewport / size)));
    const start = Math.max(0, firstVisible - buffer);
    const end = Math.min(count, visibleEnd + buffer);

    return {
      start,
      end,
      top: start * size,
      bottom: (count - end) * size,
    };
  }

  const api = Object.freeze({ calculateVirtualRange });
  if (typeof module === "object" && module.exports) module.exports = api;
  else global.MischwerkVirtualList = api;
})(globalThis);
