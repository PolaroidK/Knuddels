// Einstieg: frühere Instanz ablösen und die Fotoverwaltung starten.
import { PhotoAdministration } from './photo-administration.mjs';

window.__polaroidPhotoAdministration?.dispose();
window.__polaroidPhotoAdministration = new PhotoAdministration();
