# Begrenzter node-gyp-Dateileser

Der betroffene Globparser ist aus beiden Werkzeugständen entfernt. picomatch 4.0.7 besitzt laut [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) keinen bereinigten Release. Auch ein bloßer Wechsel auf node-gyp 13.1.0 entfernt dessen tinyglobby-Abhängigkeit nicht. Es gibt keine Audit-Ausnahme und keine als sicher ausgegebene fremde Versionsnummer.

Die tatsächlichen Verbraucher [node-gyp 12.4.0](https://github.com/nodejs/node-gyp/blob/v12.4.0/lib/build.js) im Electron-Werkzeugweg und [13.1.0](https://github.com/nodejs/node-gyp/blob/v13.1.0/lib/build.js) im Firebase-CLI-Werkzeugweg benötigen ausschließlich `glob('build/*.sln', {expandDirectories:false})` und dasselbe für `build/*.mk`. Die eigene private Komponente `@mischwerk/node-gyp-glob` Version 1.0.0 unter project/tooling/node-gyp-glob implementiert genau diese Dateisuche mit readdir/stat. Sie ist kein picomatch- oder tinyglobby-Fork und kein allgemeiner Globersatz.

Beide npm-Projekte deklarieren den Adapter ausdrücklich unter dem Importnamen tinyglobby als lokale Werkzeugabhängigkeit. Der ausschließlich auf node-gyp begrenzte Override verweist mit `$tinyglobby` auf diese direkte Deklaration, entsprechend dem [npm-Override-Vertrag](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#overrides). Die Lockdateien nennen die echte eigene Paketidentität und den relativen Quellpfad. node-gyp, electron-builder, Firebase CLI und sämtliche übrigen Registryversionen bleiben erhalten; picomatch und fdir entfallen vollständig aus diesen Bäumen.

Der Adapter erhält die Reihenfolge von readdir und relative build/-Pfade. Verzeichnisse und Punktdateien werden nicht zu Solution-/Make-Dateien. Dateilinks werden über stat geprüft; verschwundene oder defekte Linkziele werden ausgelassen, andere Dateifehler weitergegeben. Unbekannte Muster und zusätzliche Optionen scheitern ausdrücklich vor jedem Dateizugriff. Ein zukünftiger anderer Verbraucher muss zuerst bewusst geprüft und unterstützt werden.

`prepare-test-tools.ps1` kopiert die beiden Adapterdateien aus derselben Quelle in den isolierten Werkzeugbereich. Hashabweichung oder neue Lockdatei erzwingen eine frische CLI-Installation. Die Aliasverweise, vollständigen Audits und tatsächlichen Importe werden nach npm ci geprüft; ein leeres Audit allein wäre kein Kompatibilitätsnachweis.

`test:build-dependencies` führt beide wirklichen node-gyp-build-Verbraucher mit synthetischem config.gypi und kontrolliertem Prozessstart aus. Es prüft Solutionauswahl, Make-Ausweichweg, Unicode, Reihenfolge, Verzeichnisse und unbekannte Muster. Der Unterprozess ist dabei kontrolliert; daraus folgt kein neuer C++-Compiler-Nachweis. Dateisymlink-Metadaten und ein zwischen Lesen und stat verschwundenes Ziel werden an einer kontrollierten FS-Grenze mit echten Zieldateien geprüft, weil Windows hier die Anlage von Dateisymlinks ohne zusätzliche Systemrechte ablehnt.

Die zusätzliche einmalige ReDoS-Gegenprobe verwendet den tatsächlichen bisherigen Parser 4.0.7 in einem auf 1,5 Sekunden begrenzten Kindprozess: `+(*a)` gegen 40 a-Zeichen und ein abschließendes Ausrufezeichen läuft in die Zeitgrenze. Der Adapter weist dasselbe Muster unmittelbar ab. MISCHWERK_REDOS_BASELINE aktiviert diesen isolierten Vergleich ausdrücklich; ohne die Variable wird er übersprungen, sodass reguläre Builds keinen verwundbaren Parser benötigen. Die dauerhafte Regression prüft die unmittelbare Ablehnung weiterhin.

Die optionale Gegenprobe lässt sich nach der normalen Werkzeugvorbereitung aus der Bereichswurzel project/live-studio wiederholen, ohne eine Anwendungsabhängigkeit zu ändern:

```powershell
$comparison = Join-Path $PWD '../../build/live-studio/test-work/picomatch-counterprobe'
New-Item -ItemType Directory -Path $comparison -Force | Out-Null
npm pack picomatch@4.0.7 --ignore-scripts --pack-destination $comparison
tar -xf (Join-Path $comparison 'picomatch-4.0.7.tgz') -C $comparison
$env:MISCHWERK_REDOS_BASELINE = Join-Path $comparison 'package'
try { npm --prefix project run test:build-dependencies }
finally { Remove-Item Env:MISCHWERK_REDOS_BASELINE }
```

Das veröffentlichte Originalarchiv besitzt SHA-512-Integrität `sha512-qcJu88Q2IWqJsDD529JKMdwGm/dvInW4HvQnRwiH9JtihJvzGOscDtHE3x1pBKeUOTysQ8kVmLnJ2kJu7yhcGA==`; die npm-Ausgabe beziehungsweise der Archivdigest ist damit abzugleichen. Diese isolierten Vergleichsdateien anschließend über den Papierkorb aufräumen. Sie gehören weder in die Lockdateien noch in das Produktpaket.

Frische Installationen beider Werkzeugstände, vollständige Audits, der reguläre Installerbau und der Pakettest sind getrennte Nachweise. Die bisherigen Installergates bleiben aktiv. Eine lokale fertige Setup-Datei erlaubt keine persönliche Installation, Veröffentlichung oder produktive Firebase-/Knuddels-Umschaltung.
