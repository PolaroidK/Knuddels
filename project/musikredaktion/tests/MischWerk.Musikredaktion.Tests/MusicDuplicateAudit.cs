using System.IO;
using Aufbereitung;
using Aufbereitung.Audio;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task MusicDuplicateAuditAsync()
    {
        string saved = AppPaths.DataRoot;
        string root = Path.Combine(_root, "Dubletten nach Aufbereitung"), music = Path.Combine(root, "Musik"), profile = Path.Combine(root, "Profil");
        var backend = new PreviewBackend(); backend.SetMusicAccess("editor", true, true, true, owner: true);
        try
        {
            AppPaths.UseDataRoot(Path.Combine(profile, "Aufbereitung"));
            string canonical = AudioCopy(AudioFixture, music, "Vorhandener Titel");
            using (var tags = TagLib.File.Create(canonical))
            { tags.Tag.Title = "Bestätigter Titel"; tags.Tag.Performers = ["Testgenerator"]; tags.Tag.Genres = ["House"]; tags.Tag.Year = 1995; tags.Save(); }
            var track = Cleaner.Read(canonical); track.MetadataReviewed = true;
            ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, true));
            using var repository = backend.Repository("editor", profile);
            var initial = await repository.SynchronizeMusicAsync(music, verifyContent: false);
            string id = initial.Catalog.Single().DocumentId, objectPath = initial.Catalog.Single().DownloadObjectPath, originalHash = Sha(canonical);
            long uploaded = backend.UploadedAudioBytes;

            string duplicate = Path.Combine(music, "Neue Kopie.mp3"); File.Copy(canonical, duplicate);
            var exact = await repository.SynchronizeMusicAsync(music, verifyContent: false);
            Check(exact.DuplicatesRemoved == 1 && !File.Exists(duplicate) && Sha(canonical) == originalHash
                && exact.Catalog.Single().DocumentId == id && backend.UploadedAudioBytes == uploaded,
                "Eine neu hineinkopierte bytegleiche MP3 kommt in den Papierkorb, ohne neue Cloudkennung oder Änderung am bestätigten Original");

            duplicate = Path.Combine(music, "Andere Lautstärke.mp3"); File.Copy(canonical, duplicate);
            Mp3Frames.Visit(duplicate, 1, true);
            Check(Sha(duplicate) != originalHash && Mp3Frames.Visit(duplicate).PayloadHash == Mp3Frames.Visit(canonical).PayloadHash,
                "Der Dublettentest besitzt tatsächlich andere Gainbits bei identischen übrigen MPEG-Nutzdaten");
            var gained = await repository.SynchronizeMusicAsync(music, verifyContent: false);
            Check(gained.DuplicatesRemoved == 1 && gained.Uploaded == 0 && gained.Warnings.Count == 0
                && !File.Exists(duplicate) && backend.UploadedAudioBytes == uploaded && Sha(canonical) == originalHash,
                "Eine nur durch Gain abweichende neue Fassung wird vor dem Upload sicher ausgesondert");

            duplicate = Path.Combine(music, "Zuerst falsche Angaben.mp3"); File.Copy(canonical, duplicate);
            using (var tags = TagLib.File.Create(duplicate)) { tags.Tag.Title = "Noch nicht richtig erkannt"; tags.Save(); }
            Mp3Frames.Visit(duplicate, 2, true);
            var early = await repository.SynchronizeMusicAsync(music, verifyContent: false);
            var extra = early.Catalog.Single(entry => entry.DocumentId != id);
            Check(early.Uploaded == 1 && early.Catalog.Count == 2 && File.Exists(duplicate),
                "Eine vor der Aufbereitung noch nicht sicher zugeordnete Fassung wird nicht anhand eines bloßen Klangverdachts gelöscht");
            using (var tags = TagLib.File.Create(duplicate)) { tags.Tag.Title = "Bestätigter Titel"; tags.Save(); }
            var corrected = Cleaner.Read(duplicate); corrected.MetadataReviewed = true;
            ProcessingCache.Current.Remember(ProcessingStamp.From(corrected, corrected.OriginalHash, true));
            var final = await repository.SynchronizeMusicAsync(music, verifyContent: false);
            Check(final.DuplicatesRemoved == 1 && final.Removed == 1 && final.Warnings.Count == 0 && !File.Exists(duplicate)
                && final.Catalog.Single().DocumentId == id && backend.Objects.ContainsKey(objectPath)
                && !backend.Objects.ContainsKey(extra.DownloadObjectPath),
                "Die erst nach der Bereinigung eindeutige Dublette verschwindet lokal und aus Cloud-Katalog/Storage, während die führende Kennung bestehen bleibt");
            Check(backend.Documents["musikredaktion_catalog/" + extra.DocumentId].GetProperty("fields").GetProperty("removed").GetProperty("booleanValue").GetBoolean()
                && Sha(canonical) == originalHash && Cleaner.Read(canonical).MetadataReviewed,
                "Ein geschützter Löschvermerk sperrt alte Dublettenkopien; bestätigtes Original und Gainstand bleiben erhalten");

            string other = Path.Combine(music, "Andere Audiofassung.mp3"); File.Copy(canonical, other);
            using (var file = File.Open(other, FileMode.Open, FileAccess.ReadWrite))
            { var bounds = Mp3Frames.AudioBounds(file); file.Position = bounds.End - 1; int value = file.ReadByte(); file.Position--; file.WriteByte((byte)(value ^ 1)); }
            var different = await repository.SynchronizeMusicAsync(music, verifyContent: false);
            Check(different.DuplicatesRemoved == 0 && different.Uploaded == 1 && File.Exists(other),
                "Gleiche Titelangaben bei abweichenden Audionutzdaten werden als eigene Fassung erhalten");

            // Eigenständiger Bestand ohne gleichnamige Gegenfassung der vorherigen Probe.
            File.Delete(other);
            await repository.SynchronizeMusicAsync(music, verifyContent: false);
            duplicate = Path.Combine(music, "Eigene manuelle Angaben.mp3"); File.Copy(canonical, duplicate);
            using (var tags = TagLib.File.Create(duplicate)) { tags.Tag.Genres = ["Dream Pop"]; tags.Save(); }
            string manualHash = Sha(duplicate);
            var manual = await repository.SynchronizeMusicAsync(music, verifyContent: false);
            Check(manual.DuplicatesRemoved == 0 && manual.DuplicateCandidates == 1 && manual.Warnings.Count == 0
                && File.Exists(duplicate) && Sha(duplicate) == manualHash,
                "Abweichende manuelle Angaben werden zur Prüfung erhalten und verursachen keine technische Wiederholungsschleife");
            File.Delete(duplicate);

            duplicate = Path.Combine(music, "Gleichzeitig bearbeitete Kopie.mp3"); File.Copy(canonical, duplicate);
            using (var tags = TagLib.File.Create(duplicate)) { tags.Tag.Title = "Zunächst andere Angaben"; tags.Save(); }
            Mp3Frames.Visit(duplicate, 3, true);
            var beforeRace = await repository.SynchronizeMusicAsync(music, verifyContent: false);
            string extraId = beforeRace.Catalog.Single(entry => entry.DocumentId != id).DocumentId;
            using (var tags = TagLib.File.Create(duplicate)) { tags.Tag.Title = "Bestätigter Titel"; tags.Save(); }
            var extraTrack = Cleaner.Read(duplicate); extraTrack.MetadataReviewed = true;
            ProcessingCache.Current.Remember(ProcessingStamp.From(extraTrack, extraTrack.OriginalHash, true));
            string keepHash = Sha(duplicate), extraDocument = "musikredaktion_catalog/" + extraId;
            backend.BeforeCatalogWrite = () => backend.Put(extraDocument, backend.Documents[extraDocument].GetProperty("fields"));
            var raced = await repository.SynchronizeMusicAsync(music, verifyContent: false);
            Check(raced.DuplicatesRemoved == 0 && raced.Warnings.Count == 1 && File.Exists(duplicate) && Sha(duplicate) == keepHash
                && !backend.Documents[extraDocument].GetProperty("fields").GetProperty("removed").GetProperty("booleanValue").GetBoolean(),
                "Eine gleichzeitig geänderte Cloudfassung verhindert die Dublettenlöschung und erhält ihre lokale Datei");

            string replicaRoot = Path.Combine(root, "Anderes Konto"), replicaProfile = Path.Combine(root, "Anderes Profil");
            AppPaths.UseDataRoot(Path.Combine(replicaProfile, "Aufbereitung"));
            backend.SetMusicAccess("future", true, true, true);
            using var replica = backend.Repository("future", replicaProfile);
            await replica.SynchronizeMusicAsync(replicaRoot, verifyContent: false);
            string sharedCopy = Path.Combine(replicaRoot, initial.Catalog.Single().DownloadFileName);
            string incoming = Path.Combine(replicaRoot, "Neue fremde Kopie.mp3"); File.Copy(sharedCopy, incoming);
            using (var tags = TagLib.File.Create(incoming)) { tags.Tag.Title = "Neue fremde Rohangabe"; tags.Save(); }
            Mp3Frames.Visit(incoming, 4, true);
            var foreignInitial = await replica.SynchronizeMusicAsync(replicaRoot, verifyContent: false);
            string foreignId = foreignInitial.Catalog.Single(entry => entry.Title == "Neue fremde Rohangabe").DocumentId;
            using (var tags = TagLib.File.Create(incoming)) { tags.Tag.Title = "Bestätigter Titel"; tags.Save(); }
            var foreignTrack = Cleaner.Read(incoming); foreignTrack.MetadataReviewed = true;
            ProcessingCache.Current.Remember(ProcessingStamp.From(foreignTrack, foreignTrack.OriginalHash, true));
            var foreign = await replica.SynchronizeMusicAsync(replicaRoot, verifyContent: false);
            Check(foreign.DuplicatesRemoved == 0 && foreign.Removed == 0 && foreign.DuplicateCandidates > 0 && File.Exists(incoming)
                && !backend.Documents["musikredaktion_catalog/" + foreignId].GetProperty("fields").GetProperty("removed").GetProperty("booleanValue").GetBoolean(),
                "Die Dublettenerkennung verschafft einem gewöhnlichen Arbeitskonto keine gemeinsame Löschbefugnis");
            using var stop = new CancellationTokenSource(); stop.Cancel();
            await ThrowsAsync<OperationCanceledException>(() => replica.SynchronizeMusicAsync(replicaRoot, ct: stop.Token, verifyContent: false),
                "Ein abgebrochener Dublettenabgleich startet keine verspätete Löschung");
            Check(File.Exists(incoming) && Sha(canonical) == originalHash,
                "Abbruch und fremde Rechte erhalten zusätzliche Datei und bestätigtes Original");
        }
        finally { AppPaths.UseDataRoot(saved); }
    }
}
