(function exposeDjHandoverController(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkDjHandoverController = api;
})(globalThis, () => {
  const activeStates = new Set(["offered", "accepted", "ready", "outro", "outro-complete", "intro"]);

  function createDjHandoverController({ window, document, broadcast }) {
    const offerButton = document.querySelector("#dj-handover-button");
    const dialog = document.querySelector("#dj-handover-dialog");
    const recipientSelect = document.querySelector("#dj-handover-recipient");
    const dialogStatus = document.querySelector("#dj-handover-dialog-status");
    const submitButton = document.querySelector("#dj-handover-offer");
    const retryButton = document.querySelector("#dj-handover-retry");
    const notice = document.querySelector("#dj-handover-notice");
    const noticeText = document.querySelector("#dj-handover-notice-text");
    const acceptButton = document.querySelector("#dj-handover-accept");
    const declineButton = document.querySelector("#dj-handover-decline");
    const cancelButton = document.querySelector("#dj-handover-cancel-active");
    let uid = "";
    let displayName = "";
    let current = null;
    let stopped = true;
    let polling = null;
    let generation = 0;
    let lastError = "";
    let timer = null;
    let handledKey = "";
    let incomingPrepared = false;
    let incomingConnected = false;
    let introCompletedRequest = "";
    let accountCache = null;
    let accountRequest = null;
    let dialogGeneration = 0;
    const isCurrent = token => !stopped && Boolean(uid) && token === generation;

    function isActive(handover) {
      return Boolean(handover && activeStates.has(handover.status)
        && Number.isFinite(Date.parse(handover.expiresAt)) && Date.parse(handover.expiresAt) > Date.now());
    }

    function render() {
      const active = isActive(current);
      const sender = active && current.fromUid === uid;
      const target = active && current.toUid === uid;
      offerButton.hidden = !uid || broadcast.state !== "live" || broadcast.canHandover === false || active;
      notice.hidden = !(sender || target || lastError);
      acceptButton.hidden = !(target && current.status === "offered");
      declineButton.hidden = !(target && current.status === "offered");
      cancelButton.hidden = !(sender && ["offered", "accepted", "ready"].includes(current.status));
      if (lastError) { noticeText.textContent = lastError; return; }
      if (!sender && !target) return;
      const otherName = sender ? current.toName : current.fromName;
      const messages = {
        offered: sender ? `Übergabe an „${otherName}“ angeboten · wartet auf Bestätigung.` : `Benutzername „${otherName}“ möchte die Sendung an dich übergeben.`,
        accepted: sender ? `Benutzername „${otherName}“ hat angenommen · Verbindung wird vorbereitet.` : `Übergabe von „${otherName}“ angenommen · verbinde stumm …`,
        ready: sender ? `Benutzername „${otherName}“ ist sendebereit · dein Outro startet jetzt.` : `Verbindung steht · wartet auf das Outro von „${otherName}“.`,
        outro: sender ? `Dein Outro läuft · danach übernimmt „${otherName}“.` : `„${otherName}“ spielt das Outro.`,
        "outro-complete": sender ? `„${otherName}“ startet jetzt das Intro.` : `Outro beendet · dein Intro startet jetzt.`,
        intro: sender ? `„${otherName}“ spielt das Intro.` : `Dein Intro läuft · danach übernimmt der Mixpilot.`,
      };
      noticeText.textContent = messages[current.status] || "DJ-Übergabe läuft …";
    }

    function setMessage(message, isError = false) {
      dialogStatus.textContent = message;
      dialogStatus.dataset.error = String(isError);
    }

    async function loadAccounts(refresh = false) {
      if (!refresh && accountCache && Date.now() - accountCache.loadedAt < 60000) return accountCache.accounts;
      if (accountRequest) return accountRequest.promise;
      const token = generation;
      const operation = {};
      accountRequest = operation;
      operation.promise = (async () => {
        const accounts = await window.mischwerk.listDjAccounts({ refresh: refresh || Boolean(accountCache) });
        const others = accounts.filter(account => account.uid !== uid);
        if (isCurrent(token)) accountCache = { accounts: others, loadedAt: Date.now() };
        return others;
      })().finally(() => { if (accountRequest === operation) accountRequest = null; });
      return operation.promise;
    }

    function showAccounts(others) {
      const selected = recipientSelect.value;
      recipientSelect.replaceChildren(new window.Option(others.length ? "DJ auswählen …" : "Keine weiteren DJs eingerichtet", ""));
      for (const account of others) {
        const option = new window.Option(account.username, account.uid);
        option.dataset.name = account.username;
        recipientSelect.add(option);
      }
      if (others.some(account => account.uid === selected)) recipientSelect.value = selected;
      recipientSelect.disabled = !others.length;
      submitButton.disabled = !recipientSelect.value;
    }

    async function openOfferDialog(refresh = false) {
      if (!uid || broadcast.state !== "live" || broadcast.canHandover === false || isActive(current)) return;
      const token = generation;
      const request = ++dialogGeneration;
      lastError = "";
      if (accountCache) showAccounts(accountCache.accounts);
      else {
        recipientSelect.replaceChildren(new window.Option("DJ-Liste wird geladen …", ""));
        recipientSelect.disabled = true;
      }
      recipientSelect.setAttribute("aria-busy", "true");
      submitButton.disabled = !recipientSelect.value;
      retryButton.hidden = true;
      setMessage("");
      // Der Dialog darf niemals auf einen entfernten Cloudabruf warten.
      if (!dialog.open) dialog.showModal();
      try {
        const others = await loadAccounts(refresh);
        if (!isCurrent(token) || request !== dialogGeneration || !dialog.open) return;
        showAccounts(others);
        retryButton.hidden = false;
        retryButton.textContent = "Liste aktualisieren";
      } catch (error) {
        if (!isCurrent(token) || request !== dialogGeneration || !dialog.open) return;
        if (!accountCache) recipientSelect.replaceChildren(new window.Option("DJ-Liste nicht verfügbar", ""));
        setMessage(error.message || "Die DJ-Liste konnte nicht geladen werden.", true);
        retryButton.hidden = false;
        retryButton.textContent = "Erneut laden";
      } finally {
        if (isCurrent(token) && request === dialogGeneration) recipientSelect.removeAttribute("aria-busy");
      }
    }

    async function createOffer() {
      if (stopped || !uid || broadcast.state !== "live") return;
      const token = generation;
      const targetUid = recipientSelect.value;
      if (!targetUid || targetUid === uid) {
        setMessage("Wähle einen anderen DJ aus.", true);
        return;
      }
      const option = recipientSelect.selectedOptions[0];
      const targetName = option?.dataset.name || option?.textContent.split(" · ")[0] || "DJ";
      const button = dialog.querySelector("#dj-handover-offer");
      button.disabled = true;
      setMessage("Übergabe wird angefragt …");
      try {
        const created = await window.mischwerk.createDjHandover({
          toUid: targetUid,
          toName: targetName,
          fromName: broadcast.presenterName || displayName || "DJ",
        });
        if (!isCurrent(token)) return;
        current = created;
        lastError = "";
        handledKey = "";
        dialog.close();
        render();
      } catch (error) {
        if (!isCurrent(token)) return;
        setMessage(error.message || "Die Übergabe konnte nicht angeboten werden.", true);
      } finally {
        if (isCurrent(token)) button.disabled = false;
      }
    }

    async function acceptOffer() {
      if (!current || current.status !== "offered" || current.toUid !== uid || incomingPrepared) return;
      const token = generation;
      const requestId = current.requestId;
      const stillActive = () => isCurrent(token) && current?.requestId === requestId && isActive(current);
      lastError = "";
      incomingPrepared = true;
      acceptButton.disabled = true;
      declineButton.disabled = true;
      try {
        await broadcast.prepareIncomingHandover({ edit: true });
        if (!stillActive()) throw new Error("Die Übergabe ist nicht mehr aktiv.");
        await window.mischwerk.transitionDjHandover({ requestId, status: "accepted" });
        if (!stillActive()) throw new Error("Die Übergabe ist nicht mehr aktiv.");
        await broadcast.connectIncomingHandover();
        if (!stillActive()) throw new Error("Die Übergabe ist nicht mehr aktiv.");
        incomingConnected = true;
        const ready = await window.mischwerk.transitionDjHandover({ requestId, status: "ready" });
        if (!isCurrent(token)) return;
        current = ready;
        render();
      } catch (error) {
        if (!isCurrent(token)) return;
        await broadcast.abortIncomingHandover().catch(() => {});
        if (!isCurrent(token)) return;
        incomingPrepared = false;
        incomingConnected = false;
        if (current?.requestId === requestId && isActive(current)) {
          await window.mischwerk.transitionDjHandover({ requestId, status: "cancelled" }).catch(() => {});
        }
        if (!isCurrent(token)) return;
        lastError = error.message || "Die Übernahme konnte nicht vorbereitet werden.";
        render();
      } finally {
        if (isCurrent(token)) { acceptButton.disabled = false; declineButton.disabled = false; }
      }
    }

    async function declineOffer() {
      if (!current || current.status !== "offered" || current.toUid !== uid) return;
      const token = generation;
      declineButton.disabled = true;
      try {
        const declined = await window.mischwerk.transitionDjHandover({ requestId: current.requestId, status: "declined" });
        if (!isCurrent(token)) return;
        current = declined;
        notice.hidden = true;
      } catch (error) { if(isCurrent(token)) { lastError = error.message || "Die Übergabe konnte nicht abgelehnt werden."; render(); } }
      finally { if(isCurrent(token)) declineButton.disabled = false; }
    }

    async function cancelOffer() {
      if (!current || !["offered", "accepted", "ready"].includes(current.status)) return;
      const token = generation;
      cancelButton.disabled = true;
      try {
        const cancelled = await window.mischwerk.transitionDjHandover({ requestId: current.requestId, status: "cancelled" });
        if (!isCurrent(token)) return;
        current = cancelled;
        if (current.toUid === uid && incomingPrepared) await broadcast.abortIncomingHandover();
        if (!isCurrent(token)) return;
        incomingPrepared = false;
        incomingConnected = false;
        render();
      } catch (error) { if(isCurrent(token)) { lastError = error.message || "Die Übergabe konnte nicht abgebrochen werden."; render(); } }
      finally { if(isCurrent(token)) cancelButton.disabled = false; }
    }

    async function runOutgoing(requestId) {
      const token = generation;
      handledKey = `${requestId}:ready`;
      const outgoing = await window.mischwerk.transitionDjHandover({ requestId, status: "outro" });
      if (!isCurrent(token)) return;
      current = outgoing;
      render();
      await broadcast.finishOutgoingHandover();
      if (!isCurrent(token)) return;
      const completed = await window.mischwerk.transitionDjHandover({ requestId, status: "outro-complete" });
      if (!isCurrent(token)) return;
      current = completed;
      render();
    }

    async function runIncomingIntro(requestId) {
      const token = generation;
      handledKey = `${requestId}:outro-complete`;
      const incoming = await window.mischwerk.transitionDjHandover({ requestId, status: "intro" });
      if (!isCurrent(token)) return;
      current = incoming;
      render();
      if (introCompletedRequest !== requestId) {
        try { await broadcast.startIncomingHandoverIntro(); }
        catch (error) { error.handoverAudioFailure = true; throw error; }
        introCompletedRequest = requestId;
      }
      if (!isCurrent(token)) return;
      const completed = await window.mischwerk.transitionDjHandover({ requestId, status: "complete" });
      if (!isCurrent(token)) return;
      current = completed;
      incomingPrepared = false;
      incomingConnected = false;
      lastError = "";
      render();
    }

    async function handleState(handover) {
      const token = generation;
      const previousRequestId = current?.requestId;
      const ownsIncoming = incomingPrepared || incomingConnected;
      if (handover?.requestId && handover.requestId !== previousRequestId) lastError = "";
      current = handover;
      render();
      if (!isActive(handover) || (ownsIncoming && (handover.toUid !== uid || handover.requestId !== previousRequestId))) {
        if (ownsIncoming) {
          await broadcast.abortIncomingHandover().catch(() => {});
          if (!isCurrent(token)) return;
          incomingPrepared = false;
          incomingConnected = false;
        }
        return;
      }
      if (handover.fromUid === uid && handover.status === "ready" && handledKey !== `${handover.requestId}:ready`) {
        try { await runOutgoing(handover.requestId); }
        catch (error) {
          if (!isCurrent(token)) return;
          await window.mischwerk.transitionDjHandover({ requestId: handover.requestId, status: "cancelled" }).catch(() => {});
          if (!isCurrent(token)) return;
          lastError = error.message || "Das Outro konnte nicht ausgespielt werden.";
        }
      } else if (handover.toUid === uid && ["outro-complete", "intro"].includes(handover.status)
          && incomingConnected && handledKey !== `${handover.requestId}:outro-complete`) {
        try { await runIncomingIntro(handover.requestId); }
        catch (error) {
          if (!isCurrent(token)) return;
          if (error.handoverAudioFailure) {
            await broadcast.abortIncomingHandover().catch(() => {});
            if (!isCurrent(token)) return;
            incomingPrepared = false;
            incomingConnected = false;
          } else handledKey = "";
          lastError = error.message || "Die Übernahmebestätigung wird erneut geprüft. Das Intro bleibt bis zur Freigabe gesperrt.";
        }
      }
      render();
    }

    async function poll() {
      if (stopped || polling || !uid) return;
      const token = generation;
      const operation = {};
      polling = operation;
      try {
        const handover = await window.mischwerk.loadDjHandover();
        if (!isCurrent(token)) return;
        await handleState(handover);
      } catch (error) {
        if (!isCurrent(token)) return;
        if (current && isActive(current)) {
          notice.hidden = false;
          noticeText.textContent = error.message || "Die Übergabe-Verbindung ist gerade nicht erreichbar.";
        }
      } finally {
        if (polling === operation) polling = null;
        if (isCurrent(token)) timer = window.setTimeout(poll, isActive(current) ? 900 : 7000);
      }
    }

    offerButton.addEventListener("click", () => void openOfferDialog());
    window.addEventListener?.("mischwerk-public-broadcast", render);
    retryButton.addEventListener("click", () => void openOfferDialog(true));
    recipientSelect.addEventListener("change", () => { submitButton.disabled = !recipientSelect.value; });
    dialog.addEventListener("close", () => { if (!dialog.open) ++dialogGeneration; });
    dialog.querySelector("#dj-handover-close").addEventListener("click", () => dialog.close());
    dialog.querySelector("#dj-handover-cancel").addEventListener("click", () => dialog.close());
    dialog.querySelector("#dj-handover-offer").addEventListener("click", () => void createOffer());
    acceptButton.addEventListener("click", () => void acceptOffer());
    declineButton.addEventListener("click", () => void declineOffer());
    cancelButton.addEventListener("click", () => void cancelOffer());

    return Object.freeze({
      setIdentity(nextUid, nextDisplayName = "") {
        if (uid && uid !== nextUid) this.stop();
        uid = typeof nextUid === "string" ? nextUid : "";
        displayName = typeof nextDisplayName === "string" ? nextDisplayName.trim().slice(0, 81) : "";
        if (stopped && uid) {
          stopped = false;
          void loadAccounts().catch(() => {});
          void poll();
        }
        render();
      },
      stop() {
        ++generation;
        stopped = true;
        window.clearTimeout(timer);
        timer = null;
        uid = "";
        current = null;
        polling = null;
        lastError = "";
        accountCache = null;
        accountRequest = null;
        ++dialogGeneration;
        if (dialog.open) dialog.close();
        offerButton.disabled = false;
        acceptButton.disabled = false;
        declineButton.disabled = false;
        dialog.querySelector("#dj-handover-offer").disabled = false;
        if (incomingPrepared || incomingConnected) void broadcast.abortIncomingHandover().catch(() => {});
        incomingPrepared = false;
        incomingConnected = false;
        handledKey = "";
        render();
      },
      refresh: poll,
    });
  }

  return { createDjHandoverController };
});
