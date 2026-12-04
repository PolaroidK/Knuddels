/* Chat-Einstieg in die bestehende Verwaltung, ohne eigene Fenster- oder Entwurfslogik. */
MischWerkModules.attachAdministration = function (runtime) {
    'use strict';
    runtime.administrationCommand = function (user, params) {
        try {
            if (!runtime.online(user)) { throw runtime.failure('Bitte verwende /mw admin im MischWerk-Channel.'); }
            if (!runtime.canUseAdministration(user)) {
                throw runtime.failure('Die Verwaltung ist nur für Otterchen als Channelinhaber und Polaroid verfügbar.');
            }
            var command = String(params || '').replace(/^\s+|\s+$/g, '').toLowerCase();
            if (command !== 'admin') {
                throw runtime.failure('Bitte verwende /mw admin.');
            }
            if (runtime.shuttingDown) { var notice = runtime.renderBotTemplate('restart', 'MischWerk wird gerade neu gestartet. Bitte versuche es gleich erneut.'); if (notice !== null) { user.sendPrivateMessage(notice); } return; }
            var radio = runtime.getViews().filter(function (view) {
                return view.kind === 'radio' && view.userId === runtime.userId(user) && runtime.activeSession(user, view.session);
            })[0];
            if (!radio) {
                runtime.openView(user, 'radio', false);
                radio = runtime.getViews().filter(function (view) {
                    return view.kind === 'radio' && view.userId === runtime.userId(user) && runtime.activeSession(user, view.session);
                })[0];
            }
            runtime.openOverlay(user, radio.session, 'mw:openRadioTeam');
        } catch (error) {
            if (!error.publicMessage) { runtime.warn('ADMINISTRATION_COMMAND'); }
            user.sendPrivateMessage(error.publicMessage || 'Die Verwaltung konnte gerade nicht geöffnet werden. Bitte versuche es erneut.');
        }
    };
};
