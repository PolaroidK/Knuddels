# Studio V2 – Bereitstellung und geschützte Migration

Fachvertrag: [STUDIO-SENDUNGSVERTRAG.md](STUDIO-SENDUNGSVERTRAG.md). Dieser Ablauf ergänzt ausschließlich die private Betreiberbedienung. Er fügt keinen öffentlichen Migrationsendpunkt hinzu. Codebereitstellung und Datenmigration sind getrennte Freigaben.

## Stand

Die Originalmigration ist seit 17. November 2026 abgeschlossen (`authority=studio`, `frozen=false`, Phase `active`). Das Werkzeug und seine Schutzprüfungen bleiben für Nachvollziehbarkeit und lesende Kontrollen erhalten; ein weiterer Lauf braucht eine eigene ausdrückliche Freigabe. Keine automatische Originalbereinigung.

Der Quellarchivabgleich von `verify-studio-deployment.cjs` liest die Quellarchive der zwölf Functions und vergleicht sämtliche JS-/Paketdateien mit den lokalen Deployquellen; zusätzlich vergleicht er die veröffentlichten Hosting-Dateien. Er führt keinen Handler aus. Ein vorhandener Functionname allein ist kein Quellnachweis. Indizes/TTLs können noch `CREATING` sein; erst `READY` beziehungsweise `ACTIVE` gelten für den Betreiberadapter als bereit.

## Exaktes Bereitstellungsset

| Codebase | Functionnamen |
| --- | --- |
| `knuddels-relay` | `studioBroadcastAction`, `studioWishAction`, `publishKnuddelsState`, `forwardLiveStudioWishes` |
| `station-read` | `getPublicStationState`, `getWishboxStatus`, `getWishStatus` |
| `default` | `submitWish`, `getScheduleEditorAccess`, `submitModeratorChange` |
| `desktop-admin` | `manageAccountPermissions`, `listDjAccounts` |

Zusätzlich `firestore.rules`; Indizes `liveStudioWishes(active,arrivalSequence)` und `studioImportWishes(migrationId,arrivalSequence DESC)`; TTL `expiresAt` für `studioCursors`, `studioCursorPages`, `studioRelayReplies` sowie `deleteAfter` für `studioBroadcastCommands`. Vorhandene Indizes, TTLs, Rechte, URLs, Secretidentitäten und Storage-Regeln erhalten. Firebase Hosting verwendet ausschließlich die geprüfte reguläre Ausgabe unter `firebase/hosting/public`; keine externe Website und keine Android-APK-Veröffentlichung. Keine globale `--force`-Bereitstellung oder Löschung alter Dienste.

## Betreiberidentität und Freigabe

`tools/studio-operator.cjs` ist standardmäßig lesend. Es bindet das tatsächliche Projekt **radio-mischwerk / 164723186428**, die Datenbank `(default)` und die über Google verifizierte bestehende CLI-Identität. Tokens bleiben im Speicher; weder Secretwerte noch SDK-Rohfehler erscheinen im Ergebnis. Emulatorvariablen, alternative Credentialdateien und ein abweichendes Projekt werden vor Produktionszugriff abgewiesen. Für Schreibphasen werden die tatsächlichen Firestore-IAM-Berechtigungen strikt geprüft.

Zusätzlich gilt standardmäßig eine Zuordnung zum aktiven verifizierten zentralen Radio-Inhaberkonto. Diese zusätzliche Übereinstimmung ist eine **Schutzgestaltung dieses Adapters**, keine bestehende Firebase-Plattformpflicht.

Als gesondert zu entscheidende Alternative kann der Nutzer im planenden Chat einen bestehenden verifizierten Operator ausdrücklich delegieren. Die lokale Delegationsdatei bindet `schemaVersion:1`, `approved:true`, `environment:"production"`, tatsächliche `projectId/projectNumber`, `principalHash`, genau einen `migrationId/sourceNamespace`, `sourceDigest`, ausdrücklich erlaubte `operations`, `approvedAt/expiresAt` (höchstens acht Stunden) und `decision:{threadId,messageId}`. Die Entscheidung muss aus dem planenden Chat `01a1ea39-2c36-7173-a4ad-ad3c9fffb4a0` stammen. Dies erteilt keine allgemeinen Firebase-Kontenrechte, ersetzt keine IAM-Berechtigung und setzt keine andere Schutzprüfung außer Kraft.

