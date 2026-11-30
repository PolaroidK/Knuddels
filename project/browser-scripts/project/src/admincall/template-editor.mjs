// Textvorlagen der Makros in den Einstellungen bearbeiten.
import { baseVariables } from './case-context.mjs';
import { DEFAULT_TEMPLATES } from './comment-templates.mjs';
import { escapeTemplateHtml, showModernToast } from './dialogs.mjs';

// baut die Template-Tabelle in den Einstellungen auf
export function bindCommentTemplates()
{
    var $table = $('#commentTemplateDiv');

    if(!$table.length)
        return;

    $table.find('tr:not(:first-child)').remove();

    Object.keys(DEFAULT_TEMPLATES).forEach(function(key) {
        var template = baseVariables.settings.textTemplates[key] ?? DEFAULT_TEMPLATES[key];
        var isDefault = JSON.stringify(template) === JSON.stringify(DEFAULT_TEMPLATES[key]);

        $table.append(
            '<tr id="tpl_' + key + '">'
          + '  <td style="width: 0px; display: none;"></td>'
          + '  <td>' + escapeTemplateHtml(template.title) + (isDefault ? '' : ' <span title="vom Standard abweichend">✱</span>') + '</td>'
          + '  <td style="padding-left: 5px; white-space: pre-wrap;">' + escapeTemplateHtml(template.text) + '</td>'
          + '  <td style="padding-left: 5px; white-space: pre-wrap;">' + (template.macroText !== undefined ? escapeTemplateHtml(template.macroText) : '–') + '</td>'
          + '  <td><center><a href="#" class="editTemplate" data-key="' + key + '" title="Bearbeiten">✏️</a></center></td>'
          + '  <td><center>' + (isDefault ? '' : '<a href="#" class="resetTemplate" data-key="' + key + '" title="Auf Standard zurücksetzen">↩️</a>') + '</center></td>'
          + '</tr>'
        );
    });
}

// schaltet eine Zeile in den Bearbeitungsmodus
function setTemplateEditable(key)
{
    var template = baseVariables.settings.textTemplates[key] ?? DEFAULT_TEMPLATES[key];
    var $cells = $('#tpl_' + key).children();

    $cells.eq(2).html('<textarea class="templateText" style="width: 100%; height: 100px;"></textarea>');
    $cells.eq(2).find('textarea').val(template.text);

    if(template.macroText !== undefined)
    {
        $cells.eq(3).html('<textarea class="templateMacroText" style="width: 100%; height: 100px;"></textarea>');
        $cells.eq(3).find('textarea').val(template.macroText);
    }

    $cells.eq(4).html('<center><a href="#" class="confirmTemplate" data-key="' + key + '" title="Übernehmen">✔️</a></center>');
    $cells.eq(5).html('<center><a href="#" class="cancelTemplate" title="Abbrechen">❌</a></center>');
}

// einmalig registrierte Handler der Template-Verwaltung
export function bindTemplateHandlers()
{
    $(document).on('click', '.editTemplate', function() {
        setTemplateEditable($(this).data('key'));
        return false;
    });

    $(document).on('click', '.cancelTemplate', function() {
        bindCommentTemplates();
        return false;
    });

    $(document).on('click', '.confirmTemplate', function() {
        var key = $(this).data('key');
        var $row = $('#tpl_' + key);
        var template = Object.assign({}, baseVariables.settings.textTemplates[key]);

        template.text = $row.find('.templateText').val();

        if($row.find('.templateMacroText').length)
            template.macroText = $row.find('.templateMacroText').val();

        baseVariables.settings.textTemplates[key] = template;
        baseVariables.settings.save();

        bindCommentTemplates();
        showModernToast('Template "' + escapeTemplateHtml(template.title) + '" wurde gespeichert.');

        return false;
    });

    $(document).on('click', '.resetTemplate', function() {
        var key = $(this).data('key');

        baseVariables.settings.textTemplates[key] = Object.assign({}, DEFAULT_TEMPLATES[key]);
        baseVariables.settings.save();

        bindCommentTemplates();

        return false;
    });

    $(document).on('click', '#templateLoadDefault', function() {
        baseVariables.settings.textTemplates = {};

        Object.keys(DEFAULT_TEMPLATES).forEach(function(key) {
            baseVariables.settings.textTemplates[key] = Object.assign({}, DEFAULT_TEMPLATES[key]);
        });

        baseVariables.settings.save();

        bindCommentTemplates();
        showModernToast('Standard-Kommentartexte wurden geladen.');
    });
}
