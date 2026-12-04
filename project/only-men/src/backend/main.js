// Knuddels erwartet genau dieses globale App-Objekt als Einstiegspunkt.
var App = { chatCommands: {} };
require('server/core/OnlyMenApplication.js');
OM.core.createApplication(App).install();
