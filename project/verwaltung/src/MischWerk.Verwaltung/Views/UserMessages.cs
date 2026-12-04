using System.IO;

namespace MischWerk.Verwaltung.Views;

/// <summary>Übersetzt Fehler der Verwaltungsdienste in verständliche Statusmeldungen der Arbeitsseiten.</summary>
internal static class UserMessages
{
    /// <summary>Bekannte Fach- und Sitzungsfehler tragen bereits eine geprüfte deutsche Meldung; alles andere bleibt allgemein.</summary>
    internal static string FriendlyError(Exception ex) => ex is InvalidOperationException or InvalidDataException or UnauthorizedAccessException
        ? ex.Message
        : "Der Vorgang konnte nicht abgeschlossen werden. Prüfe die Verbindung und lade den Stand erneut.";
}
