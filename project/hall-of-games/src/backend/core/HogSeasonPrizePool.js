// Kapselt bestätigte Saison-Einzahlungen und ausfallsichere Bot-Auszahlungen.
HOG.core.createSeasonPrizePool = function () {
  function amount(cents) { return typeof KnuddelAmount !== 'undefined' && KnuddelAmount.fromCents ? KnuddelAmount.fromCents(cents) : null; }
  function number(value) { return Math.max(0, Math.round(Number(value) || 0)); }
  function bot() { try { return KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null; } catch (error) { return null; } }
  function log(text) { var logger; try { logger = KnuddelsServer.getDefaultLogger && KnuddelsServer.getDefaultLogger(); if (logger && logger.warn) { logger.warn(text); } } catch (error) {} }
  function collect(user, cents, reason, success, failure) {
    var value = amount(cents);
    if (!value || !user || !user.canTransferKnuddelToApp || !user.transferKnuddelToApp) { failure('Knuddel-Einzahlungen werden von diesem Server nicht unterstützt.'); return false; }
    if (!user.canTransferKnuddelToApp(value)) { failure('Du kannst den erforderlichen Einsatz momentan nicht verwenden.'); return false; }
    user.transferKnuddelToApp(value, reason, { transferReason: reason, onSuccess: success, onError: function (message) { failure(message || 'Der Einsatz konnte nicht eingezogen werden.'); } });
    return true;
  }
  function availableCents() { var value, current = bot(); try { value = current && current.getKnuddelAmount && current.getKnuddelAmount(); return value && value.getKnuddelCents ? value.getKnuddelCents() : -1; } catch (error) { return -1; } }
  function availableFor(user) { var value; try { value = user && user.getMaxKnuddelToApp && user.getMaxKnuddelToApp(); return value && value.getKnuddelCents ? number(value.getKnuddelCents()) : -1; } catch (error) { return -1; } }
  function pay(user, cents, reason, success, failure) {
    var current = bot(), value = amount(cents), available = availableCents();
    if (!value || !current || !current.transferKnuddel) { failure('Die Gewinnauszahlung wird von diesem Server nicht unterstützt.'); return false; }
    if (available >= 0 && available < cents) { failure('Der Saison-Topf ist für diese Auszahlung noch nicht verfügbar.'); return false; }
    current.transferKnuddel(user, value, { displayReasonText: reason, transferDisplayType: typeof KnuddelTransferDisplayType !== 'undefined' ? KnuddelTransferDisplayType.Private : undefined, onSuccess: success, onError: function (message) { log('Saisonauszahlung fehlgeschlagen: ' + message); failure(message || 'Die Gewinnauszahlung ist fehlgeschlagen.'); } });
    return true;
  }
  return { collect: collect, pay: pay, number: number, availableFor: availableFor };
};
