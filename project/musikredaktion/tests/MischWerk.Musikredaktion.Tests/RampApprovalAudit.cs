using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;
using MischWerk.MusikSchnitt.Ramp;

internal static partial class Program
{
    static void RampApprovalAudit()
    {
        string path = TestAudio(Path.Combine(_root, "Ramp-Prüfstand"), "Bestätigter Titel", "Testgenerator", "Dream Pop", 2001);
        var track = Cleaner.Read(path); track.MetadataReviewed = true; track.ReleaseYearSource = YearSource.Manual;
        track.ReleaseYearConfirmed = true;
        ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, true));
        ProcessingCache.Current.Save(); string audio = Mp3Tags.AudioHash(path);
        var basis = RampFileStore.Read(path, CancellationToken.None);
        Check(RampFileStore.Apply(basis, RampFileStore.Automatic(basis, new("estimated", 500, 2000, 2000, 960)), CancellationToken.None),
            "Eine automatische Ramp wird auf die bestätigte synthetische Musik gespeichert");
        var automatic = Cleaner.Read(path);
        Check(automatic.MetadataReviewed && automatic.GainAlreadyApplied && automatic.ReleaseYearSource == YearSource.Manual
            && Mp3Tags.AudioHash(path) == audio && SharedAudioMetadata.Read(path, automatic.OriginalHash)?.Processing?.MetadataReviewed == true,
            "Automatische Ramp erhält Prüfstand, manuellen Jahresbeleg, Gainstand und Audiospur auch im gemeinsamen Metadatenpaket");
        var current = RampFileStore.Read(path, CancellationToken.None);
        var manual = current.Ramp! with { State = "corrected", RampMs = 700, Origin = "manual", Method = "manual", AnalysisVersion = "manual-v1", ModelSha256 = null, Revision = current.Ramp.Revision + 1 };
        Check(RampFileStore.Apply(current, manual, CancellationToken.None) && Cleaner.Read(path).MetadataReviewed
            && ProcessingCache.Load(AppPaths.DataRoot).Find(Cleaner.Read(path).OriginalHash)?.MetadataReviewed == true,
            "Auch eine manuelle Ramp erhält die Bestätigung dauerhaft über das erneute Laden des Prüfspeichers");
        string unreviewed = TestAudio(Path.Combine(_root, "Ramp ohne Bestätigung"), "Ungeprüfter Titel", "Testgenerator", "Pop", 2000);
        var unknown = RampFileStore.Read(unreviewed, CancellationToken.None);
        Check(RampFileStore.Apply(unknown, RampFileStore.Automatic(unknown, new("estimated", 500, 2000, 2000, 960)), CancellationToken.None)
            && !Cleaner.Read(unreviewed).MetadataReviewed,
            "Eine Ramp erzeugt ohne vorhandene Bestätigung keinen falschen Prüfstand");
    }
}
