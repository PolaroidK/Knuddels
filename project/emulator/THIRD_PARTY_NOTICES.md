# Drittanbieterhinweise

K-UserAppEmulator liefert die folgenden fremden Bestandteile mit. Sie behalten ihre jeweiligen Lizenzen; die vollständigen, unveränderten Lizenztexte liegen unter `licenses/`. Die MSI installiert die Texte der npm-Pakete aus `licenses/` in den Programmordner unter `Lizenzen\`; die Electron-Texte liegen dort wie von Electron vorgesehen als `LICENSE.electron.txt` und `LICENSES.chromium.html`.

Quellen der Lizenztexte: die Lizenzdateien der installierten Pakete in der angegebenen Version nach `npm ci` im Ordner `Emulator/` (Electron: `dist/LICENSE` und `dist/LICENSES.chromium.html` des Electron-Binarys). Enthält ein Paket keine eigene Lizenzdatei, wird sein Readme mit dem Lizenztext unverändert übernommen. `tools/update-licenses.mjs` erzeugt `licenses/` und die Tabelle; `Emulator/test/third-party-licenses.test.js` prüft, dass beides den installierten Paketen und dem gesperrten Abhängigkeitsbaum entspricht.

<!-- Lizenztabelle: von tools/update-licenses.mjs erzeugt -->
| Bestandteil | Version | Lizenz | Lizenztext |
| --- | --- | --- | --- |
| Electron (mit Chromium und Node.js) | 45.2.3 | MIT; Chromium und enthaltene Bestandteile mit eigenen Lizenzen | `licenses/electron-LICENSE.txt`, `licenses/electron-LICENSES.chromium.html` |
| accepts | 1.3.8 | MIT | `licenses/accepts-1.3.8-LICENSE.txt` |
| acorn | 8.19.0 | MIT | `licenses/acorn-8.19.0-LICENSE.txt` |
| agent-base | 7.1.4 | MIT | `licenses/agent-base-7.1.4-LICENSE.txt` |
| array-flatten | 1.1.1 | MIT | `licenses/array-flatten-1.1.1-LICENSE.txt` |
| body-parser | 1.20.9 | MIT | `licenses/body-parser-1.20.9-LICENSE.txt` |
| bytes | 3.1.2 | MIT | `licenses/bytes-3.1.2-LICENSE.txt` |
| call-bind-apply-helpers | 1.0.2 | MIT | `licenses/call-bind-apply-helpers-1.0.2-LICENSE.txt` |
| call-bound | 1.0.4 | MIT | `licenses/call-bound-1.0.4-LICENSE.txt` |
| content-disposition | 0.5.4 | MIT | `licenses/content-disposition-0.5.4-LICENSE.txt` |
| content-type | 1.0.5 | MIT | `licenses/content-type-1.0.5-LICENSE.txt` |
| cookie | 0.7.2 | MIT | `licenses/cookie-0.7.2-LICENSE.txt` |
| cookie-signature | 1.0.7 | MIT (Lizenztext im Readme des Pakets) | `licenses/cookie-signature-1.0.7-Readme.md.txt` |
| debug | 2.6.9 | MIT | `licenses/debug-2.6.9-LICENSE.txt` |
| debug | 4.4.3 | MIT | `licenses/debug-4.4.3-LICENSE.txt` |
| depd | 2.0.0 | MIT | `licenses/depd-2.0.0-LICENSE.txt` |
| destroy | 1.2.0 | MIT | `licenses/destroy-1.2.0-LICENSE.txt` |
| dunder-proto | 1.0.1 | MIT | `licenses/dunder-proto-1.0.1-LICENSE.txt` |
| ee-first | 1.1.1 | MIT | `licenses/ee-first-1.1.1-LICENSE.txt` |
| encodeurl | 2.0.0 | MIT | `licenses/encodeurl-2.0.0-LICENSE.txt` |
| es-define-property | 1.0.1 | MIT | `licenses/es-define-property-1.0.1-LICENSE.txt` |
| es-errors | 1.3.0 | MIT | `licenses/es-errors-1.3.0-LICENSE.txt` |
| es-object-atoms | 1.1.1 | MIT | `licenses/es-object-atoms-1.1.1-LICENSE.txt` |
| escape-html | 1.0.3 | MIT | `licenses/escape-html-1.0.3-LICENSE.txt` |
| etag | 1.8.1 | MIT | `licenses/etag-1.8.1-LICENSE.txt` |
| express | 4.22.3 | MIT | `licenses/express-4.22.3-LICENSE.txt` |
| finalhandler | 1.3.2 | MIT | `licenses/finalhandler-1.3.2-LICENSE.txt` |
| forwarded | 0.2.0 | MIT | `licenses/forwarded-0.2.0-LICENSE.txt` |
| fresh | 0.5.2 | MIT | `licenses/fresh-0.5.2-LICENSE.txt` |
| function-bind | 1.1.2 | MIT | `licenses/function-bind-1.1.2-LICENSE.txt` |
| get-intrinsic | 1.3.0 | MIT | `licenses/get-intrinsic-1.3.0-LICENSE.txt` |
| get-proto | 1.0.1 | MIT | `licenses/get-proto-1.0.1-LICENSE.txt` |
| gopd | 1.2.0 | MIT | `licenses/gopd-1.2.0-LICENSE.txt` |
| has-symbols | 1.1.0 | MIT | `licenses/has-symbols-1.1.0-LICENSE.txt` |
| hasown | 2.0.4 | MIT | `licenses/hasown-2.0.4-LICENSE.txt` |
| http-errors | 2.0.1 | MIT | `licenses/http-errors-2.0.1-LICENSE.txt` |
| https-proxy-agent | 7.0.6 | MIT | `licenses/https-proxy-agent-7.0.6-LICENSE.txt` |
| iconv-lite | 0.4.24 | MIT | `licenses/iconv-lite-0.4.24-LICENSE.txt` |
| inherits | 2.0.4 | ISC | `licenses/inherits-2.0.4-LICENSE.txt` |
| ipaddr.js | 1.9.1 | MIT | `licenses/ipaddr.js-1.9.1-LICENSE.txt` |
| math-intrinsics | 1.1.0 | MIT | `licenses/math-intrinsics-1.1.0-LICENSE.txt` |
| media-typer | 0.3.0 | MIT | `licenses/media-typer-0.3.0-LICENSE.txt` |
| merge-descriptors | 1.0.3 | MIT | `licenses/merge-descriptors-1.0.3-LICENSE.txt` |
| methods | 1.1.2 | MIT | `licenses/methods-1.1.2-LICENSE.txt` |
| mime | 1.6.0 | MIT | `licenses/mime-1.6.0-LICENSE.txt` |
| mime-db | 1.52.0 | MIT | `licenses/mime-db-1.52.0-LICENSE.txt` |
| mime-types | 2.1.35 | MIT | `licenses/mime-types-2.1.35-LICENSE.txt` |
| ms | 2.0.0 | MIT | `licenses/ms-2.0.0-LICENSE.txt` |
| ms | 2.1.3 | MIT | `licenses/ms-2.1.3-LICENSE.txt` |
| negotiator | 0.6.3 | MIT | `licenses/negotiator-0.6.3-LICENSE.txt` |
| object-inspect | 1.13.4 | MIT | `licenses/object-inspect-1.13.4-LICENSE.txt` |
| on-finished | 2.4.1 | MIT | `licenses/on-finished-2.4.1-LICENSE.txt` |
| parseurl | 1.3.3 | MIT | `licenses/parseurl-1.3.3-LICENSE.txt` |
| path-to-regexp | 0.1.13 | MIT | `licenses/path-to-regexp-0.1.13-LICENSE.txt` |
| proxy-addr | 2.0.8 | MIT | `licenses/proxy-addr-2.0.8-LICENSE.txt` |
| qs | 6.16.2 | BSD-3-Clause | `licenses/qs-6.16.2-LICENSE.txt` |
| range-parser | 1.2.1 | MIT | `licenses/range-parser-1.2.1-LICENSE.txt` |
| raw-body | 2.5.3 | MIT | `licenses/raw-body-2.5.3-LICENSE.txt` |
| safe-buffer | 5.2.1 | MIT | `licenses/safe-buffer-5.2.1-LICENSE.txt` |
| safer-buffer | 2.1.2 | MIT | `licenses/safer-buffer-2.1.2-LICENSE.txt` |
| send | 0.19.2 | MIT | `licenses/send-0.19.2-LICENSE.txt` |
| serve-static | 1.16.3 | MIT | `licenses/serve-static-1.16.3-LICENSE.txt` |
| setprototypeof | 1.2.0 | ISC | `licenses/setprototypeof-1.2.0-LICENSE.txt` |
| side-channel | 1.1.1 | MIT | `licenses/side-channel-1.1.1-LICENSE.txt` |
| side-channel-list | 1.0.1 | MIT | `licenses/side-channel-list-1.0.1-LICENSE.txt` |
| side-channel-map | 1.0.1 | MIT | `licenses/side-channel-map-1.0.1-LICENSE.txt` |
| side-channel-weakmap | 1.0.2 | MIT | `licenses/side-channel-weakmap-1.0.2-LICENSE.txt` |
| statuses | 2.0.2 | MIT | `licenses/statuses-2.0.2-LICENSE.txt` |
| three | 0.160.0 | MIT | `licenses/three-0.160.0-LICENSE.txt` |
| toidentifier | 1.0.1 | MIT | `licenses/toidentifier-1.0.1-LICENSE.txt` |
| type-is | 1.6.18 | MIT | `licenses/type-is-1.6.18-LICENSE.txt` |
| unpipe | 1.0.0 | MIT | `licenses/unpipe-1.0.0-LICENSE.txt` |
| utils-merge | 1.0.1 | MIT | `licenses/utils-merge-1.0.1-LICENSE.txt` |
| vary | 1.1.2 | MIT | `licenses/vary-1.1.2-LICENSE.txt` |
| ws | 8.23.1 | MIT | `licenses/ws-8.23.1-LICENSE.txt` |
<!-- Ende der Lizenztabelle -->

electron-builder, rcedit und das WiX-SDK gehören zur Buildumgebung und werden nicht ausgeliefert. Der feste MSI-Installer enthält die erforderliche Programmlaufzeit; portable Varianten und zusätzliche Manifest-/Prüfsummenbeilagen werden nicht erzeugt.

Das vorhandene Emulator-Motiv und sein Windows-ICO liegen unter `Emulator/assets`. Eine gesonderte Herkunfts- oder Lizenzfreigabe des Motivs ist im bisherigen Projekt nicht dokumentiert. Daraus wird keine zusätzliche Nutzungsfreigabe abgeleitet.

Eine eigene Projektlizenz ist noch nicht festgelegt. Knuddels-Namen und API-Bezeichnungen beschreiben die unterstützte Plattform; das Projekt ist unabhängig vom Plattformbetreiber.
