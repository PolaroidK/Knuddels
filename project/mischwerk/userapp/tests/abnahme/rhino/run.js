/* Einstieg der Rhino-Abnahme: lädt das Plattformmodell und führt nur die Suiten aus, die echtes Rhino brauchen
   (Java-Strings, UTF-8 und Regex der Engine). Jeder Fehler beendet den Lauf mit Exitcode 1. */
load('tests/abnahme/rhino/harness.js');
var rhinoSuites = ['android-signing', 'update', 'wishes'];
(function () {
    var current = '';
    try {
        rhinoSuites.forEach(function (name) {
            current = name;
            var before = assertions;
            resetPlatform();
            load('tests/abnahme/rhino/' + name + '.js');
            var passed = assertions - before;
            if (passed === 0) { throw new Error('Suite ohne Prüfungen'); }
            print('Suite ' + name + ': ' + passed + ' Prüfungen bestanden');
        });
    } catch (error) {
        print('FEHLER in Suite ' + current + ': ' + (error && error.message ? error.message : error));
        if (error && error.stack) { print(error.stack); }
        java.lang.System.exit(1);
    }
    print('Rhino OK: ' + rhinoSuites.length + ' Suiten, ' + assertions + ' Prüfungen');
}());
