(function(root) {
  "use strict";
  function createTopicEditor({ document, getContext, save, onEditing }) {
    const form = document.querySelector("#topic-editor");
    const text = document.querySelector("#public-broadcast-topic");
    const button = document.querySelector("#topic-edit");
    const input = document.querySelector("#show-topic");
    const status = document.querySelector("#topic-editor-status");
    const submit = form.querySelector('[value="save"]');
    const cancel = form.querySelector('[value="cancel"]');
    let generation = 0, openedContext, busy = false;
    function refresh() { button.disabled = busy || !form.hidden || !getContext().canEdit; }
    function close() {
      form.hidden = true; text.hidden = false; button.setAttribute("aria-expanded", "false");
      onEditing(false); refresh();
    }
    function reset() { generation++; busy = false; input.disabled = false; submit.disabled = false; cancel.disabled = false; close(); }
    button.addEventListener("click", () => {
      const context = getContext();
      if (!context.canEdit || busy || !form.hidden) return;
      openedContext = context;
      input.value = context.topic;
      status.textContent = "";
      form.hidden = false; text.hidden = true; button.setAttribute("aria-expanded", "true");
      onEditing(true);
      input.focus();
      refresh();
    });
    cancel.addEventListener("click", () => { if (!busy) close(); });
    form.addEventListener("keydown", event => { if (event.key === "Escape" && !busy) { event.preventDefault(); close(); button.focus(); } });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (busy) return;
      if (input.value.length > 80) { status.textContent = "Das Sendethema darf höchstens 80 Zeichen enthalten."; return; }
      const current = ++generation;
      busy = true; input.disabled = true; cancel.disabled = true; submit.disabled = true; status.textContent = ""; refresh();
      try {
        await save(input.value, openedContext);
        if (current !== generation) return;
        close();
      } catch (error) {
        if (current === generation) status.textContent = error.message || "Das Sendethema konnte nicht gespeichert werden.";
      } finally {
        if (current === generation) { busy = false; input.disabled = false; cancel.disabled = false; submit.disabled = false; refresh(); }
      }
    });
    return { refresh, reset };
  }
  root.MischwerkTopicEditor = { createTopicEditor };
})(window);