Jede technische Schreibphase braucht einen frischen Standbezug und eine ausdrückliche Phasenbestätigung. **Daraus folgt keine neue menschliche Freigabefrage nach jeder planmäßigen Phase.** Eine einmalige ausdrückliche Nutzerentscheidung darf den genau beschriebenen gesamten Job und die nötige Delegation umfassen. `--job-approval` nimmt dafür eine gebundene Datei mit `purpose:"migration-job"`, den obigen Projekt-/Operator-/Job-/Quell-/Zeit-/Entscheidungsfeldern sowie `sourceManifestDigest` und `targetReviewDigest` entgegen. Wenn der tatsächliche native Originalexport erst nach `prepare` entsteht, kann die gesamte Jobfreigabe ausdrücklich `sourceManifestDigest:null,sourceManifestPolicy:"verified-native-original"` erlauben. Dann wird ausschließlich das anschließend vollständig geprüfte Originalmanifest derselben echten Quelle übernommen; die unveränderten Chunk-/Quellrevisionsprüfungen bleiben zwingend und jeder Phasenbeleg bindet dessen tatsächlichen Digest. Ein beliebiger unbekannter Bestand wird damit nicht freigegeben. Die Zielprüfung bleibt an den konkreten Reviewdateidigest gebunden. Nur gelistete Phasen sind erlaubt. Der Adapter leitet daraus intern die höchstens 30 Minuten gültige, an den aktuellen Plan gebundene Phasenfreigabe ab. Manifest-/Zielabweichungen oder andere Vorgänge außerhalb dieses genehmigten Ablaufs stoppen; diese werden ausschließlich im planenden Chat entschieden. Einzelfreigaben über `--approval` bleiben möglich.

Freigabedateien sind technische Bindungs- und Auditbelege. Sie prüfen nicht selbst über eine Chat-API, ob die angegebene Nachricht tatsächlich vom Nutzer stammt. Der ausführende Betreiber muss die tatsächliche menschliche Entscheidung und ihren Umfang im planenden Chat belegen; eine von einem Agenten erfundene UUID oder ein selbst erzeugtes `approved:true` ist keine Nutzerfreigabe. Die Vorschau erzeugt ausschließlich eine Vorlage mit `approved:false`.

## Voraussetzungen und schreibfreie Vorbereitung

1. Tatsächliche stabile native `sourceNamespace` aus dem bestehenden geschützten nativen Quellzugang feststellen; keine Demo-/Sitzungskennung übernehmen. Der Operator erfindet sie nicht.
2. Bereitgestellte Handlerquellen, Regeln, Indizes und TTLs verifizieren. `verify-studio-deployment.cjs` erstellt den Deploymentbeleg; der Operator akzeptiert keinen bloßen Functionnamen und keinen noch nicht bereiten Index-/TTL-Stand.
3. Tatsächliche vollständige Originalquelle einschließlich direkter alter Node-Websitewünsche, Aliasse und Empfangs-/Replay-/Terminal-/Regiebelege bereithalten. Das native Originalmanifest enthält `schemaVersion:1`, `environment:"production"`, Projekt-ID/-Nummer, `migrationId`, echten `sourceNamespace`, `sourceRevision`, `reviewedOriginalSnapshot:true` und die geordnete Liste `chunks:[{chunkIndex,digest}]`. Digests werden gegen tatsächlich vollständig importierte Originalchunks geprüft. Der Manifestbeleg ersetzt keine eigenständige Prüfung der ursprünglichen Vollständigkeit.
4. Inhaberprüfung aller realen Sendeziele als eigene lokale Datei: Projektbindung, `migrationId`, `bindings:[{uid,targetBindingRevision,targetHash,approved:true}]`. Zieltuple vor dieser Bestätigung tatsächlich ansehen. Keine Passwörter in diese Datei aufnehmen. Vorhandene Inhaberspeicherung bleibt anschließend maßgeblich.
5. Geeignete Operatoridentität oder ausdrückliche befristete Delegation entscheiden. Konkreten Job, Wartungsfenster, erwarteten Originalbestand und Haltpunkte im planenden Chat freigeben.

