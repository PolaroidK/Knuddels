(function exposeCloudQueueResolution(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkCloudQueueResolution = api;
})(globalThis, () => {
  function resolveCloudQueueIds(entries, localIdsByKey) {
    const resolved = entries.map(entry => localIdsByKey.get(entry.key) || null);
    const queueRestored = resolved.every(trackId => typeof trackId === "string");
    return { queueRestored, queue: queueRestored ? resolved : [],
      unmatchedQueueCount: queueRestored ? 0 : resolved.filter(trackId => !trackId).length };
  }
  return { resolveCloudQueueIds };
});
