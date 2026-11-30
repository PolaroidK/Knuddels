// Hinweise, Rückfragen und Eingabedialoge.

// function to show a toast message
export function showModernToast(message, duration) {
      duration = duration || 5000; // Standard: 5 Sekunden

      // Container erstellen, falls nicht vorhanden
      if ($("#toast-container").length === 0) {
        $("<div>").attr("id", "toast-container").appendTo("body");
      }

      // Toast-Element erstellen
      var toastId = "toast-" + Date.now();
      var $toast = $("<div>")
        .addClass("modern-toast")
        .attr("id", toastId)
        .html(message) // .html() statt .text() um HTML-Inhalte zu unterstützen
        .appendTo("#toast-container");

      // Animation starten
      setTimeout(function() {
        $toast.addClass("visible");
      }, 100);

      // Nach definierter Zeit ausblenden
      setTimeout(function() {
        $toast.addClass("hiding");

        // Nach Ende der Animation entfernen
        setTimeout(function() {
          $toast.remove();
        }, 400);
      }, duration);

      return $toast;
}

export function askForConfirm(options)
{
    // Ein ersetzter Dialog gilt als abgebrochen.
    $('#acPrompt').triggerHandler('acReplace');
    $('#acPrompt').remove();

    var $dialog = $(
        '<div id="acPrompt" class="acPromptBackdrop">'
      + '  <div class="acPromptBox">'
      + '    <div class="acPromptTitle"></div>'
      + '    <div class="acPromptMessage"></div>'
      + '    <div class="acPromptButtons">'
      + '      <input type="button" class="modern-button acPromptCancel" value="Abbrechen" />'
      + '      <input type="button" class="modern-button acPromptConfirm" />'
      + '    </div>'
      + '  </div>'
      + '</div>');

    $dialog.find('.acPromptTitle').text(options.title ?? '');
    $dialog.find('.acPromptConfirm').val(options.confirmLabel ?? 'Übernehmen');

    // Liste statt Fließtext, damit die Punkte einzeln lesbar bleiben
    var $message = $dialog.find('.acPromptMessage');

    if(options.items?.length)
    {
        var $list = $('<ul class="acPromptList"></ul>');

        options.items.forEach(function(item) {
            $('<li>').text(item).appendTo($list);
        });

        $message.append($list);
    }

    if(options.message)
        $message.append($('<div>').text(options.message));

    var close = function(confirmed) {
        $dialog.remove();

        if(confirmed)
            options.onConfirm?.();
        else
            options.onCancel?.();
    };

    $dialog.on('click', function(event) {
        if(event.target === $dialog[0])
            close(false);
    });

    $dialog.on('acReplace', function() { close(false); });
    $dialog.find('.acPromptConfirm').on('click', function() { close(true); });
    $dialog.find('.acPromptCancel').on('click', function() { close(false); });

    $dialog.on('keydown', function(event) {
        if(event.key === 'Escape')
            close(false);
    });

    $('body').append($dialog);

    $dialog.find('.acPromptCancel').focus();
}

export function askForInput(options)
{
    // Ein ersetzter Dialog gilt als abgebrochen.
    $('#acPrompt').triggerHandler('acReplace');
    $('#acPrompt').remove();

    var $dialog = $(
        '<div id="acPrompt" class="acPromptBackdrop">'
      + '  <div class="acPromptBox">'
      + '    <div class="acPromptTitle"></div>'
      + '    <input type="text" class="acPromptInput" autocomplete="off" />'
      + '    <div class="acPromptButtons">'
      + '      <input type="button" class="modern-button acPromptCancel" value="Abbrechen" />'
      + '      <input type="button" class="modern-button acPromptConfirm" value="Übernehmen" />'
      + '    </div>'
      + '  </div>'
      + '</div>');

    $dialog.find('.acPromptTitle').text(options.title ?? '');

    var $input = $dialog.find('.acPromptInput')
        .val(options.value ?? '')
        .attr('placeholder', options.placeholder ?? '');

    var close = function(confirmed) {
        var value = $input.val();

        $dialog.remove();

        if(confirmed)
            options.onConfirm?.(value.trim());
        else
            options.onCancel?.();
    };

    $dialog.on('click', function(event) {
        if(event.target === $dialog[0])
            close(false);
    });

    $dialog.on('acReplace', function() { close(false); });
    $dialog.find('.acPromptConfirm').on('click', function() { close(true); });
    $dialog.find('.acPromptCancel').on('click', function() { close(false); });

    $input.on('keydown', function(event) {
        if(event.key === 'Enter')
            close(true);
        else if(event.key === 'Escape')
            close(false);

        event.stopPropagation();
    });

    $('body').append($dialog);

    $input.focus().select();
}

// maskiert Text für die Ausgabe in der Tabelle
export function escapeTemplateHtml(text)
{
    return $('<div>').text(text ?? '').html();
}

// function to close a modal dialog
export function closeModal()
{
    $('.modal').hide();
    $('.config').hide();
}
