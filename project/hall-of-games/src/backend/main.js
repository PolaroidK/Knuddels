// Der Plattformvertrag verlangt allein dieses globale App-Objekt.
var App = { chatCommands: {} };
require('server/core/HogApplication.js');
HOG.core.createApplication(App).install();
