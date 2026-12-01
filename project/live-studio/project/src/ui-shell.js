(function (root) {
  "use strict";

  // Zuständigkeit: shell. Zustand bleibt in dieser Programminstanz.
  function createShellPanel(dependencies) {
    let clockLabel,
      quitApplicationButton,
      confirmationDialog,
      confirmationTitle,
      confirmationMessage,
      confirmationAcceptButton,
      confirmationCancelButton,
      confirmationResolver;
    function confirmWithMischwerk({
      title,
      message,
      acceptLabel,
      showCancel = true,
    }) {
      if (confirmationDialog.open) return Promise.resolve(false);
      confirmationTitle.textContent = title;
      confirmationMessage.textContent = message;
      confirmationAcceptButton.textContent = acceptLabel;
      confirmationCancelButton.hidden = !showCancel;
      confirmationDialog.returnValue = "";
      return new Promise((resolve) => {
        confirmationResolver = resolve;
        confirmationDialog.showModal();
        confirmationAcceptButton.focus();
      });
    }

    function formatTime(value) {
      if (!Number.isFinite(value) || value < 0) return "--:--";
      const total = Math.floor(value);
      return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    }

    function formatTrackDuration(value) {
      if (!Number.isFinite(value) || value < 0) return "—:—";
      const total = Math.floor(value);
      return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
    }

    function formatTotalDuration(value) {
      if (!Number.isFinite(value) || value < 0) return "—";
      const total = Math.floor(value);
      const hours = Math.floor(total / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const seconds = total % 60;
      return `${hours} Std. ${minutes} Min. ${seconds} Sek.`;
    }

    function escapeText(value) {
      return String(value).replace(
        /[&<>"']/g,
        (character) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[character],
      );
    }

    function updateClock() {
      clockLabel.textContent = new Intl.DateTimeFormat("de-DE", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date());
    }

    function prepare() {
      clockLabel = document.querySelector("#clock");
      quitApplicationButton = document.querySelector("#quit-application");
      confirmationDialog = document.querySelector("#confirmation-dialog");
      confirmationTitle = document.querySelector("#confirmation-title");
      confirmationMessage = document.querySelector("#confirmation-message");
      confirmationAcceptButton = document.querySelector("#confirmation-accept");
      confirmationCancelButton = document.querySelector("#confirmation-cancel");
      confirmationResolver = null;
    }
    function connect() {
      confirmationDialog.addEventListener("close", () => {
        const resolve = confirmationResolver;
        confirmationResolver = null;
        resolve?.(confirmationDialog.returnValue === "accept");
      });
      confirmationDialog.addEventListener("click", (event) => {
        if (event.target === confirmationDialog)
          confirmationDialog.close("cancel");
      });
      document
        .querySelector("#confirmation-close")
        .addEventListener("click", () => confirmationDialog.close("cancel"));
      confirmationCancelButton.addEventListener("click", () =>
        confirmationDialog.close("cancel"),
      );
      confirmationAcceptButton.addEventListener("click", () =>
        confirmationDialog.close("accept"),
      );
      window.mischwerk.onApplicationNotice((notice) => {
        void confirmWithMischwerk({ ...notice, showCancel: false });
      });
      quitApplicationButton.addEventListener("click", () => {
        const isLive = dependencies.show.isBroadcastActive();
        void confirmWithMischwerk({
          title: isLive
            ? "Sendung stoppen und MischWerk Live Studio beenden?"
            : "MischWerk Live Studio beenden?",
          message: isLive
            ? "Die laufende Sendung wird beendet und die Anwendung geschlossen."
            : "Möchtest du MischWerk wirklich schließen?",
          acceptLabel: "Programm beenden",
        })
          .then((confirmed) => {
            if (confirmed) return window.mischwerk.quitApplication();
          })
          .catch(() => {});
      });
      const appearance = () => ({ theme: document.documentElement.dataset.theme, mode: document.documentElement.dataset.mode });
      document.querySelector("#live-info-open").addEventListener("click", () => {
        void window.mischwerk.openLiveInfo(appearance()).catch(() => confirmWithMischwerk({ title: "Liveinfos", message: "Das Liveinfo-Fenster konnte nicht geöffnet werden.", acceptLabel: "OK", showCancel: false }));
      });
      new MutationObserver(() => { void window.mischwerk.updateLiveInfoTheme?.(appearance()).catch(() => {}); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-mode"] });
      setInterval(updateClock, 30_000);
    }
    return {
      prepare,
      connect,
      confirmWithMischwerk,
      escapeText,
      formatTime,
      formatTotalDuration,
      formatTrackDuration,
      updateClock,
    };
  }
  root.MischwerkShellPanel = { createShellPanel };
})(window);
