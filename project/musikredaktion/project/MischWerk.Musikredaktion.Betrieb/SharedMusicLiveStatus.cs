using System.IO;
using System.Text.Json;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    // Nur ausdrücklich aufgerufen und ausschließlich lesend. Keine Testwrites
    // oder automatischen Abgleiche im persönlichen Musikbestand ausführen.
    static async Task SharedMusicLiveStatusAsync(string id)
    {
        if (id.Length != 64 || id.Any(character => !char.IsAsciiHexDigit(character)))
            throw new ArgumentException("Eine konkrete Titelkennung wird benötigt.");
        string installed = OperatorPaths.InstalledProgram;
        var options = FirebaseOptions.LoadForApplication(FirebaseOptions.LocalConfigPath, installed)
            ?? throw new InvalidOperationException("Keine bestehende Client-Verbindung vorhanden.");
        if (options.ProjectId != "radio-mischwerk") throw new InvalidOperationException("Unerwartetes Firebase-Ziel.");
        using var identity = new FirebaseIdentityClient(options);
        var restored = await identity.RestoreSessionAsync() ?? throw new InvalidOperationException("Keine bestehende Anmeldung vorhanden.");
        using var repository = new FirebaseMusicRepository(options, restored.Session);
        using var stop = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var rights = await repository.ReadSharedMusicAccessAsync(stop.Token);
        var document = await repository.ReadCatalogDocumentAsync(id, stop.Token) ?? throw new InvalidOperationException("Der ausgewählte Titel fehlt im Katalog.");
        var entry = FirestoreMusicCodec.ParseCatalogEntry(document)!;
        string root = MusicFolderSettings.Load().MusicDirectory;
        string state = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MischWerk", "Musikredaktion");
        var manifest = await SharedMusicManifest.LoadAsync(root, state, MusicFileAccess.SafeSharedPath, stop.Token);
        var known = manifest.Previous[id];
        string file = MusicFileAccess.SafeSharedPath(root, known.RelativePath);
        var local = RampFileStore.Read(file, stop.Token);
        Console.WriteLine(JsonSerializer.Serialize(new
        {
            MetadataAllowed = rights.Metadata, AudioAllowed = rights.Audio, PublishAllowed = rights.Publish,
            LocalRampMs = local.Ramp?.RampMs, LocalRampRevision = local.Ramp?.Revision,
            SharedRampMs = entry.Ramp?.RampMs, SharedRampRevision = entry.Ramp?.Revision,
            ManifestRampRevision = known.RampRevision, known.PrivateRamp, known.PrivateMetadata, known.PrivateAudio,
            RampInSync = local.Ramp == entry.Ramp && known.RampRevision == entry.Ramp?.Revision && !known.PrivateRamp
        }));
    }
}
