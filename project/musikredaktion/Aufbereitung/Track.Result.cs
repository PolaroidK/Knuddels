using System.ComponentModel;
using System.Runtime.CompilerServices;

namespace Aufbereitung;

public sealed partial class Track : INotifyPropertyChanged
{
    public bool NeedsReview => NeedsRecognitionReview || NameVerificationPending || PreserveOriginalTags || Failed;
    public bool CanPrepare => !Completed;
    public bool CanApply => !Completed;
    internal ProcessingStamp? AppliedState { get; set; }
    public bool Completed { get; set; }
    public int LastGainSteps { get; set; }
    public bool GainAlreadyApplied { get; set; }
    public ProcessingOutcome? Outcome { get; set; }
    public string[] AudioWarnings { get; set; } = [];
    public string LastFailure { get; set; } = "";
    public bool Failed { get; set; }
    public bool TransientFailure { get; set; }
    internal static bool IsTransient(Exception error) => error is not InvalidDataException &&
        error is IOException or UnauthorizedAccessException;
    internal void RecordFailure(Exception error)
    {
        TransientFailure = IsTransient(error);
        Failed = !TransientFailure && error is InvalidDataException or NotSupportedException or InvalidOperationException;
        Completed = false; LastFailure = Reason = error.Message; Refresh();
    }
    public SynchronizationContext? UiContext { get; set; }
    public string Reason { get; set; } = "";
    public string State => Recycled ? "Beschädigte Audiodatei im Papierkorb" :
        Outcome is { Storage.State: "Fehler" } ? "Speichern nicht möglich: " + Outcome.Storage.Reason :
        LastFailure.Contains("gesperrt", StringComparison.OrdinalIgnoreCase) || LastFailure.Contains("used by another process",
        StringComparison.OrdinalIgnoreCase)
        ? "Datei gesperrt – wird erneut versucht" :
        TransientFailure ? "Dateizugriff – wird erneut versucht" : Failed ? "Datei nicht lesbar" :
        Outcome is { Gain.State: "Fehler" } ? "Gain nicht möglich: " + Outcome.Gain.Reason :
        Outcome is { Tags.State: "Fehler" } ? "Tags nicht möglich: " + Outcome.Tags.Reason : Outcome is { Rename.State: "Fehler" } ?
            "Umbenennen nicht möglich" :
        MetadataReviewed ? Completed ? "Fertig" : "Geprüft · Aufbereitung offen" : NeedsRecognitionReview || PreserveOriginalTags ? "Name prüfen" : Completed
            ? NeedsMetadataReview ? "Bereinigt · " + MetadataStatus + (NameVerificationPending ? " · Namen prüfen" : "")
                : NameVerificationPending ? "Bereinigt · Namen und Fassung prüfen" : "Fertig" : "Bereit";
    public event PropertyChangedEventHandler? PropertyChanged;
    public void Changed([CallerMemberName] string? name = null)
    {
        var context = UiContext;
        if (context != null && !ReferenceEquals(SynchronizationContext.Current, context))
            TrackNotificationQueue.Enqueue(context, this, name);
        else NotifyChanged(name);
    }
    internal void NotifyChanged(string? name) => PropertyChanged?.Invoke(this, new(name));
    public void Refresh() { Changed(nameof(State)); Changed(nameof(TargetName)); Changed(nameof(SourceName)); Changed(nameof(Use)); Changed(nameof(Title));
        Changed(nameof(Artist)); Changed(nameof(Genre)); Changed(nameof(GenreSelection)); Changed(nameof(GenreDisplay));
        Changed(nameof(YearSelection)); Changed(nameof(YearDisplay)); Changed(nameof(NeedsMetadataReview));
        Changed(nameof(MetadataStatus)); Changed(nameof(DecadeDisplay)); }
}
