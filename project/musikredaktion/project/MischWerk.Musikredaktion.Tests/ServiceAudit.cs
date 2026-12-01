using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Aufbereitung;
using Aufbereitung.Audio;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    private static string TestAudio(string folder, string title, string artist, string? genre = "House", uint year = 1995, string? name = null)
    {
        Directory.CreateDirectory(folder);
        var path = Path.Combine(folder, name ?? title + ".mp3");
        var frame = new byte[417]; frame[0] = 0xff; frame[1] = 0xfb; frame[2] = 0x90;
        using (var stream = File.Create(path)) for (var i = 0; i < 200; i++) stream.Write(frame);
        using var tags = TagLib.File.Create(path);
        tags.GetTag(TagLib.TagTypes.Id3v2, true);
        tags.Tag.Title = title; tags.Tag.Performers = [artist]; tags.Tag.Genres = genre is null ? [] : [genre]; tags.Tag.Year = year;
        tags.Save();
        return path;
    }

    private static async Task ThrowsAsync<T>(Func<Task> action, string description) where T : Exception
    {
        try { await action(); }
        catch (T) { Check(true, description); return; }
        throw new Exception("Erwarteter Fehler fehlt: " + description);
    }

    private static string Sha(string path) => Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(path))).ToLowerInvariant();

    private static async Task FullServiceAuditAsync()
    {
        var backend = new PreviewBackend();
        backend.SetMusicAccess("editor", true, true, true, owner: true);
        var profile = Path.Combine(_root, "Dienstetest");
        using var editor = backend.Repository("editor", Path.Combine(profile, "Redaktion"));
        using var requester = backend.Repository("requester", Path.Combine(profile, "Empfängerprofil"));
        using var identity = backend.Identity(Path.Combine(profile, "Anmeldung"));
        await ThrowsAsync<InvalidOperationException>(() => identity.SignInAsync("redaktion@example.invalid", "falsch"), "Falsches Passwort wird verständlich abgewiesen");
        var signedIn = await identity.SignInAsync("redaktion@example.invalid", "vorschau");
        Check(signedIn.Profile.Role == UserRole.Editor, "Anmeldung übernimmt die zentrale Inhaberbindung");
        Check((await identity.RestoreSessionAsync())?.Session.UserId == "editor", "Anmeldung überlebt einen vollständigen Sitzungsneustart");
        await identity.SendPasswordResetEmailAsync("wunsch@example.invalid");
        Check(backend.PasswordResetLocales.TryPeek(out var locale) && locale == "de", "Passwort-zurücksetzen sendet eine deutsche Anfrage");
        string library = Path.Combine(profile, "Bibliothek"), autoDj = Path.Combine(profile, "AutoDJ");
        Directory.CreateDirectory(autoDj);
        string source = TestAudio(library, "Neuer Titel", "Testinterpret");
        File.Copy(source, Path.Combine(autoDj, "Kopie.mp3"));
        var scanner = new MusicLibraryScanner();
        Check((await scanner.ScanAsync(library, autoDj)) is { Complete: true, Tracks: [{ Location: StorageLocation.MusicLibraryAndAutoDj }] },
            "Der lesende Scanner fasst identische Bibliotheks-/AutoDJ-Titel zusammen");
        string duplicate = Path.Combine(library, "doppelt.mp3"); File.Copy(source, duplicate);
        Check(!(await scanner.ScanAsync(library, null)).Complete, "Doppelte Dateien machen den Scan unvollständig"); File.Delete(duplicate);
        string noTags = TestAudio(library, "", "", null, 0, "ohne-tags.mp3");
        Check((await scanner.ScanAsync(library, null)) is { Complete: false, UntaggedFiles: 1 }, "Der lesende Scanner erfindet keine fehlenden Titelangaben"); File.Delete(noTags);
        Check(!(await scanner.ScanAsync(Path.Combine(profile, "fehlt"), null)).Complete, "Ein nicht erreichbarer Ordner bleibt ein unvollständiger Scan");
        var published = await editor.SynchronizeMusicAsync(library);
        Check(published.Uploaded == 1 && published.Warnings.Count == 0, "Der tatsächliche gemeinsame Publisher überträgt die synthetische MP3");
        string destination = Path.Combine(profile, "Empfänger"); Directory.CreateDirectory(destination);
        string privateFile = Path.Combine(destination, Path.GetFileName(source)); File.WriteAllText(privateFile, "Eigene Datei bleibt erhalten");
        var received = await requester.SynchronizeMusicAsync(destination);
        Check(received.Downloaded == 1 && received.Warnings.Count == 1 && File.ReadAllText(privateFile) == "Eigene Datei bleibt erhalten"
            && Directory.GetFiles(destination, "*.mp3").Any(path => path != privateFile && Sha(path) == Sha(source)),
            "Ein gleichnamiger beschädigter privater Bestand bleibt erhalten; die gemeinsame Datei erhält einen freien Namen");
        backend.CorruptDownloads = true;
        string broken = Path.Combine(profile, "Defekter-Download");
        var failed = await requester.SynchronizeMusicAsync(broken);
        Check(failed.Downloaded == 0 && failed.Warnings.Any(message => message.Contains("Prüfsumme")) && Directory.GetFiles(broken, "*.mp3").Length == 0
            && Directory.GetFiles(broken, "*.mischwerk-tmp", SearchOption.AllDirectories).Length == 0,
            "Eine falsche Downloadprüfsumme wird vor Austausch erkannt und hinterlässt keine temporäre MP3");
        backend.CorruptDownloads = false;
        using (var cancellation = new CancellationTokenSource())
        {
            cancellation.Cancel();
            await ThrowsAsync<OperationCanceledException>(() => requester.SynchronizeMusicAsync(library, cancellation.Token), "Abbruch stoppt den tatsächlichen gemeinsamen Abgleich");
        }
        string persistedPath = Path.Combine(profile, "Ordner.json");
        new MusicFolderSettings(library, autoDj, []) { PersistencePath = persistedPath, MusicFolderPath = library }.Save();
        var reloaded = JsonSerializer.Deserialize<MusicFolderSettings>(File.ReadAllText(persistedPath));
        Check(reloaded?.MusicDirectory == library && reloaded.MusicLibraryPath is null && reloaded.AutoDjPath is null,
            "Der gemeinsame Musikordner erhält den gewählten Pfad ohne alte getrennte Ablagen");
        Check(backend.Requests.All(request => !request.Contains("radio-mischwerk")), "Simulierte Dienste verwenden kein persönliches Firebase-Projekt");
        await AudioPipelineAuditAsync(profile);
    }

    private static async Task AudioPipelineAuditAsync(string profile)
    {
        var fixture = AudioFixture;
        var audioFolder = Path.Combine(profile, "Audiobereinigung"); Directory.CreateDirectory(audioFolder);
        var original = Path.Combine(audioFolder, "vorher.mp3"); File.Copy(fixture, original);
        using (var tags = TagLib.File.Create(original))
        {
            tags.GetTag(TagLib.TagTypes.Id3v2, true);
            tags.Tag.Title = "Testton"; tags.Tag.Performers = ["Testgenerator"]; tags.Tag.Genres = ["House"]; tags.Tag.Year = 1995;
            tags.Tag.Album = "Vorhandenes Album"; tags.Tag.Comment = "Vorhandener Kommentar";
            tags.Tag.Pictures = [new TagLib.Picture(new TagLib.ByteVector(new byte[70000])) { MimeType = "image/png", Type = TagLib.PictureType.FrontCover }];
            TagLib.Id3v2.UserTextInformationFrame.Get((TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, true), "FREMDES_FELD", true).Text = ["Unverändert"];
            tags.Save();
        }
        var sourceHash = Sha(fixture);
        var track = Cleaner.Read(original, requireGain: true, requireRename: true);
        Recognition.Analyze(track, FileOrder.Automatic);
        var before = Path.Combine(audioFolder, "Vergleich.bin"); File.Copy(original, before);
        await Cleaner.ApplyAsync(track, new CleaningBatch(), true, new GainSettings(), CancellationToken.None);
        Check(track.Completed && track.Outcome is { Tags.Successful: true, Gain.Successful: true, Rename.Successful: true }, "Reale MP3-Testtonkopie wird mit Tags, Gain und Umbenennung vollständig bereinigt");
        using (var tags = TagLib.File.Create(track.Path))
            Check(tags.Tag.Title == "Testton" && tags.Tag.Year == 1995 && tags.Tag.Genres.SequenceEqual(["House"])
                && tags.Tag.Album == "Vorhandenes Album" && tags.Tag.Comment == "Vorhandener Kommentar" && tags.Tag.Pictures.Single().Data.Count == 70000
                && TagLib.Id3v2.UserTextInformationFrame.Get((TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, false), "FREMDES_FELD", false).Text.Single() == "Unverändert",
                "Bereinigung ändert nur die vier Zielfelder und erhält Album, Kommentar, Cover und fremde Angaben auch mit Gain");
        Mp3Frames.VerifyTransformation(before, track.Path, track.LastGainSteps);
        Check(true, "MP3-Nutzdatenprüfung bestätigt ausschließlich zulässige Gain-Änderungen ohne Neukodierung");
        Check(Sha(fixture) == sourceHash, "Der versionierte synthetische Testton bleibt unverändert");
        await WorkspaceAuditAsync(fixture, audioFolder);
        await CleanMetadataAuditAsync(fixture, audioFolder);
    }
}
