/* Bot-Texte einzeln bearbeiten; Versand und gespeicherte Reihenfolge bleiben erhalten. */
MischWerkUI.define('channelTextsMarkup', function (dependencies) {
  dependencies.dom.mount('channel-texts-slot', `
<section id="channel-texts-panel" role="tabpanel" aria-labelledby="team-texts-tab" hidden>
  <div class="bot-message-tabs" role="tablist" aria-label="Bot-Nachrichten">
    <button id="bot-public-tab" type="button" role="tab" aria-selected="true" aria-controls="channel-texts-form">Bot-Öffentlich</button>
    <button id="bot-private-tab" type="button" role="tab" aria-selected="false" aria-controls="private-bot-form" tabindex="-1">Bot Privat</button>
  </div>
  <form id="channel-texts-form" role="tabpanel" aria-labelledby="bot-public-tab" class="channel-texts-form">
    <div id="channel-texts-scroll" class="channel-texts-scroll" role="region" aria-label="Bot-Texte bearbeiten" tabindex="0">
      <div id="bot-public-templates"></div>
      <p class="form-hint channel-texts-intro">Bis zu sechs Texte werden nacheinander im Channel gesendet.</p>
      <div class="channel-texts-options">
        <label class="channel-texts-toggle" for="channel-texts-enabled"><input id="channel-texts-enabled" type="checkbox">Automatisch senden</label>
        <label for="channel-texts-interval">Sendeabstand<select id="channel-texts-interval"><option value="20">20 Minuten</option><option value="30">30 Minuten</option><option value="40">40 Minuten</option><option value="50">50 Minuten</option></select></label>
      </div>
      <p id="channel-texts-status" class="channel-texts-status" role="status" aria-live="polite">Texte werden geladen …</p>
      <div class="channel-texts-picker">
        <label class="sr-only" for="channel-texts-current">Text auswählen</label>
        <select id="channel-texts-current" aria-controls="channel-texts-fields"></select>
        <button id="channel-texts-add" type="button" class="secondary-button" aria-label="Text hinzufügen" title="Text hinzufügen">+</button>
      </div>
      <div id="channel-texts-fields" class="channel-texts-fields"></div>
      <details class="channel-texts-help"><summary>Smileys verwenden</summary><p>Schicke dem Bot einmal privat: <code>smiley DEIN-CODE</code>. Danach kannst du das Smiley-Kürzel im Text verwenden. Leere Texte werden ausgelassen.</p></details>
    </div>
    <div id="channel-texts-actions" class="channel-texts-actions">
      <button id="channel-texts-save" type="submit" class="primary-button">Speichern</button>
      <button id="channel-texts-refresh" type="button" class="icon-button" aria-label="Texte aktualisieren" title="Texte aktualisieren"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6v5h-5M4 18v-5h5"/><path d="M18 9a7 7 0 0 0-12-2L4 11m2 4a7 7 0 0 0 12 2l2-4"/></svg></button>
      <button id="channel-texts-reload" type="button" class="secondary-button" hidden>Neu laden</button>
      <p id="channel-texts-feedback" class="form-hint" role="status" aria-live="polite"></p>
    </div>
  </form>
  <form id="private-bot-form" role="tabpanel" aria-labelledby="bot-private-tab" class="channel-texts-form" hidden>
    <div class="channel-texts-scroll" id="private-bot-scroll" role="region" aria-label="Private Bot-Texte bearbeiten" tabindex="0">
      <div id="bot-private-templates"></div>
      <p class="form-hint">Jede Nachricht hat einen Namen und einen eigenen Auslöser. Mit {nick} wird der Empfänger eingesetzt.</p>
      <p id="private-bot-status" class="channel-texts-status" role="status">Texte werden geladen …</p>
      <div class="channel-texts-picker"><label class="sr-only" for="private-bot-current">Nachricht auswählen</label><select id="private-bot-current"></select><button id="private-bot-add" type="button" class="secondary-button" aria-label="Nachricht hinzufügen">+</button></div>
      <div id="private-bot-fields"></div>
    </div>
    <div class="channel-texts-actions"><button id="private-bot-save" type="submit" class="primary-button">Speichern</button><button id="private-bot-reload" type="button" class="secondary-button" hidden>Neu laden</button><p id="private-bot-feedback" class="form-hint" role="status"></p></div>
  </form>
</section>`);
});
