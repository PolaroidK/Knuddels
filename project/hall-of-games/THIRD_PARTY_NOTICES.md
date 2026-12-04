# Drittanbieterhinweise

Hall of Games liefert die folgenden fremden Bestandteile im FTP-Paket mit. Sie behalten ihre jeweiligen Lizenzen; die vollständigen, unveränderten Lizenztexte liegen unter `licenses/`. Der Build (`tools/build-dist.js`) fügt sie mit Bestandteil und Quelle zu der einen ausgelieferten Lizenzressource `www/assets/licenses/THIRD_PARTY_NOTICES.txt` zusammen; eine zweite gepflegte Kopie gibt es nicht.

| Bestandteil | Version | Lizenz | Lizenztext |
| --- | --- | --- | --- |
| three.js (Renderer-Bundles von Schach und Knuddelturm) | 0.160.0 | MIT | `licenses/three.js-LICENSE.txt` |
| Tabler Icons (ausgewählte PNG-Symbole unter `src/client/assets/icons/`) | 3.46.0 | MIT | `licenses/tabler-icons-LICENSE.txt` |

Quellen der Lizenztexte: `LICENSE` aus dem npm-Paket `three` 0.160.0 (über `package-lock.json` installiert; `tests/grundlagen/build.test.js` prüft die Gleichheit) und `LICENSE` aus dem npm-Paket `@tabler/icons` 3.46.0. Die Renderer-Bundles bleiben unverändert reproduzierbar. esbuild ist ein reines Build-Werkzeug mit eigener MIT-Lizenz im Paket und wird nicht ausgeliefert.
