// Einstieg: frühere Instanz ablösen und die Auswertung starten.
import { ExtendedEMS } from './extended-ems.mjs';

window.__polaroidExtendedEMS?.dispose();
window.__polaroidExtendedEMS = new ExtendedEMS();
