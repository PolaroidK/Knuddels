using System.IO;
using System.Net.Http;
using System.Text.Json;
using Aufbereitung;
using Aufbereitung.Audio;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task SharedQualityAuditAsync()
    {
        string savedRoot = AppPaths.DataRoot;
        string root = Path.Combine(_root, "Gemeinsam-geprüfte-Angaben");
        string aRoot = Path.Combine(root, "Alex"), bRoot = Path.Combine(root, "Yves"), cRoot = Path.Combine(root, "Neues-Konto");
        string aProfile = Path.Combine(root, "Profil-A"), bProfile = Path.Combine(root, "Profil-B");
        var backend = new PreviewBackend();
        backend.SetMusicAccess("editor", publish: true, metadata: true, audio: true, owner: true);
        try
        {
            AppPaths.UseDataRoot(aProfile);
            string source = TestAudio(aRoot, "Geprüfter Titel", "Testgenerator");
            using var a = backend.Repository("editor", aProfile);
            using var b = backend.Repository("requester", bProfile);
            var initial = await a.SynchronizeMusicAsync(aRoot);
            string id = initial.Catalog.Single().DocumentId, originalObject = initial.Catalog.Single().DownloadObjectPath;
            byte[] cloudAudio = backend.Objects[originalObject].ToArray();
            AppPaths.UseDataRoot(bProfile);
            await b.SynchronizeMusicAsync(bRoot);
            using var openWorkspace = new AufbereitungWorkspace(null, new MusicBrainz(new Handler(_ => throw new Exception("Online-Suche ist ausgeschaltet."))), new AppSettings { OnlineSearch = false });
            await openWorkspace.AddAsync(Directory.GetFiles(bRoot, "*.mp3"));
            AppPaths.UseDataRoot(aProfile);
            using (var workspace = new AufbereitungWorkspace(null, new MusicBrainz(new Handler(_ => throw new Exception("Online-Suche ist ausgeschaltet."))), new AppSettings { OnlineSearch = false }))
            {
                await workspace.AddAsync([source]);
                var track = workspace.Tracks.Single();
                track.GenreSelection = "Funk"; track.YearSelection = 1986;
                string beforeName = source;
                await workspace.ConfirmMetadataAsync(track); source = track.Path;
                a.RememberLocalRenames(aRoot, new Dictionary<string, string> { [beforeName] = source });
                Check(track.MetadataReviewed && track.State == "Fertig" && !track.NameVerificationPending,
                    "Angaben bestätigen übernimmt die ausgewählten Angaben und beendet den Prüfhinweis sofort");
            }
            var reload = Cleaner.Read(source, true, true);
            Recognition.Analyze(reload, FileOrder.Automatic);
            Check(reload.MetadataReviewed && !reload.NameVerificationPending && reload.Genre == "Funk" && reload.YearSelection == 1986,
                "Bestätigte Angaben überstehen erneutes Einlesen aus dem gespeicherten Bearbeitungsstand");
            long up = backend.UploadedAudioBytes, down = backend.DownloadedAudioBytes;
            var corrected = await a.SynchronizeMusicAsync(aRoot);
            Check(corrected.Catalog.Single().DocumentId == id && corrected.Catalog.Single().MetadataAuthority
                && corrected.MetadataUpdated == 1 && corrected.Uploaded == 0 && backend.UploadedAudioBytes == up
                && backend.Objects[originalObject].SequenceEqual(cloudAudio),
                "Bestätigung und Tagkorrektur behalten Kennung und Storage-Audio bytegleich; es werden null Audiodaten hochgeladen");
            AppPaths.UseDataRoot(bProfile);
            var received = await b.SynchronizeMusicAsync(bRoot);
            await openWorkspace.RefreshSharedStateAsync(Directory.GetFiles(bRoot, "*.mp3"));
            Check(openWorkspace.Tracks.Single().MetadataReviewed && openWorkspace.Tracks.Single().Genre == "Funk",
                "Ein bereits geöffnetes Aufbereitungsfenster übernimmt die bestätigten Angaben ohne Neustart oder neue Online-Suche");
            string copy = Directory.GetFiles(bRoot, "*.mp3").Single();
            openWorkspace.Tracks.Single().GenreSelection = "Rock";
            File.SetLastWriteTimeUtc(copy, DateTime.UtcNow.AddSeconds(1));
            await openWorkspace.RefreshSharedStateAsync();
            Check(openWorkspace.Tracks.Single().Genre == "Rock" && openWorkspace.Tracks.Single().Manual,
                "Eine noch nicht gespeicherte manuelle Eingabe wird durch den gemeinsamen Ansichtsabgleich nicht verworfen");
            using (var tags = TagLib.File.Create(copy))
                Check(tags.Tag.Genres.SequenceEqual(["Funk"]) && tags.Tag.Year == 1986 && Sha(copy) == Sha(source)
                    && received.Downloaded == 0 && backend.DownloadedAudioBytes == down,
                    "Zweites Konto schreibt die bestätigten Tags tatsächlich in seine MP3; null Audiodaten werden heruntergeladen");
            AppPaths.UseDataRoot(Path.Combine(root, "Profilwechsel"));
            AppPaths.UseDataRoot(bProfile);
            var reopened = Cleaner.Read(copy, true, true); Recognition.Analyze(reopened, FileOrder.Automatic);
            Check(reopened.MetadataReviewed && reopened.State.StartsWith("Geprüft") && !reopened.NameVerificationPending,
                "Auch das zweite Konto bleibt nach vollständigem Neuladen seines eigenen Profils dauerhaft geprüft");
            backend.SetMusicAccess("requester", publish: true, metadata: false, audio: false);
            using (var tags = TagLib.File.Create(copy)) { tags.Tag.Genres = ["Pop"]; tags.Tag.Year = 2020; tags.Save(); }
            string privateTagsHash = Sha(copy);
            var stale = await b.SynchronizeMusicAsync(bRoot);
            Check(stale.Catalog.Count == 1 && stale.Uploaded == 0 && Sha(copy) == privateTagsHash
                && backend.UploadedAudioBytes == up && backend.DownloadedAudioBytes == down,
                "Private Tags ohne Musikdatenfreigabe bleiben erhalten und überschreiben den gemeinsamen Stand nicht");
            using var c = backend.Repository("future", Path.Combine(root, "Profil-C"));
            AppPaths.UseDataRoot(Path.Combine(root, "Profil-C"));
            var joined = await c.SynchronizeMusicAsync(cRoot);
            string newCopy = Directory.GetFiles(cRoot, "*.mp3").Single();
            Check(joined.Downloaded == 1 && Sha(newCopy) == Sha(source) && Cleaner.Read(newCopy).MetadataReviewed,
                "Ein neues Konto erhält sofort eine MP3 mit aktuellen Tags und gemeinsamem Prüfstand statt der alten Storage-Tags");
            AppPaths.UseDataRoot(aProfile);
            // Der synthetische Transportton besitzt ausschließlich stille Frames ohne Gainwerte.
            // Ein Nutzdatenbyte wird geändert; Tags und MPEG-Köpfe bleiben identisch.
            using (var audio = new FileStream(source, FileMode.Open, FileAccess.ReadWrite))
            {
                var bounds = Mp3Frames.AudioBounds(audio); audio.Position = bounds.End - 1;
                int value = audio.ReadByte(); audio.Position--; audio.WriteByte((byte)(value ^ 1)); audio.Flush(true);
            }
            var changedAudio = await a.SynchronizeMusicAsync(aRoot);
            Check(changedAudio.Uploaded == 1 && changedAudio.Catalog.Single().DocumentId == id && backend.UploadedAudioBytes > up,
                "Eine wirklich veränderte Audiospur wird weiterhin übertragen und behält ihre Titelkennung");
            AppPaths.UseDataRoot(bProfile);
            var audioReceived = await b.SynchronizeMusicAsync(bRoot);
            Check(audioReceived.Downloaded == 0 && Sha(copy) == privateTagsHash,
                "Eine neue gemeinsame Audiofassung erhält die privat bearbeitete lokale Datei");

            AppPaths.UseDataRoot(aProfile);
            string cutSource = AudioCopy(AudioFixture, Path.Combine(aRoot, "Unterordner"), "Schnittprobe");
            var cutTrack = Cleaner.Read(cutSource); cutTrack.MetadataReviewed = true;
            ProcessingCache.Current.Remember(ProcessingStamp.From(cutTrack, cutTrack.OriginalHash, false));
            var beforeCut = await a.SynchronizeMusicAsync(aRoot);
            var cutEntry = beforeCut.Catalog.Single(item => item.Title == "Schnittprobe");
            var cutStamp = ProcessingCache.Current.Find(cutTrack.OriginalHash)!;
            AppPaths.UseDataRoot(bProfile); await b.SynchronizeMusicAsync(bRoot);
            string cutCopy = Path.Combine(bRoot, cutEntry.DownloadFileName);
            AppPaths.UseDataRoot(aProfile);
            using (var cutter = new MischWerk.MusikSchnitt.SchnittWorkspace())
            {
                await cutter.AddAsync([cutSource]);
                var clip = cutter.Tracks.Single();
                clip.SourceHash = Sha(cutSource);
                using (var readback = TagLib.File.Create(cutSource)) clip.Duration = readback.Properties.Duration.TotalSeconds;
                clip.Suggestions = [new() { Enabled = true, Start = 0, End = .2 }];
                await cutter.ExportAsync([clip], aRoot, replaceMp3Sources: true);
                await SharedAudioMetadata.RememberCutAsync(cutSource, cutStamp);
                Check(File.Exists(cutSource) && !File.Exists(Path.Combine(aRoot, "Quelle.mp3")) && Sha(cutSource) != cutEntry.EffectiveSha256,
                    "Echter MP3-Schnitt ersetzt auch im Unterordner seine Quelle und erzeugt keine zusätzliche Fassung im Hauptordner");
            }
            var afterCut = await a.SynchronizeMusicAsync(aRoot);
            var cutVersion = afterCut.Catalog.Single(item => item.DocumentId == cutEntry.DocumentId);
            Check(afterCut.Uploaded == 1 && afterCut.Catalog.Count == beforeCut.Catalog.Count
                && !backend.Objects.ContainsKey(cutEntry.DownloadObjectPath) && cutVersion.AudioMetadata?.Processing?.MetadataReviewed == true,
                "Echter Schnitt ersetzt die alte Storage-Datei unter derselben Titelkennung und behält bestätigte Tags");
            AppPaths.UseDataRoot(bProfile);
            using (var oldTags = TagLib.File.Create(cutCopy)) { oldTags.Tag.Genres = ["Pop"]; oldTags.Save(); }
            var cutReceived = await b.SynchronizeMusicAsync(bRoot);
            Check(cutReceived.Downloaded == 0 && Sha(cutCopy) != Sha(cutSource) && cutReceived.Catalog.Count == afterCut.Catalog.Count,
                "Eine neue Schnittfassung überschreibt keine privat getaggte Empfängerkopie");

            AppPaths.UseDataRoot(Path.Combine(root, "Profil-D"));
            string existingFolder = Path.Combine(root, "Bereits vorhandener Musikordner"); Directory.CreateDirectory(existingFolder);
            string oldCopy = Path.Combine(existingFolder, "Lokale alte Fassung.mp3"); File.Copy(source, oldCopy);
            using (var tags = TagLib.File.Create(oldCopy)) { tags.Tag.Genres = ["Pop"]; tags.Tag.Year = 2020; tags.Save(); }
            string occupied = Path.Combine(existingFolder, Path.GetFileName(source)); File.Copy(AudioFixture, occupied);
            using (var tags = TagLib.File.Create(occupied)) { tags.Tag.Title = "Andere eigene Aufnahme"; tags.Tag.Performers = ["Testgenerator"]; tags.Save(); }
            string occupiedHash = Sha(occupied);
            backend.SetMusicAccess("future", publish: false, metadata: false, audio: false);
            using var d = backend.Repository("future", AppPaths.DataRoot);
            var adopted = await d.SynchronizeMusicAsync(existingFolder);
            Check(adopted.Catalog.Count == afterCut.Catalog.Count + 1 && adopted.Uploaded == 0 && File.Exists(oldCopy)
                && Sha(occupied) == occupiedHash && adopted.Warnings.Count == 0,
                "Ein frisches Profil erhält vorhandene private Tags und andere Aufnahmen ohne Upload und ohne Überschreiben bei Namenskollisionen");
            string[] stableNames = Directory.GetFiles(existingFolder, "*.mp3").Order().ToArray();
            var adoptedAgain = await d.SynchronizeMusicAsync(existingFolder);
            Check(adoptedAgain.Uploaded == 0 && adoptedAgain.Downloaded == 0 && Directory.GetFiles(existingFolder, "*.mp3").Order().SequenceEqual(stableNames),
                "Ein wiederholter Abgleich behält aufgelöste Namenskollisionen ohne Datei- oder Übertragungsschleife bei");

            AppPaths.UseDataRoot(Path.Combine(root, "Genreprüfung"));
            var known = new Recording("Insomnia", "Faithless", 210, "f7777777-7777-7777-7777-777777777777", 100)
                { Genres = ["Pop"], ReleaseDate = "1995-01-01", ReleaseDateSource = "MusicBrainz" };
            int requests = 0;
            using var brainz = new MusicBrainz(new Handler(_ => { requests++; throw new Exception("Unerwartete erneute Recherche."); }));
            foreach (string genre in GenreEnrichment.SuggestedGenres.Concat(["Dream Pop", "Nü Jazz / Ätherklänge"]))
            {
                var track = new Track { Path = "Genreprüfung.mp3", Title = "Insomnia", Artist = "Faithless", Seconds = 210,
                    Genres = [genre], ConfirmedRecording = known };
                await new OnlineRecognition(brainz, new AppSettings()).Enrich(track, CancellationToken.None, new RunDiagnostics());
                Check(track.Genre == genre, $"Vorhandener Tag {genre} bleibt trotz abweichendem MusicBrainz-Genre unverändert");
            }
            var reviewed = new Track { MetadataReviewed = true, Title = "Eigener Titel", Artist = "Eigener Interpret", Genres = ["Funk"] };
            await new OnlineRecognition(brainz, new AppSettings()).Enrich(reviewed, CancellationToken.None, new RunDiagnostics(), refreshMetadata: true);
            Check(requests == 0 && reviewed.Title == "Eigener Titel" && reviewed.Genre == "Funk",
                "Eine erneute automatische Recherche öffnet manuell bestätigte Angaben nicht wieder");
            bool bad = false;
            try { SharedAudioMetadata.Parse("{\"Version\":1}"); } catch (InvalidDataException) { bad = true; }
            Check(bad, "Beschädigte gemeinsame Tagdaten werden vor einem Dateiaustausch abgewiesen");

            AppPaths.UseDataRoot(Path.Combine(root, "Altbestand-Profil"));
            string legacyRoot = Path.Combine(root, "Altbestand");
            var legacyBackend = new PreviewBackend();
            using var legacy = legacyBackend.Repository("requester", AppPaths.DataRoot);
            string oldFile = TestAudio(legacyRoot, "Altbestand", "Testgenerator");
            var legacyPublished = await legacy.SynchronizeMusicAsync(legacyRoot);
            var legacyEntry = legacyPublished.Catalog.Single();
            string documentPath = "musikredaktion_catalog/" + legacyEntry.DocumentId;
            var legacyFields = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(legacyBackend.Documents[documentPath].GetProperty("fields").GetRawText())!;
            legacyFields.Remove("audioMetadata"); legacyFields.Remove("metadataAuthority");
            legacyBackend.Put(documentPath, legacyFields);
            long legacyUploaded = legacyBackend.UploadedAudioBytes;
            using (var tags = TagLib.File.Create(oldFile)) { tags.Tag.Genres = ["Funk"]; tags.Save(); }
            var legacyChanged = await legacy.SynchronizeMusicAsync(legacyRoot);
            Check(legacyChanged.Uploaded == 0 && legacyChanged.MetadataUpdated == 1 && legacyBackend.UploadedAudioBytes == legacyUploaded
                && legacyChanged.Catalog.Single().DownloadObjectPath == legacyEntry.DownloadObjectPath,
                "Auch vorhandene Cloud-Titel ohne Audiohash übernehmen Tagänderungen ohne erneuten Datei-Upload: alte Tags und lokale Audiodaten ergeben exakt die alte Prüfsumme");
            string temporaryName = Path.Combine(legacyRoot, "Zwischenname.mp3");
            File.Move(oldFile, temporaryName); legacy.RememberLocalRenames(legacyRoot, new Dictionary<string, string> { [oldFile] = temporaryName });
            File.Move(temporaryName, oldFile); legacy.RememberLocalRenames(legacyRoot, new Dictionary<string, string> { [temporaryName] = oldFile });
            var renamedBack = await legacy.SynchronizeMusicAsync(legacyRoot);
            Check(renamedBack.Catalog.Count == 1 && renamedBack.Removed == 0 && renamedBack.Uploaded == 0,
                "Umbenennen und Zurückbenennen zwischen zwei Abgleichen behält den Titel ohne falschen Kreis oder erneuten Upload");
        }
        finally { AppPaths.UseDataRoot(savedRoot); }
    }
}
