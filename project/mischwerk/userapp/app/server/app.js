if (typeof MischWerkUpdateProbe === 'function') {
    MischWerkUpdateProbe(/* update-files:start */ {
 "schema": 1,
 "version": "0.1.473",
 "buildNumber": 473,
 "directories": {
  "": [
   "main.js",
   "app.config"
  ],
  "server": [
   "config.js",
   "maintenance.js",
   "lifecycle.js",
   "app.js"
  ],
  "server/core": [
   "runtime.js",
   "http-budget.js",
   "diagnostics.js",
   "changes.js",
   "validation.js",
   "composition.js"
  ],
  "server/users": [
   "identity.js",
   "greetings.js",
   "nicklist-storage.js",
   "nicklist.js"
  ],
  "server/state": [
   "persistence.js",
   "initialization.js"
  ],
  "server/radio": [
   "station.js",
   "team.js",
   "moderation.js",
   "announcements.js",
   "ticker.js",
   "display-settings.js"
  ],
  "server/channel-texts": [
   "format.js",
   "storage.js",
   "templates.js",
   "private.js",
   "smileys.js",
   "scheduler.js",
   "transport.js",
   "settings.js"
  ],
  "server/wishes": [
   "export-state.js",
   "control-state.js",
   "storage.js",
   "queue.js",
   "transport.js"
  ],
  "server/schedule": [
   "calendar.js",
   "storage.js",
   "public-data.js",
   "public.js",
   "day.js",
   "transport.js"
  ],
  "server/ui": [
   "snapshot.js",
   "session-state.js",
   "loading.js",
   "content.js",
   "sessions.js",
   "wish-surface.js",
   "overlays.js",
   "administration.js",
   "commands.js"
  ],
  "server/transport": [
   "views.js",
   "events.js"
  ],
  "server/android": [
   "signing.js",
   "broadcast.js",
   "native-state.js",
   "native-positions.js",
   "native-transport.js",
   "failures.js",
   "connection.js",
   "settings-access.js",
   "settings.js",
   "incoming.js",
   "publisher.js",
   "relay.js",
   "operation.js"
  ],
  "www": [
   "index.html"
  ],
  "www/js": [
   "start.js"
  ],
  "www/js/ui": [
   "composition.js",
   "layout.js",
   "overlays.js",
   "updates.js"
  ],
  "www/js/core": [
   "dom.js",
   "signals.js",
   "model.js"
  ],
  "www/js/radio": [
   "markup.js",
   "workshop.js",
   "xmas-lights.js",
   "xmas-snow.js",
   "xmas-frame.js",
   "viewport.js",
   "metadata.js",
   "requests.js",
   "api.js",
   "presentation.js",
   "provider.js",
   "volume.js",
   "realm.js",
   "connection.js",
   "player.js",
   "listener.js",
   "ticker.js"
  ],
  "www/js/wishes": [
   "markup.js",
   "wishbox.js",
   "feedback.js",
   "relay.js",
   "drawer.js",
   "window.js"
  ],
  "www/js/team": [
   "markup.js",
   "channel-texts-markup.js",
   "layout.js",
   "management.js",
   "public-bot-variants.js",
   "channel-texts.js",
   "bot-templates.js",
   "private-bot-texts.js",
   "connection-diagnosis.js",
   "navigation.js"
  ],
  "www/js/transport": [
   "commands.js",
   "lifecycle.js"
  ],
  "www/js/operator": [
   "relay-settings.js"
  ],
  "www/js/schedule": [
   "markup.js",
   "view.js",
   "cache.js",
   "controller.js"
  ],
  "www/css/radio": [
   "ticker.css",
   "radio.css",
   "radio-actions.css",
   "radio-surface.css",
   "halo.css",
   "workshop.css",
   "metadata-layout.css",
   "radio-responsive.css",
   "center-layout.css",
   "xmas-frame.css",
   "xmas.css",
   "xmas-layout.css"
  ],
  "www/css/shared": [
   "foundation.css",
   "dialogs.css",
   "feedback.css",
   "dialogs-responsive.css",
   "workshop-menus.css",
   "xmas-overlays.css"
  ],
  "www/css/team": [
   "team.css",
   "connection.css"
  ],
  "www/css/wishes": [
   "wishbox.css"
  ],
  "www/css/schedule": [
   "day.css"
  ],
  "www/img": [
   "mischwerk-logo.png",
   "mischwerk-radio.png",
   "xmas-tafel.png",
   "xmas-tafel-kompakt.png",
   "xmas-eckgirlande.png",
   "xmas-schleife.png",
   "xmas-zweig-unten-links.png",
   "xmas-zweig-unten-rechts.png",
   "xmas-kabel.png",
   "xmas-birne-warmweiss-aus.png",
   "xmas-birne-warmweiss-an.png",
   "xmas-birne-rot-aus.png",
   "xmas-birne-rot-an.png",
   "xmas-birne-gruen-aus.png",
   "xmas-birne-gruen-an.png",
   "xmas-birne-bernstein-aus.png",
   "xmas-birne-bernstein-an.png",
   "xmas-birne-eisblau-aus.png",
   "xmas-birne-eisblau-an.png",
   "xmas-kranz-schmal.png",
   "xmas-snow.png",
   "xmas-geschenk-schneeflocken.png",
   "xmas-geschenk-sterne.png",
   "xmas-geschenk-tannen.png",
   "xmas-geschenk-goldstreifen.png",
   "xmas-geschenk-creme.png",
   "xmas-reglergriff.png",
   "mischwerk-logo-freigestellt.png",
   "xmas-surface.png",
   "xmas-corner-bow.png",
   "xmas-corner-fir.png"
  ],
  "www/img/nicklist": [
   "team.png",
   "listener.png",
   "moderator.png"
  ],
  "www/img/welcome": [
   "lieblingschannel.png",
   "mitmachen.png",
   "channelinfo.png"
  ],
  "www/fonts": [
   "outfit-latin.woff2",
   "fraunces-latin.woff2",
   "outfit-OFL.txt",
   "fraunces-OFL.txt",
   "rajdhani-medium-latin.woff2",
   "rajdhani-OFL.txt",
   "petit-formal-script-latin.woff2",
   "petit-formal-script-OFL.txt",
   "josefin-sans-semibold-latin.woff2",
   "josefin-sans-OFL.txt"
  ]
 }
} /* update-files:end */);
} else {
var MischWerkModules = {};
KnuddelsServer.execute('server/config.js');
KnuddelsServer.execute('server/core/runtime.js');
KnuddelsServer.execute('server/core/http-budget.js');
KnuddelsServer.execute('server/core/diagnostics.js');
KnuddelsServer.execute('server/core/changes.js');
KnuddelsServer.execute('server/users/identity.js');
KnuddelsServer.execute('server/core/validation.js');
KnuddelsServer.execute('server/state/persistence.js');
KnuddelsServer.execute('server/radio/station.js');
KnuddelsServer.execute('server/radio/team.js');
KnuddelsServer.execute('server/radio/moderation.js');
KnuddelsServer.execute('server/radio/announcements.js');
KnuddelsServer.execute('server/radio/ticker.js');
KnuddelsServer.execute('server/radio/display-settings.js');
KnuddelsServer.execute('server/users/greetings.js');
KnuddelsServer.execute('server/channel-texts/format.js');
KnuddelsServer.execute('server/channel-texts/storage.js');
KnuddelsServer.execute('server/channel-texts/templates.js');
KnuddelsServer.execute('server/channel-texts/private.js');
KnuddelsServer.execute('server/channel-texts/smileys.js');
KnuddelsServer.execute('server/channel-texts/scheduler.js');
KnuddelsServer.execute('server/channel-texts/transport.js');
KnuddelsServer.execute('server/state/initialization.js');
KnuddelsServer.execute('server/wishes/export-state.js');
KnuddelsServer.execute('server/wishes/control-state.js');
KnuddelsServer.execute('server/wishes/storage.js');
KnuddelsServer.execute('server/wishes/queue.js');
KnuddelsServer.execute('server/wishes/transport.js');
KnuddelsServer.execute('server/schedule/calendar.js');
KnuddelsServer.execute('server/schedule/storage.js');
KnuddelsServer.execute('server/schedule/public-data.js');
KnuddelsServer.execute('server/schedule/public.js');
KnuddelsServer.execute('server/schedule/day.js');
KnuddelsServer.execute('server/schedule/transport.js');
KnuddelsServer.execute('server/ui/snapshot.js');
KnuddelsServer.execute('server/ui/session-state.js');
KnuddelsServer.execute('server/transport/views.js');
KnuddelsServer.execute('server/ui/loading.js');
KnuddelsServer.execute('server/ui/content.js');
KnuddelsServer.execute('server/ui/sessions.js');
KnuddelsServer.execute('server/users/nicklist-storage.js');
KnuddelsServer.execute('server/users/nicklist.js');
KnuddelsServer.execute('server/ui/wish-surface.js');
KnuddelsServer.execute('server/ui/overlays.js');
KnuddelsServer.execute('server/ui/administration.js');
KnuddelsServer.execute('server/ui/commands.js');
KnuddelsServer.execute('server/maintenance.js');
KnuddelsServer.execute('server/channel-texts/settings.js');
KnuddelsServer.execute('server/android/signing.js');
KnuddelsServer.execute('server/android/broadcast.js');
KnuddelsServer.execute('server/android/native-state.js');
KnuddelsServer.execute('server/android/native-positions.js');
KnuddelsServer.execute('server/android/native-transport.js');
KnuddelsServer.execute('server/android/failures.js');
KnuddelsServer.execute('server/android/connection.js');
KnuddelsServer.execute('server/android/settings-access.js');
KnuddelsServer.execute('server/android/settings.js');
KnuddelsServer.execute('server/android/incoming.js');
KnuddelsServer.execute('server/android/publisher.js');
KnuddelsServer.execute('server/android/relay.js');
KnuddelsServer.execute('server/android/operation.js');
KnuddelsServer.execute('server/lifecycle.js');
KnuddelsServer.execute('server/transport/events.js');
KnuddelsServer.execute('server/core/composition.js');
}
