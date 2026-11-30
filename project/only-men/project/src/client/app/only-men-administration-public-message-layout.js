// Rendert die beiden fachlichen Redaktionsbereiche für öffentliche Nachrichten.
(function(document) {
  document.getElementById('panel-partners').innerHTML = [
    "<div class=\"section-heading\"><div><h2>Channelwerbung</h2><p>Drei Partnerchannel. Je vier Textvarianten. Zufällige Auswahl.</p></div></div>",
    "<form id=\"partnerSettingsForm\" class=\"admin-card schedule-settings\"><h3>Versandeinstellungen</h3><label class=\"check-label\"><input id=\"partnerEnabled\" type=\"checkbox\">Partnerwerbung automatisch öffentlich senden</label><label for=\"partnerInterval\">Fester Abstand in Minuten<input id=\"partnerInterval\" type=\"number\" min=\"15\" max=\"180\" step=\"1\" value=\"60\" required></label><p class=\"hint\">Fester Abstand: 15 bis 180 Minuten. Automatisch nur bei belegtem Channel.</p><p id=\"partnerSchedule\" class=\"hint\"></p><button class=\"primary\" type=\"submit\">Versandeinstellungen speichern</button><button id=\"sendPartnerNow\" type=\"button\">Jetzt zufällige Partnerwerbung senden</button></form>",
    "<div id=\"partnerEditors\"></div>"
  ].join('\n');
  document.getElementById('panel-announcements').innerHTML = [
    "<div class=\"section-heading\"><div><h2>Öffentliche Botnachrichten</h2><p>Erkläre OnlyMen oder sende einen Hinweis direkt in den Channel.</p></div></div>",
    "<form id=\"manualAnnouncementForm\" class=\"admin-card\"><h3>Nachricht jetzt senden</h3><label for=\"manualAnnouncement\">Öffentlicher Nachrichtentext<textarea id=\"manualAnnouncement\" maxlength=\"300\" rows=\"3\" placeholder=\"Was möchtest du im Channel mitteilen?\" required></textarea></label><p class=\"hint\">Diese Nachricht ist für alle im Channel sichtbar.</p><button id=\"sendAnnouncementNow\" class=\"primary\" type=\"submit\">Jetzt öffentlich senden</button></form>",
    "<form id=\"announcementSettingsForm\" class=\"admin-card schedule-settings\"><h3>Automatische Erklärungen</h3><label class=\"check-label\"><input id=\"announcementEnabled\" type=\"checkbox\">Erklärungstexte automatisch öffentlich senden</label><label for=\"announcementInterval\">Fester Abstand in Minuten<input id=\"announcementInterval\" type=\"number\" min=\"15\" max=\"180\" step=\"1\" value=\"60\" required></label><p class=\"hint\">Automatisch nur bei mindestens zwei Personen im Channel.</p><p id=\"announcementSchedule\" class=\"hint\"></p><button class=\"primary\" type=\"submit\">Versandeinstellungen speichern</button></form>",
    "<div class=\"section-heading\"><div><h3>Erklärungstexte</h3><p>Bis zu acht Vorlagen. Leere Vorlagen werden nicht gesendet.</p></div></div><div id=\"announcementEditors\"></div>"
  ].join('\n');
})(document);
