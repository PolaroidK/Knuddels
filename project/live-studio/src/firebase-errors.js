"use strict";
function firebaseErrorMessage(code) {
  const normalized = String(code || "").split(":")[0];
  const messages = {
    EMAIL_EXISTS:
      "Für diese E-Mail-Adresse gibt es bereits ein Mischwerk-Konto.",
    EMAIL_NOT_FOUND: "Für diese E-Mail-Adresse wurde kein Konto gefunden.",
    INVALID_PASSWORD: "E-Mail-Adresse oder Passwort ist falsch.",
    INVALID_LOGIN_CREDENTIALS: "E-Mail-Adresse oder Passwort ist falsch.",
    INVALID_EMAIL: "Die E-Mail-Adresse ist ungültig.",
    WEAK_PASSWORD: "Das Passwort muss mindestens sechs Zeichen lang sein.",
    TOO_MANY_ATTEMPTS_TRY_LATER:
      "Zu viele Versuche. Bitte warte kurz und versuche es erneut.",
    OPERATION_NOT_ALLOWED:
      "Die E-Mail-Anmeldung ist für das Firebase-Projekt nicht aktiviert.",
    USER_DISABLED: "Dieses Mischwerk-Konto wurde deaktiviert.",
    INVALID_API_KEY: "Die Firebase-Projektkonfiguration ist ungültig.",
    PERMISSION_DENIED:
      "Firebase hat den Zugriff auf dieses Profil abgelehnt. Prüfe die Firestore-Sicherheitsregeln.",
    UNAUTHENTICATED:
      "Die Mischwerk-Anmeldung ist abgelaufen. Melde dich erneut an.",
    INVALID_REFRESH_TOKEN:
      "Die gespeicherte Anmeldung ist ungültig. Melde dich erneut an.",
    TOKEN_EXPIRED: "Die Anmeldung ist abgelaufen. Melde dich erneut an.",
    USER_NOT_FOUND:
      "Dieses Konto ist nicht mehr verfügbar. Prüfe deine Anmeldung.",
    MISSING_EMAIL: "Gib deine E-Mail-Adresse ein.",
    MISSING_PASSWORD: "Gib dein Passwort ein.",
    RESOURCE_EXHAUSTED:
      "Der Dienst ist gerade ausgelastet. Bitte warte kurz und versuche es erneut.",
    QUOTA_EXCEEDED:
      "Die zulässige Anzahl von Anfragen ist erreicht. Bitte versuche es später erneut.",
    UNAVAILABLE:
      "Firebase ist gerade nicht verfügbar. Bitte versuche es erneut.",
    DEADLINE_EXCEEDED:
      "Firebase antwortet nicht rechtzeitig. Bitte versuche es erneut.",
    NOT_FOUND: "Die angeforderten Daten wurden nicht gefunden.",
    ALREADY_EXISTS:
      "Diese Daten sind bereits vorhanden. Lade den aktuellen Stand erneut.",
    ABORTED:
      "Die Daten wurden zwischenzeitlich geändert. Lade den aktuellen Stand erneut.",
    FAILED_PRECONDITION:
      "Die Aktion ist mit dem aktuellen Datenstand nicht möglich. Lade den aktuellen Stand erneut.",
    INVALID_ARGUMENT:
      "Die übermittelten Daten sind ungültig. Prüfe deine Eingaben.",
    INTERNAL:
      "Bei Firebase ist ein interner Fehler aufgetreten. Bitte versuche es erneut.",
    unauthenticated: "Die Anmeldung ist abgelaufen. Melde dich erneut an.",
    dj_access_required: "Für dieses Konto ist kein DJ-Zugang hinterlegt.",
    control_unavailable:
      "Für dieses Konto ist keine aktuelle Wunschregie freigegeben.",
    stale_wish:
      "Der Wunsch wurde inzwischen in der Wunschliste geändert. Prüfe den aktualisierten Stand und versuche es erneut.",
    prepare_first: "Markiere zuerst den Wunsch auf Platz 1 als vorbereitet.",
    command_pending:
      "Ein Wunschauftrag wartet noch auf die Bestätigung von Firebase.",
    request_conflict:
      "Diese Wunschaktion wurde bereits mit anderen Angaben übermittelt. Prüfe den aktuellen Stand.",
    request_expired:
      "Der Wunschauftrag ist abgelaufen. Prüfe den aktuellen Stand und starte die Aktion erneut.",
    invalid_request:
      "Die Wunschaktion enthält ungültige Angaben. Lade die Wunschliste erneut.",
    internal:
      "Die Wunschaktion konnte nicht gespeichert werden. Bitte versuche es erneut.",
  };
  return (
    messages[normalized] ||
    "Firebase ist gerade nicht erreichbar. Prüfe die Verbindung und versuche es erneut."
  );
}
module.exports = { firebaseErrorMessage };
