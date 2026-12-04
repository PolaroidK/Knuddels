(function (root) {
  "use strict";

  // Zuständigkeit: help. Zustand bleibt in dieser Programminstanz.
  function createHelpPanel(dependencies) {
    let helpOpenButton,
      helpDialog,
      guidedTourDialog,
      guidedTourOverlay,
      guidedTourMaskBase,
      guidedTourMaskHole,
      guidedTourFrame,
      guidedTourCard,
      guidedTourProgress,
      guidedTourTitle,
      guidedTourDescription,
      guidedTourPreviousButton,
      guidedTourNextButton,
      studioTourSteps,
      guidedTourSteps,
      guidedTourOrigin,
      guidedTourStepIndex,
      guidedTourOpenedSettings,
      suppressGuidedTourFocusRestore;
    function setGuidedTourSettingsContext(step) {
      const needsSettings = Boolean(step.settingsTab);
      if (needsSettings && !dependencies.settings.isOpen()) {
        suppressGuidedTourFocusRestore += 1;
        guidedTourDialog.close();
        dependencies.settings.openOnTab(step.settingsTab);
        guidedTourOpenedSettings = true;
        guidedTourDialog.showModal();
      } else if (
        !needsSettings &&
        dependencies.settings.isOpen() &&
        guidedTourOpenedSettings
      ) {
        suppressGuidedTourFocusRestore += 1;
        guidedTourDialog.close();
        dependencies.settings.close();
        guidedTourOpenedSettings = false;
        guidedTourDialog.showModal();
      } else if (needsSettings) {
        dependencies.settings.activateSettingsTab(step.settingsTab);
      }
    }

    function renderGuidedTourStep() {
      const step = guidedTourSteps[guidedTourStepIndex];
      setGuidedTourSettingsContext(step);
      const target =
        document.querySelector(step.target) ||
        (step.fallbackTarget && document.querySelector(step.fallbackTarget));
      if (!target) return guidedTourDialog.close();

      target.scrollIntoView({ block: "nearest", inline: "nearest" });
      guidedTourProgress.textContent = `Schritt ${guidedTourStepIndex + 1} von ${guidedTourSteps.length}`;
      guidedTourTitle.textContent = step.title;
      guidedTourDescription.textContent = step.description;
      guidedTourPreviousButton.disabled = guidedTourStepIndex === 0;
      guidedTourNextButton.textContent =
        guidedTourStepIndex === guidedTourSteps.length - 1
          ? "Fertig"
          : "Weiter";

      requestAnimationFrame(() => {
        const rect = target.getBoundingClientRect();
        const padding = 7;
        const x = Math.max(4, rect.left - padding);
        const y = Math.max(4, rect.top - padding);
        const width = Math.min(
          window.innerWidth - x - 4,
          rect.width + padding * 2,
        );
        const height = Math.min(
          window.innerHeight - y - 4,
          rect.height + padding * 2,
        );

        guidedTourOverlay.setAttribute(
          "viewBox",
          `0 0 ${window.innerWidth} ${window.innerHeight}`,
        );
        guidedTourOverlay.setAttribute("width", String(window.innerWidth));
        guidedTourOverlay.setAttribute("height", String(window.innerHeight));
        for (const shape of [
          guidedTourMaskBase,
          guidedTourMaskHole,
          guidedTourFrame,
        ]) {
          shape.setAttribute("x", String(shape === guidedTourMaskBase ? 0 : x));
          shape.setAttribute("y", String(shape === guidedTourMaskBase ? 0 : y));
          shape.setAttribute(
            "width",
            String(shape === guidedTourMaskBase ? window.innerWidth : width),
          );
          shape.setAttribute(
            "height",
            String(shape === guidedTourMaskBase ? window.innerHeight : height),
          );
        }

        const cardHeight = guidedTourCard.getBoundingClientRect().height;
        const cardWidth = guidedTourCard.getBoundingClientRect().width;
        const left = Math.max(
          16,
          Math.min(rect.left, window.innerWidth - cardWidth - 16),
        );
        let top = rect.bottom + 18;
        if (top + cardHeight > window.innerHeight - 16)
          top = rect.top - cardHeight - 18;
        top = Math.max(16, Math.min(top, window.innerHeight - cardHeight - 16));
        guidedTourCard.style.left = `${left}px`;
        guidedTourCard.style.top = `${top}px`;
        guidedTourNextButton.focus({ preventScroll: true });
      });
    }

    function closeGuidedTour() {
      if (guidedTourDialog.open) guidedTourDialog.close();
    }

    function startGuidedTour({
      origin = helpOpenButton,
    } = {}) {
      if (helpDialog.open) helpDialog.close();
      dependencies.settings.close();
      guidedTourSteps = studioTourSteps;
      guidedTourOrigin = origin;
      guidedTourStepIndex = 0;
      guidedTourOpenedSettings = false;
      guidedTourDialog.showModal();
      renderGuidedTourStep();
    }

    function prepare() {
      helpOpenButton = document.querySelector("#help-open");
      helpDialog = document.querySelector("#help-dialog");
      guidedTourDialog = document.querySelector("#guided-tour-dialog");
      guidedTourOverlay = document.querySelector("#guided-tour-overlay");
      guidedTourMaskBase = document.querySelector("#guided-tour-mask-base");
      guidedTourMaskHole = document.querySelector("#guided-tour-mask-hole");
      guidedTourFrame = document.querySelector("#guided-tour-frame");
      guidedTourCard = document.querySelector("#guided-tour-card");
      guidedTourProgress = document.querySelector("#guided-tour-progress");
      guidedTourTitle = document.querySelector("#guided-tour-title");
      guidedTourDescription = document.querySelector(
        "#guided-tour-description",
      );
      guidedTourPreviousButton = document.querySelector(
        "#guided-tour-previous",
      );
      guidedTourNextButton = document.querySelector("#guided-tour-next");
      studioTourSteps = window.MischwerkHelpContent.studioTourSteps;
      guidedTourSteps = studioTourSteps;
      guidedTourOrigin = helpOpenButton;
      guidedTourStepIndex = 0;
      guidedTourOpenedSettings = false;
      suppressGuidedTourFocusRestore = 0;
    }
    function connect() {
      document
        .querySelector("#guided-tour-start")
        .addEventListener("click", () => startGuidedTour());
guidedTourPreviousButton.addEventListener("click", () => {
        if (guidedTourStepIndex === 0) return;
        guidedTourStepIndex -= 1;
        renderGuidedTourStep();
      });
      guidedTourNextButton.addEventListener("click", () => {
        if (guidedTourStepIndex === guidedTourSteps.length - 1)
          return closeGuidedTour();
        guidedTourStepIndex += 1;
        renderGuidedTourStep();
      });
      document
        .querySelector("#guided-tour-close")
        .addEventListener("click", closeGuidedTour);
      document
        .querySelector("#guided-tour-exit")
        .addEventListener("click", closeGuidedTour);
      guidedTourDialog.addEventListener("click", (event) => {
        if (event.target === guidedTourDialog) closeGuidedTour();
      });
      guidedTourDialog.addEventListener("close", () => {
        if (suppressGuidedTourFocusRestore > 0) {
          suppressGuidedTourFocusRestore -= 1;
          return;
        }
        if (
          guidedTourOpenedSettings &&
          dependencies.settings.isOpen()
        ) {
          document
            .querySelector('[data-settings-tab][aria-selected="true"]')
            ?.focus();
        } else {
          guidedTourOrigin.focus();
        }
      });
      window.addEventListener("resize", () => {
        if (guidedTourDialog.open) renderGuidedTourStep();
      });
      helpOpenButton.addEventListener("click", () => {
        helpDialog.showModal();
        dependencies.settings.markInactive();
        helpOpenButton.setAttribute("aria-expanded", "true");
      });
      document
        .querySelector("#help-close")
        .addEventListener("click", () => helpDialog.close());
      helpDialog.addEventListener("close", () =>
        helpOpenButton.setAttribute("aria-expanded", "false"),
      );
      helpDialog.addEventListener("click", (event) => {
        if (event.target === helpDialog) helpDialog.close();
      });
    }
    return {
      prepare,
      connect,
      isGuidedTourOpen: () => guidedTourDialog.open,
      markInactive() {
        helpOpenButton.setAttribute("aria-expanded", "false");
      },
    };
  }
  root.MischwerkHelpPanel = { createHelpPanel };
})(window);