Alle Produktionsbeispiele benötigen echte Dateien aus dem tatsächlichen Bestand. Emulatorfixtures sind dafür unzulässig. Nachfolgende Platzhalter sind keine direkt auszuführenden Produktionsbefehle.

Die schreibfreie Option `--target-preview '<absoluter neuer JSON-Pfad unter build/android-radio/studio-operator-private/>' --migration '<tatsächlich vorgesehene Jobkennung>'` liest ausschließlich UID, Dokumentversion und die fünf Zielfelder und erzeugt eine lokale Reviewdatei mit `approved:false`. Keine Passwörter, keine automatische Inhaberfreigabe und keine Cloudänderung. Erst nach tatsächlicher Prüfung im freigegebenen Umfang dürfen die passenden Zeilen lokal bestätigt werden.

```powershell
# Ausschließlich Verwaltungsmetadaten, keine Datenänderung:
node tools/studio-operator.cjs --project radio-mischwerk --metadata

# Lesender Plan; Migration und Namespace erst mit tatsächlichen Werten ersetzen:
node tools/studio-operator.cjs --project radio-mischwerk `
  --phase prepare --migration '<tatsächliche Jobkennung>' --namespace '<tatsächliche Quellkennung>' `
  --deployment '<absoluter Pfad zum geprüften Deploymentbeleg>'
```

Ohne `--apply` bleibt jede Phase lesend. `ready:false` und konkrete Blocker sind kein Schreibauftrag. Planhash bindet Quellstand, tatsächliches Projekt, Operator, Eingabedateidigests, kritische Dokumentversionen, Originalzählwerte/Fingerprints, Zielversionen und bereitgestellte Handlerrevisionen. Eine Änderung verlangt einen neuen technischen Plan innerhalb des freigegebenen Umfangs; keine pauschale erneute Nutzerfrage.

## Freigegebener Ablauf und Haltpunkte

| Phase | Wirkung und Voraussetzung |
| --- | --- |
| `prepare` | Genau den freigegebenen privaten Bridgejob anlegen. Keine Annahmesperre und keine Autoritätsänderung. |
| Nativer Originalexport | Echte Inhaberaktion über den bestehenden signierten Kanal; vollständigen Originalsnapshot und Chunkbelege erhalten. Kein neuer öffentlicher Importweg. |
| `freeze` | Nur bei passendem vollständigem Originalmanifest; zentralen Annahme-/Regiefreeze setzen. |
| `stagePending` | Ausschließlich im Freeze die originalen Firebase-only Aufträge übernehmen. Gültige Annahmen behalten, vor Freeze abgelaufene bleiben abgeschlossen. |
| `reviewTargets` | Genau die realen inhabergeprüften Zielversionen übernehmen. Fehlende oder geänderte Versionen sperren Folgephasen. |
| `backup` | Separat kontrollierte Sicherung aller vor `install` betroffenen alten Firebaseprojektionen, pending-Aufträge und zugehörigen Owner-/Hörerbelege; kein Original löschen. |
| `install` | Vorhandenen idempotenten Fachkern verwenden; erst nach nachgewiesenem passendem Originalbackup. Ersetzt kanonische Projektionen und überführt alte pending-Dokumente. |
| `verify` | Fachkern prüft vollständige Chunks, installierte Zeilen, aktive Reihenfolge, vollständigen pending-Abgleich und Zielversionen. |
| `activate` | Nur verifizierten eingefrorenen Job atomar aktivieren; kein frei gesetztes `authority`-Feld. Öffentlichkeit zunächst unbekannt/Box geschlossen, bis Studio eine echte Verbindung bestätigt. |

