// Einstellungsseite aufbauen.
import { baseVariables, isSettingsPage } from './case-context.mjs';
import { askForConfirm, showModernToast } from './dialogs.mjs';
import { addReportNames } from './overview-details.mjs';
import { expandReportContents, filterGuilty } from './report-log.mjs';
import { showReportLink } from './report-request.mjs';
import { applySettings } from './settings-apply.mjs';
import { settingStorage } from './settings-storage.mjs';
import { importSettings, importWarns } from './settings-transfer.mjs';
import { bindCommentTemplates, bindTemplateHandlers } from './template-editor.mjs';
import { setCurrentStyle, setReportingColor } from './theme.mjs';
import { WarnText, WarnTextCollection, pendingWarnings } from './warning-collection.mjs';
import { bindAetWarns, bindCommonWarns, bindProfileContentWarns, bindProfilePictureWarns, bindVerifyWarns, bindWarns, setEditable } from './warning-editor.mjs';

// method to add settings overlay
export function addConfigshow()
{
   if(!isSettingsPage())
     return;

   $('#content').html(`
        <div class="settingsPage">
          <div class="configContent">
              <ul id="tabs" style="max-width: 800px;">
                <li>
                  <input type="radio" id="tab-2" name="tabControl" checked/>
                  <label for="tab-2">Allgemein</label>
                  <section>
                    <div class="memberWrapper" id="commonSettings" style="margin-top: 10px;">
                      <h3>⚙️ Allgemeine Einstellungen</h3>
                      <h4>Import / Export</h4>
                      <table style="width: 100%">
                        <tr></tr>
                        <tr title="Lädt nach Rückfrage die Standardeinstellungen, inklusive der Standardverwarntexte. Wiedervorlagen und DeepL-Schlüssel bleiben erhalten.">
                          <td style="width: 0px"></td>
                          <td style="width: 200px">🛠️ Standard wiederherstellen</td>
                          <td><input type="button" value="Standard laden" style="width: 114px;" id="settingsLoadDefault" /><br><br></td>
                        </tr>
                        <tr title="Importieren von Einstellungen aus einer lokal gespeicherten Einstellungsdatei.">
                          <td style="width: 0px"></td>
                          <td style="width: 200px">⬆️ Importieren</td>
                          <td><input type="File" id="settingImport"/><br><br></td>
                        </tr>
                        <tr title="Exportieren von Einstellungen in eine lokal gespeicherte Einstellungsdatei.">
                          <td style="width: 0px"></td>
                          <td>⬇️ Exportieren</td>
                          <td><input type="Button" value="Ausführen" style="width: 114px;" id="settingExport"><br><br></td>
                        </tr>
                      </table>
                      <h4>Einstellungen</h4>
                      <table style="width: 100%">
                        <tr></tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td>🕔 Aktualisierung Übersicht:</td>
                          <td><select id="enableAutoRefresh" name="autoRefresh" style="width: 100px"><option value="ja">Ja</option><option value="nein">Nein</option></select><br><br><span style="font-size: 12px; padding-top: 5px">Aktiviert die automatische Aktualisierung der Übersicht.</span></td>
                        </tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td>🕔 Aktualisierung Übersicht:</td>
                          <td><input type="number" step="1" id="refreshInterval" required style="width: 100px"><br><br><span style="font-size: 12px; padding-top: 5px">Legt das Aktualisierungsinterval (s) für die Übersicht fest (Min: 5 Sekunden, Max: 360 Sekunden).</span></td>
                        </tr>
                        <tr>
                          <td style="width: 0px;"></td>
                          <td>❓ Details in Übersicht:</td>
                          <td><select id="showDetailsInOverview" name="showDetailsInOverview" style="width: 100px"><option value="ja">Ja</option><option value="nein">Nein</option></select><br><br><span style="font-size: 12px; padding-top: 5px">Aktiviert die Anzeige von zusätzlichen Meldedetails (Melder, Gemeldeter, Channels).</span></td>
                        </tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td>🔗 Link "Meldung beantragen":</td>
                          <td><select id="reportLinkSelect" name="reportLink" style="width: 100px"><option value="an">An</option><option value="aus">Aus</option></select><br><br><span style="font-size: 12px; padding-top: 5px">Aktiviert den Link "Meldung beantragen" im Menü des Meldesystems.</span></td>
                        </tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td>↕ Meldeinhalte ausklappen:</td>
                          <td><select id="expandReportContent" name="reportContent" style="width: 100px"><option value="ja">Ja</option><option value="nein">Nein</option></select><br><br><span style="font-size: 12px; padding-top: 5px">Aktiviert die ausgeklappte Ansicht der Meldeinhalte (keine Scrollbar).</span></td>
                        </tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td>▼ Maßnahmen filtern:</td>
                          <td><select id="enableActionFilter" name="actionFilter" style="width: 100px"><option value="ja">Ja</option><option value="nein">Nein</option></select><br><br><span style="font-size: 12px; padding-top: 5px">Aktiviert die Filterung der Maßnahmen nach Meldetypen.</span></td>
                        </tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td>▼ Bisherige Meldungen filtern:</td>
                          <td><select id="enableGuiltyFilter" name="guiltyFilter" style="width: 100px"><option value="ja">Ja</option><option value="nein">Nein</option></select><br><br><span style="font-size: 12px; padding-top: 5px">Aktiviert die Filterung der angezeigten Meldungen des beschuldigten auf Meldungen in denen er schuldig war.</span></td>
                        </tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td>🔁 Deepl Übersetzer verwenden:</td>
                          <td><select id="enableDeeplTranslation" name="enableDeeplTranslation" style="width: 100px"><option value="ja">Ja</option><option value="nein">Nein</option></select><br><br><span style="font-size: 12px; padding-top: 5px">Aktiviert die Schaltflächen zur Übersetzung von Chatinhalten mit Hilfe der deepl.com API (Free).</span></td>
                       </tr>
                       <tr>
                          <td style="width: 0px"></td>
                          <td>🔁 Deepl API Key:</td>
                          <td><input type="text" id="deeplAPIKey" style="width: 100%" /><br><br><span style="font-size: 12px; padding-top: 5px">Persönlicher Key für die Verwendung der deepl.com API (Free)</span></td>
                       </tr>
                       <tr>
                          <td style="width: 0px"></td>
                          <td>🔁 Manuelle Übersetzung je Zeile:</td>
                           <td><select id="enableDeeplTranslationRow" name="enableDeeplTranslationRow" style="width: 100px"><option value="ja">Ja</option><option value="nein">Nein</option></select><br><br><span style="font-size: 12px; padding-top: 5px">Legt fest, ob die Buttons zum Zeilenweise übersetzen standardmäßig angezeigt werden.</span></td>
                        </tr>
                      </table>
                    </div>
                  </section>
                </li>
                 <li>
                  <input type="radio" id="tab-1" name="tabControl"/>
                  <label for="tab-1">Darstellung</label>
                  <section>
                     <div class="memberWrapper" id="layoutSettings" style="margin-top: 10px;">
                         <h3>🖼️ Darstellung</h3>
                         <table style="width: 100%">
                          <tr/>
                          <tr>
                            <td style="width: 0px"></td>
                            <td style="width: 200px">🔆 Darstellungsmodus:</td>
                            <td><select id="styleSelect" name="style" style="width: 100px"><option value="Light">Light</option><option value="Dark">Dark</option><!--<option value="Base">Base</option>--></select><br><br><span style="font-size: 12px; padding-top: 10px">Schaltet den Anzeigemodus zwischen Light und Dark um.</span><br><br></td>
                          </tr>
                          <tr>
                            <td style="width: 0px"></td>
                            <td>🖼️ Overlay Meldung anzeigen:</td>
                            <td><select id="overlaySelect" name="overlaySelect" style="width: 100px"><option value="ja">Ja</option><option value="nein">Nein</option></select><br><br><span style="font-size: 12px; padding-top: 5px">Aktiviert die Anzeige eines Overlays mit Inhalten der Meldung bei Klick auf eine Tabellenzeile.</span></td>
                          </tr>
                          <tr>
                            <td style="width: 0px"></td>
                            <td>🖌️ Farbe Meldende(r):</td>
                            <td><input type="color" id="colorSelectReporter" style="width: 100px"/>&nbsp;&nbsp;&nbsp;<span class="userReporting"><b>Vorschau</b></span><br><br><span style="font-size: 12px; padding-top: 5px">Farbe in der der Nick der meldenden Person angezeigt wird.</span></td>
                           </tr>
                           <tr>
                            <td style="width: 0px"></td>
                            <td>🖌️ Farbe Gemeldete(r):</td>
                            <td><input type="color" id="colorSelectReported" style="width: 100px"/>&nbsp;&nbsp;&nbsp;<span class="userReported"><b>Vorschau</b></span><br><br><span style="font-size: 12px; padding-top: 5px">Farbe in der der Nick der gemeldeten Person angezeigt wird.</td>
                           </tr>
                         </table>
                     </div>
                  </section>
                </li>
                <li>
                  <input type="radio" id="tab-3" name="tabControl" />
                  <label for="tab-3">Verwarntexte</label>
                  <section>
                    <div class="memberWrapper" id="warningSettings" style="margin-top: 10px;">
                       <h3>⚠️ Verwarntexte</h3>
                      <p>Nachrichten und Meldekommentare / Sanktionen sind getrennt bearbeitbar. Änderungen bleiben lokal in der Scriptverwaltung.</p>
                      <details><summary>Gemeinsame AE-Kommentarvorlage</summary>
                        <label for="aeCaseTemplate">KCode und Platzhalter erhalten: {number}, {ems}, {historyGap}, {history}, {quote}, {summary}, {sanction}.</label>
                        <textarea id="aeCaseTemplate" rows="16"></textarea>
                        <button type="button" id="saveAeCaseTemplate">Kommentarvorlage speichern</button>
                      </details>

                      <table style="width: 100%">
                        <tr></tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td style="width: 200px">🛠️ Standard laden</td>
                          <td><input type="button" value="Standard laden" style="width: 114px;" id="warnImportDefault" /><br><br></td>
                        </tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td style="width: 200px">⬆️ Importieren</td>
                          <td><input type="File" id="warnImport"/><br><br></td>
                        </tr>
                        <tr>
                          <td style="width: 0px"></td>
                          <td>⬇️ Exportieren</td>
                          <td><input type="Button" value="Ausführen" style="width: 114px;" id="warnExport"><br><br></td>
                        </tr>
                        <tr>
                      </table>

                      <center><b>Verwarntexte - Allgemein</b></center><br>
                      <table id="commonWarnDiv" style="width: 100%">
                        <tr><th>Vorlage</th><th></th><th><a href="#" id="addCommonWarn" title="Neues Thema anlegen">➕</a></th></tr>
                      </table><br>

                      <center><b>AE-Themen</b></center><br>
                      <table id="aetWarnDiv" style="width: 100%">
                        <tr><th>Vorlage</th><th></th><th><a href="#" id="addAetWarn" title="Neues Thema anlegen">➕</a></th></tr>
                      </table><br>

                      <center><b>Verwarntexte - Profilinhalt</b></center><br>
                      <table id="profileContentWarnDiv" style="width: 100%">
                        <tr><th>Vorlage</th><th></th><th><a href="#" id="addProfileContentWarn" title="Neues Thema anlegen">➕</a></th></tr>
                      </table><br>

                      <center><b>Verwarntexte - Profilbilder</b></center><br>
                      <table id="profilePictureWarnDiv" style="width: 100%">
                        <tr><th>Vorlage</th><th></th><th><a href="#" id="addProfilePictureWarn" title="Neues Thema anlegen">➕</a></th></tr>
                      </table><br>

                      <center><b>Verwarntexte - Verify</b></center><br>
                      <table id="verifyWarnDiv" style="width: 100%">
                        <tr><th>Vorlage</th><th></th><th><a href="#" id="addVerifyWarn" title="Neues Thema anlegen">➕</a></th></tr>
                      </table><br>
                    </div>
                  </section>
                 <li>
                  <input type="radio" id="tab-4" name="tabControl" />
                  <label for="tab-4">Kommentar Templates</label>
                  <section>
                    <div class="memberWrapper" id="templateSettings" style="margin-top: 10px;">
                      <h3>📄 Kommentar Templates</h3>

                      <table style="width: 100%">
                        <tr></tr>
                        <tr title="Setzt alle Kommentartexte auf die Standardtexte des Scripts zurück.">
                          <td style="width: 0px"></td>
                          <td style="width: 200px">🛠️ Standard wiederherstellen</td>
                          <td><input type="button" value="Standard laden" style="width: 114px;" id="templateLoadDefault" /><br><br></td>
                        </tr>
                      </table>

                      <center><b>Kommentare der Makro-Schaltflächen</b></center><br>
                      <table id="commentTemplateDiv" style="width: 100%">
                        <tr>
                          <th style="width: 0px; display: none;"></th>
                          <th title="Zugehörige Makro-Schaltfläche">Makro</th>
                          <th title="Text, der beim Klick in das Kommentarfeld der Meldung geschrieben wird">Meldekommentar</th>
                          <th title="Text, der im /macro-Kommando übergeben wird (nur bei FAKE)">Makrotext</th>
                          <th></th>
                          <th></th>
                        </tr>
                      </table><br>

                      <span style="font-size: 12px">
                        Platzhalter: <b>{user}</b> / <b>{reported}</b> (Nick der/des Gemeldeten),
                        <b>{report}</b> (Meldenummer), <b>{date}</b> (heutiges Datum),
                        <b>{reason}</b> (NAGB), <b>{provouser}</b> (Provo),
                        <b>{count}</b> und <b>{uls}</b> (Fotoverstöße).
                      </span><br><br>
                    </div>
                  </section>
                </li>
              </ul>
            </ul>
            </div>
          </div>`);

    $('#addCommonWarn').on("click", function() {
       var warning = new WarnText("Neuer Verwarntext", "", "");
       pendingWarnings.add(warning);
       baseVariables.settings.warnTextCollection.commonWarns.splice(0, 0, warning);
       // need a way to bind editable
       bindCommonWarns();
       setEditable(warning);
    });

    $('#addProfileContentWarn').on("click", function() {
       var warning = new WarnText("Neuer Verwarntext", "", "");
       pendingWarnings.add(warning);
       baseVariables.settings.warnTextCollection.profileContentWarns.splice(0, 0, warning);
       // need a way to bind editable
       bindProfileContentWarns();
       setEditable(warning);
    });

    $('#addProfilePictureWarn').on("click", function() {
       var warning = new WarnText("Neuer Verwarntext", "", "");
       pendingWarnings.add(warning);
       baseVariables.settings.warnTextCollection.profilePictureWarns.splice(0, 0, warning);
       // need a way to bind editable
       bindProfilePictureWarns();
       setEditable(warning);
    });

    $('#addVerifyWarn').on("click", function() {
       var warning = new WarnText("Neuer Verwarntext", "", "");
       pendingWarnings.add(warning);
       baseVariables.settings.warnTextCollection.verifyWarns.splice(0, 0, warning);

       // need a way to bind editable
       bindVerifyWarns();
       setEditable(warning);
    });

    $('#addAetWarn').on("click", function() {
       var warning = new WarnText("Neues AE-Thema", "", "", "ae");
       baseVariables.settings.warnTextCollection.aetWarns.splice(0, 0, warning);
       bindAetWarns();
       setEditable(warning);
    });


    $('#styleSelect').change(function() {
        baseVariables.settings.currentStyle = $(this).val();
        setCurrentStyle();
    });

    $('#reportLinkSelect').change(function() {
       baseVariables.settings.enableReportRequestlink = $(this).val();
       baseVariables.settings.save();

       showReportLink();
    });

    $('#enableDeeplTranslation').change(function() {
      baseVariables.settings.enableDeeplTranslation = $(this).val();
      baseVariables.settings.save();
    });

    $('#enableDeeplTranslationRow').change(function() {
      baseVariables.settings.enableDeeplTranslationRow = $(this).val();
      baseVariables.settings.save();
    });

    $('#showDetailsInOverview').change(function() {
      baseVariables.settings.showDetailsInOverview = $(this).val();
      baseVariables.settings.save();

      addReportNames();
    });

    $('#overlaySelect').change(function() {
      baseVariables.settings.enableReportOverlay = $(this).val();

      baseVariables.settings.save();
    });

    $('#enableAutoRefresh').change(function() {
      baseVariables.settings.enableAutoRefresh = $(this).val();
      baseVariables.settings.save();
    })

    $('#enableActionFilter').change(function() {
      baseVariables.settings.enableActionFilter = $(this).val();
      baseVariables.settings.save();
    });

    $('#expandReportContent').change(function() {
      baseVariables.settings.expandReportContents = $(this).val();
      baseVariables.settings.save();

      expandReportContents();
    });

    $('#colorSelectReporter').change(function() {
      baseVariables.settings.colorSelectReporter = $(this).val();
      baseVariables.settings.save();

      setReportingColor();
    });

    $('#colorSelectReported').change(function() {
      baseVariables.settings.colorSelectReported = $(this).val();
      baseVariables.settings.save();

      setReportingColor();
    });

    $('#enableGuiltyFilter').change(function() {
      baseVariables.settings.enableGuiltyFilter = $(this).val();
      baseVariables.settings.save();

      filterGuilty();
    });

    $('#deeplAPIKey').change(function() {
      baseVariables.settings.deeplAPIKey = $(this).val();
      baseVariables.settings.save();
    });

    $('#refreshInterval').change(function() {
      var value = $(this).val();

      if(value < 5)
      {
        value = 5;
        $('#refreshInterval').val(value);
      }
      else if(value > 360)
      {
        value = 360;
        $('#refreshInterval').val(value);
      }

      baseVariables.settings.overViewRefreshInterval = value * 1000;
      baseVariables.settings.save();
    });

   // export of warning texts
   $('#warnExport').on("click", function() {
      const link = document.createElement("a");
      const content = JSON.stringify(baseVariables.settings.warnTextCollection, null, 4);
      const file = new Blob([content], { type: 'text/plain' });
      link.href = URL.createObjectURL(file);
      link.download = "warnTexts_" + new Date().toISOString().replaceAll('-', '').replace('T', '_').replace('Z', '') + ".json";
      //link.download = link.download.replaceAll()
      link.click();
      URL.revokeObjectURL(link.href);
   });

   $('#settingExport').on("click", function() {
      const link = document.createElement("a");
      const content = JSON.stringify(baseVariables.settings, null, 4);
      const file = new Blob([content], { type: 'text/plain' });
      link.href = URL.createObjectURL(file);
      link.download = "ac_settings_" + new Date().toISOString().replaceAll('-', '').replace('T', '_').replace('Z', '') + ".json";
      //link.download = link.download.replaceAll()
      link.click();
      URL.revokeObjectURL(link.href);
   });

   $('#settingImport').on("change", function() {
     var imp = document.getElementById("settingImport");
     if (imp.files.length == 1)
     {
        var uri = URL.createObjectURL(imp.files[0]);
        importSettings(uri);
     }
   });

   // Import of warning texts
   $('#warnImport').on("change", function() {
      var imp = document.getElementById("warnImport");

      if (imp.files.length == 1)
      {
        var uri = URL.createObjectURL(imp.files[0]);
        importWarns(uri);
      }
   });

   $('#warnImportDefault').on("click", function() {
      baseVariables.settings.warnTextCollection = new WarnTextCollection();
      baseVariables.settings.warnTextCollection.save();
      bindWarns();
      showModernToast('Eingebetteter Textstandard wurde geladen.');
   });

   $('#settingsLoadDefault').on("click", function() {
     askForConfirm({
      title: 'Standardeinstellungen laden?',
      items: ['Einstellungen, Makrovorlagen und Verwarntexte werden zurückgesetzt. Eigene Texte gehen verloren.',
              'Wiedervorlagen und der DeepL-Schlüssel bleiben erhalten.'],
      confirmLabel: 'Standard laden',
      onConfirm: function() {
      ['newReportLink', 'reportStyle', 'refreshInterval', 'expandReportContents', 'enableReportOverlay',
       'enableAutoRefresh', 'enableActionFilter', 'enableGuiltyFilter', 'colorSelectReporter', 'colorSelectReported',
       'enableDeeplTranslation', 'enableDeeplTranslationRow', 'showDetailsInOverview',
       'commentTemplates', 'warnTexts'].forEach(key => settingStorage.removeItem(key));
      baseVariables.settings.load();
      applySettings();
      bindWarns();
      bindCommentTemplates();
      showModernToast("Standardeinstellungen wurden erfolgreich geladen.");
      }
     });
   });

   bindWarns();
   bindCommentTemplates();
   bindTemplateHandlers();
   $('#saveAeCaseTemplate').on('click', function() {
      try {
        var collection = new WarnTextCollection(Object.assign({}, baseVariables.settings.warnTextCollection,
          { caseTemplate: $('#aeCaseTemplate').val() }));
        collection.save();
        baseVariables.settings.warnTextCollection = collection;
        showModernToast('AE-Kommentarvorlage gespeichert.');
      } catch(error) { showModernToast(error.message); }
   });

}
