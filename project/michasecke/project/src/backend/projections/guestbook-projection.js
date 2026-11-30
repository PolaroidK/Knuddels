App._projectGuestbookView = function(entries) {
  entries = entries || [];
  return {
    guestbook: entries.slice(0, 1),
    guestbookTotal: entries.length,
    guestbookPages: Math.max(1, entries.length)
  };
};