Für eine Schreibphase kommen zu den Planargumenten `--operator '<verifizierte vorhandene Google-E-Mail>' --apply --confirm '<genau diese Phase>'` und entweder `--approval '<Phasenfreigabe>'` oder `--job-approval '<gesamte Jobfreigabe>'`. Falls nötig zusätzlich `--delegation '<ausdrücklich genehmigte Delegation>'`. Nach dem Originalexport ist `--manifest` erforderlich; ab Zielprüfung außerdem `--targets`. Phase `backup` benötigt `--backup-file` mit einem neuen absoluten JSONL-Ziel unter `build/android-radio/studio-operator-private/`; `install/verify/activate` erhalten denselben Dateipfad zur tatsächlichen Hashprüfung.

Das Backup enthält private Originaldaten und bleibt ausschließlich lokal in der nicht versionierten Betreiberablage. Dateianlage überschreibt keine bestehende Datei; Pfad-/Junctiongrenzen werden geprüft. Timestamp-, Byte-, Referenz- und Ortswerte bleiben typisiert. Artefakthash, Dokumentzahl und Fingerprints werden als privater technischer Beleg gespeichert. Vor `install` müssen pending- und Projektionsbestand noch dazu passen. Automatische irreversible Originalbereinigung oder Rückrollanweisungen sind nicht Bestandteil dieses Werkzeugs. Originalarchive behalten und geschützt zugänglich halten.

Backup und Zielreview liegen jeweils in einem konkreten Jobunterordner von `build/android-radio/studio-operator-private/`. Unter Windows werden ausschließlich dieser gebundene Unterordner und die neu exklusiv angelegte Datei vor dem ersten privaten Inhalt mit einer geschützten NTFS-DACL versehen: aktueller Benutzer, Administratoren und SYSTEM; keine geerbten oder zusätzlichen Leserechte. Anschließend und vor späterer Backupverwendung werden Rechte und Eigentümer geprüft. Ohne nachweisbaren Schutz bricht der Adapter ab. Die Rechte am Repository, an `build/android-radio/`, am gemeinsamen Ablagestamm oder an fremden Pfaden werden nicht verändert. Auf POSIX-Systemen gelten geprüfte Eigentümerschaft und Modi 0700/0600. Der gezielte synthetische Metadatentest ist `node --test tools/studio-operator-private.test.cjs`.

Phasen verbrauchen ihre Freigabekennung genau einmal und hinterlegen einen privaten Auditbeleg. Eine globale Operatorsperre verhindert konkurrierende Läufe. Bei Teilabbruch bleibt sie gesperrt. Kein automatischer Timeout löst sie; insbesondere ein abgestürzter Prozess mit `running` wird nicht still übernommen. Für einen eindeutig fehlgeschlagenen Lauf ist nur eine ausdrücklich gebundene Fortsetzung derselben Phase über `--resume-of` mit frischem Plan möglich. Wenn Originalbackup/Stand nicht mehr passen, stoppen und zentral entscheiden; keine automatische Wiederherstellung oder manuelle Authority-Setzung.

## Abnahmegrenze

Die Schutz-/Negativfälle laufen ausschließlich über `npm --prefix tools run test:acceptance` (`tools/tests/abnahme/studio-operator.test.cjs`) im eigenen Demoprojekt `demo-studio-operator-guard` (Firestore 18380, Auth 19319). Sie prüfen Vorschau ohne Schreibwirkung, Projekt-/Operatorgrenzen, fehlende/abgelaufene/geänderte Freigaben, gebundene Delegation, Manifest-/Zielschutz, genau einmaligen Phasenbeleg, Originalbackup und Abbruchsperre. Dies ist keine neue allgemeine Backend-/Browser-/Androidsuite und kein produktiver Migrationstest.

Der bestehende `studio-v2-migration.cjs`-Emulatorguard bleibt unverändert. Alte Abnahmeumgebungen und Nachweise werden weder zurückgesetzt noch als Produktionsdaten verwendet. Geprüfte Codebereitstellung, Datenmigration und tatsächliche Sendungsabnahme sind getrennte Nachweise.
