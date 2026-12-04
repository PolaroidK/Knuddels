(function (root) {
  "use strict";
  function createTableColumns({ preferenceKey }) {
    let drag;
    const definitions = [
      { panel: ".library-panel", head: ".table-head", list: "#track-list", key: "library-columns", indexes: [0, 1, 2, 3, 4], prefix: "", suffix: "38px" },
      { panel: ".queue-panel", head: ".queue-table-head", list: "#queue-list", key: "queue-columns", indexes: [1, 2, 3, 4], prefix: "24px", suffix: "30px" },
    ].map(definition => {
      const panel = document.querySelector(definition.panel), head = panel.querySelector(definition.head), list = panel.querySelector(definition.list);
      head.removeAttribute("aria-hidden");
      return { ...definition, panel, head, list, cells: definition.indexes.map(index => head.children[index]), property: `--${definition.key}` };
    });
    const valid = (weights, count) => Array.isArray(weights) && weights.length === count && weights.every(value => typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 10);
    function apply(definition, weights) {
      if (!weights) definition.panel.style.removeProperty(definition.property);
      else definition.panel.style.setProperty(definition.property, [definition.prefix, ...weights.map(value => `minmax(0, ${value.toFixed(6)}fr)`), definition.suffix].filter(Boolean).join(" "));
      updateHandles(definition);
    }
    function save(definition, weights) {
      try { localStorage.setItem(preferenceKey(definition.key), JSON.stringify(weights)); } catch {}
    }
    function updateHandles(definition) {
      definition.cells.slice(0, -1).forEach((cell, index) => {
        const handle = cell.querySelector(".column-resize-handle");
        if (!handle) return;
        const width = Math.round(cell.getBoundingClientRect().width), pair = width + Math.round(definition.cells[index + 1].getBoundingClientRect().width);
        handle.setAttribute("aria-valuenow", String(width)); handle.setAttribute("aria-valuemin", "0"); handle.setAttribute("aria-valuemax", String(pair));
      });
    }
    function resize(definition, index, delta, widths) {
      const total = widths[index] + widths[index + 1], minimum = Math.min(36, total / 4);
      if (total <= 0) return;
      const next = [...widths]; next[index] = Math.max(minimum, Math.min(total - minimum, widths[index] + delta)); next[index + 1] = total - next[index];
      const sum = next.reduce((a, b) => a + b, 0), weights = next.map(value => value / sum);
      apply(definition, weights); return weights;
    }
    function finish(cancel = false) {
      if (!drag) return;
      const current = drag; drag = null; document.documentElement.classList.remove("is-resizing-columns");
      if (cancel || current.key !== preferenceKey(current.definition.key)) {
        if (current.original) current.definition.panel.style.setProperty(current.definition.property, current.original);
        else current.definition.panel.style.removeProperty(current.definition.property);
      } else if (current.weights) save(current.definition, current.weights);
      updateHandles(current.definition);
    }
    for (const definition of definitions) {
      definition.cells.slice(0, -1).forEach((cell, index) => {
        cell.classList.add("resizable-column");
        const handle = document.createElement("span"); handle.className = "column-resize-handle"; handle.tabIndex = 0;
        handle.setAttribute("role", "separator"); handle.setAttribute("aria-orientation", "vertical");
        handle.setAttribute("aria-label", `Spaltenbreite ${cell.textContent.trim()}`); handle.title = "Spaltenbreite ändern";
        cell.append(handle);
        handle.addEventListener("pointerdown", event => {
          if (event.button !== 0 || definition.cells.some(item => !item.getBoundingClientRect().width)) return;
          event.preventDefault(); event.stopPropagation(); finish(true);
          drag = { definition, index, x: event.clientX, pointerId: event.pointerId, widths: definition.cells.map(item => item.getBoundingClientRect().width), key: preferenceKey(definition.key), original: definition.panel.style.getPropertyValue(definition.property) };
          handle.focus({ preventScroll: true });
          try { handle.setPointerCapture(event.pointerId); } catch {}
          document.documentElement.classList.add("is-resizing-columns");
        });
        handle.addEventListener("dblclick", event => {
          event.preventDefault(); event.stopPropagation(); finish(true); apply(definition, null);
          try { localStorage.removeItem(preferenceKey(definition.key)); } catch {}
        });
        handle.addEventListener("keydown", event => {
          if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
          event.preventDefault(); event.stopPropagation();
          if (event.key === "Home") { apply(definition, null); try { localStorage.removeItem(preferenceKey(definition.key)); } catch {} return; }
          const weights = resize(definition, index, (event.key === "ArrowRight" ? 1 : -1) * (event.shiftKey ? 24 : 8), definition.cells.map(item => item.getBoundingClientRect().width));
          if (weights) save(definition, weights);
        });
      });
      let frame;
      const observer = new ResizeObserver(() => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          const scrollbar = `${Math.max(0, definition.list.offsetWidth - definition.list.clientWidth)}px`;
          if (definition.head.style.getPropertyValue("--table-scrollbar-width") !== scrollbar)
            definition.head.style.setProperty("--table-scrollbar-width", scrollbar);
          updateHandles(definition);
        });
      });
      observer.observe(definition.list); observer.observe(definition.head);
    }
    document.addEventListener("pointermove", event => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      event.preventDefault(); drag.weights = resize(drag.definition, drag.index, event.clientX - drag.x, drag.widths);
    });
    document.addEventListener("pointerup", event => { if (drag?.pointerId === event.pointerId) finish(); });
    document.addEventListener("pointercancel", () => finish(true));
    document.addEventListener("keydown", event => { if (drag && event.key === "Escape") { event.preventDefault(); finish(true); } });
    window.addEventListener("blur", () => finish(true));
    return { restore() {
      finish(true);
      for (const definition of definitions) {
        let weights;
        try { weights = JSON.parse(localStorage.getItem(preferenceKey(definition.key))); } catch {}
        apply(definition, valid(weights, definition.cells.length) ? weights : null);
      }
    } };
  }
  root.MischwerkTableColumns = { createTableColumns };
})(window);
