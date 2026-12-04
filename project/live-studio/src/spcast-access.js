(function exposeSpcastAccess(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkSpcastAccess = api;
})(globalThis, () => {
  function mountpointForModeratorId(value) {
    const id = typeof value === "string" ? value.trim() : "";
    const number = Number(id);
    if (!/^[0-9]+$/.test(id) || !Number.isSafeInteger(number) || number < 1)
      throw Object.assign(new Error("Bitte gib eine gültige Moderator-ID als positive ganze Zahl ein."), { isUserMessage: true });
    return `/dj${String(number).padStart(2, "0")}`;
  }

  function moderatorIdFromMountpoint(mountpoint) {
    const match = typeof mountpoint === "string" && /^\/dj([0-9]+)$/.exec(mountpoint);
    if (!match) return "";
    try {
      return mountpointForModeratorId(match[1]) === mountpoint ? String(Number(match[1])) : "";
    } catch { return ""; }
  }

  return { mountpointForModeratorId, moderatorIdFromMountpoint };
});
