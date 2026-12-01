(function () {
  if (location.protocol !== "file:") return;
  var endpoint = "https://europe-west3-radio-mischwerk.cloudfunctions.net/getPublicStationState";
  var availability = document.getElementById("wishbox-availability");
  var feedback = document.getElementById("wishbox-feedback");
  var detail = document.getElementById("wishbox-status-detail");
  var formFields = document.querySelectorAll("#wishbox-form input, #wishbox-submit");
  var refreshing = false;
  function publish(open, failed) {
    window.dispatchEvent(new CustomEvent("radio:wishbox-availability", { detail: { open: open === true, available: !failed } }));
    if (availability) {
      availability.textContent = failed ? "Wunschbox-Status nicht verfügbar" : (open ? "Wunschbox geöffnet" : "Wunschbox geschlossen");
      availability.dataset.open = String(open === true);
    }
    formFields.forEach(function (field) { field.disabled = true; });
    if (feedback && detail) {
      feedback.textContent = failed ? "Die Wunschbox ist momentan nicht erreichbar." : open ? "Die Wunschbox ist geöffnet." : "Die Wunschbox ist gerade geschlossen.";
      detail.textContent = failed ? "Bitte versuche es später erneut." : open ? "" : "Du kannst später wieder einen Musikwunsch senden.";
    }
  }
  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    try {
      var response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw new Error("status_unavailable");
      var state = await response.json();
      publish(state && state.wishboxOpen === true, false);
    } catch (_) {
      publish(false, true);
    } finally {
      refreshing = false;
    }
  }
  refresh();
  window.setInterval(refresh, 10_000);
}());
