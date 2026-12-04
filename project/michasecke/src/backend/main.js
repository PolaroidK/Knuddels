var App = {};
if (KnuddelsServer.execute) KnuddelsServer.execute('server/foundation-module-manifest.js');
if (KnuddelsServer.execute) KnuddelsServer.execute('server/application-module-manifest.js');
var modulePaths = App.foundationModulePaths.concat(App.applicationModulePaths);
if (KnuddelsServer.execute) for (var i = 0; i < modulePaths.length; i++) KnuddelsServer.execute(modulePaths[i]);
if (KnuddelsServer.refreshHooks) KnuddelsServer.refreshHooks();
