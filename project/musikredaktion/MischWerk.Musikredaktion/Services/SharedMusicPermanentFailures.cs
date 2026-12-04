namespace MischWerk.Musikredaktion.Services;

// Fehler, die sich durch bloßes Wiederholen nicht beheben. Sie bleiben als offene
// Abgleiche sichtbar, starten aber keinen zeitgesteuerten Neuversuch. Eine
// Katalog- oder Rechteänderung meldet der Änderungsstream und startet dann
// ohnehin einen neuen Abgleich.

/// <summary>Firestore oder Storage verweigern den Zugriff für dieses Konto.</summary>
internal sealed class FirebaseAccessDeniedException(string message) : InvalidOperationException(message);

/// <summary>Der gemeinsame Katalogeintrag selbst ist unbrauchbar, etwa wegen fehlender Downloadangaben.</summary>
internal sealed class SharedMusicInvalidEntryException(string message) : Exception(message);

internal static class SharedMusicFailure
{
    /// <summary>Wiederholen ohne Änderung an Katalog, Rechten oder Datei kann nicht gelingen.</summary>
    internal static bool IsPermanent(Exception ex) => ex is FirebaseAccessDeniedException or SharedMusicInvalidEntryException
        || ex is FirebaseWriteException { IsPermanentFailure: true };
}
