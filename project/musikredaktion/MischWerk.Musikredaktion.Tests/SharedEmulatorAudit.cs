using System.IO;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;
using Aufbereitung;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    // Ausschließlich Testtransport: bekannte Produktionshosts werden auf vier explizite Loopbackdienste abgebildet.
    sealed class MusicEmulatorTransport(JsonElement connection) : HttpMessageHandler
    {
        readonly HttpClient local = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromMinutes(3) };
        internal long UploadedBytes, DownloadedBytes;
        internal Func<Task>? BeforeWriter;
        internal Func<Task>? AfterUpload;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var uri = request.RequestUri!;
            if (uri.AbsolutePath.EndsWith("/syncSharedMusic", StringComparison.Ordinal) && BeforeWriter is { } before)
            { BeforeWriter = null; await before(); }
            string host = uri.Host switch
            {
                "firestore.googleapis.com" => connection.GetProperty("hosts").GetProperty("firestore").GetString()!,
                "firebasestorage.googleapis.com" => connection.GetProperty("hosts").GetProperty("storage").GetString()!,
                _ when uri.Host.EndsWith(".cloudfunctions.net", StringComparison.Ordinal) => connection.GetProperty("hosts").GetProperty("functions").GetString()!,
                _ => throw new InvalidOperationException("Der Integrationstest erlaubt ausschließlich die vereinbarten Loopbackziele.")
            };
            string path = uri.Host.EndsWith(".cloudfunctions.net", StringComparison.Ordinal)
                ? "/" + connection.GetProperty("projectId").GetString() + "/europe-west3" + uri.PathAndQuery : uri.PathAndQuery;
            using var forwarded = new HttpRequestMessage(request.Method, "http://" + host + path);
            foreach (var header in request.Headers) forwarded.Headers.TryAddWithoutValidation(header.Key, header.Value);
            if (request.Content is not null)
            {
                byte[] bytes = await request.Content.ReadAsByteArrayAsync(ct);
                forwarded.Content = new ByteArrayContent(bytes);
                foreach (var header in request.Content.Headers) forwarded.Content.Headers.TryAddWithoutValidation(header.Key, header.Value);
                if (request.Headers.TryGetValues("X-Goog-Upload-Command", out var command) && command.Single().Contains("upload")) UploadedBytes += bytes.Length;
            }
            var response = await local.SendAsync(forwarded, ct);
            if (response.IsSuccessStatusCode && request.Headers.TryGetValues("X-Goog-Upload-Command", out var finalized)
                && finalized.Single().Contains("finalize", StringComparison.Ordinal) && AfterUpload is { } afterUpload)
            { AfterUpload = null; await afterUpload(); }
            if (response.Headers.TryGetValues("X-Goog-Upload-URL", out var uploads))
            {
                var upload = new Uri(uploads.Single());
                if (upload.Host != "127.0.0.1" || upload.Authority != host) throw new InvalidDataException("Unerwartetes Emulator-Uploadziel.");
                response.Headers.Remove("X-Goog-Upload-URL");
                response.Headers.Add("X-Goog-Upload-URL", "https://firebasestorage.googleapis.com" + upload.PathAndQuery);
            }
            if (uri.Host == "firebasestorage.googleapis.com" && request.Method == HttpMethod.Get && uri.Query.Contains("alt=media") && response.IsSuccessStatusCode)
                DownloadedBytes += (await response.Content.ReadAsByteArrayAsync(ct)).LongLength;
            return response;
        }
        protected override void Dispose(bool disposing) { if (disposing) local.Dispose(); base.Dispose(disposing); }
    }
    static async Task SharedEmulatorAuditAsync(string[] args)
    {
        string Arg(string key) { int index = Array.IndexOf(args, key); return index >= 0 && index + 1 < args.Length ? args[index + 1] : throw new ArgumentException(key + " fehlt."); }
        using var config = JsonDocument.Parse(await File.ReadAllTextAsync(Arg("--connection")));
        var connection = config.RootElement;
        if (!connection.GetProperty("syntheticOnly").GetBoolean() || !connection.GetProperty("projectId").GetString()!.StartsWith("demo-", StringComparison.Ordinal))
            throw new InvalidDataException("Der Integrationstest benötigt ein synthetisches Demo-Projekt.");
        string root = Path.GetFullPath(Arg("--output"));
        if (!TestPaths.IsInBuild(root)) throw new ArgumentException("Integration bleibt unter build/.");
        Directory.CreateDirectory(root);
        var options = new FirebaseOptions(connection.GetProperty("apiKey").GetString()!, connection.GetProperty("projectId").GetString()!,
            connection.GetProperty("databaseId").GetString()!, connection.GetProperty("storageBucket").GetString());
        async Task<FirebaseSession> Login(string name)
        {
            var account = connection.GetProperty("accounts").EnumerateArray().Single(item => item.GetProperty("name").GetString() == name);
            var baseUri = new Uri(connection.GetProperty("authBase").GetString()!);
            if (baseUri.Host != "127.0.0.1" || baseUri.Scheme != "http") throw new InvalidDataException("Auth-Testziel ist nicht lokal.");
            using var http = new HttpClient();
            using var response = await http.PostAsJsonAsync(baseUri + "accounts:signInWithPassword?key=" + Uri.EscapeDataString(options.ApiKey),
                new { email = account.GetProperty("email").GetString(), password = account.GetProperty("password").GetString(), returnSecureToken = true });
            response.EnsureSuccessStatusCode();
            using var result = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            return new(result.RootElement.GetProperty("localId").GetString()!, result.RootElement.GetProperty("idToken").GetString()!,
                result.RootElement.GetProperty("refreshToken").GetString()!, DateTimeOffset.UtcNow.AddMinutes(50), account.GetProperty("email").GetString()!);
        }
        string saved = AppPaths.DataRoot;
        string producerFolder = Path.Combine(root, "Producer"), recipientFolder = Path.Combine(root, "Recipient");
        string producerProfile = Path.Combine(root, "ProducerProfile"), recipientProfile = Path.Combine(root, "RecipientProfile");
        var aTransport = new MusicEmulatorTransport(connection); var bTransport = new MusicEmulatorTransport(connection);
        using var producer = new FirebaseMusicRepository(options, await Login("all"), aTransport, new FirebaseSessionStore(Path.Combine(producerProfile, "session.bin")), producerProfile);
        using var recipient = new FirebaseMusicRepository(options, await Login("receiver"), bTransport, new FirebaseSessionStore(Path.Combine(recipientProfile, "session.bin")), recipientProfile);
        string manifestPath = Path.Combine(root, "studio-manifest.json"), proofPath = Path.Combine(root,
            args.Contains("--rights") ? "rights-proof.json" : args.Contains("--idle") ? "idle-proof.json" : "producer-proof.json");
        string markerRoot = TestPaths.LiveStudioRampMarkers;
        if (args.Contains("--markers")) markerRoot = Path.GetFullPath(Arg("--markers"));
        List<object> stages = [];
        void TraceSharing(object? sender, System.Runtime.ExceptionServices.FirstChanceExceptionEventArgs args)
        {
            if (args.Exception is IOException io && MusicFileAccess.IsSharingViolation(io))
                File.AppendAllText(Path.Combine(root, "sharing-diagnostic.log"), io + Environment.NewLine);
        }
        AppDomain.CurrentDomain.FirstChanceException += TraceSharing;
        async Task RequireClean(string phase, SharedMusicSyncResult result)
        {
            if (result.Warnings.Count > 0) throw new IOException(phase + ": " + string.Join(" | ", result.Warnings));
            stages.Add(new { Phase = phase, result.Uploaded, result.Downloaded, result.MetadataUpdated, Count = result.Catalog.Count });
            await File.WriteAllTextAsync(proofPath, JsonSerializer.Serialize(new { syntheticOnly = true, realAuthFirestoreStorageFunctions = true,
                client = "FirebaseMusicRepository.SynchronizeMusicAsync", stages, aTransport.UploadedBytes, bTransport.DownloadedBytes }, new JsonSerializerOptions { WriteIndented = true }));
        }
        async Task Marker(string name, string recipientFile)
        {
            string marker = Path.Combine(markerRoot, name);
            using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(20));
            while (true)
            {
                timeout.Token.ThrowIfCancellationRequested();
                try
                {
                    using var data = JsonDocument.Parse(await File.ReadAllTextAsync(marker, timeout.Token));
                    if (data.RootElement.GetProperty("recipientFile").GetString() == recipientFile && data.RootElement.GetProperty("testRunId").GetString() == manifestPath) return;
                }
                catch (Exception error) when (error is IOException or JsonException or KeyNotFoundException) { }
                await Task.Delay(500, timeout.Token);
            }
        }
        try
        {
            if (args.Contains("--open-genres"))
            {
                AppPaths.UseDataRoot(producerProfile);
                string genreTitle = "Offene Genres " + Guid.NewGuid().ToString("N")[..8];
                string genreSource = TestAudio(producerFolder, genreTitle, "Testgenerator");
                using (var tags = TagLib.File.Create(genreSource))
                { tags.Tag.Pictures = [new TagLib.Picture(new TagLib.ByteVector(new byte[70000])) { MimeType = "image/png", Type = TagLib.PictureType.FrontCover }]; tags.Save(); }
                var firstGenre = await producer.SynchronizeMusicAsync(producerFolder); await RequireClean("genre-initial-publish", firstGenre);
                string genreId = firstGenre.Catalog.Single(entry => entry.Title == genreTitle).DocumentId;
                AppPaths.UseDataRoot(recipientProfile);
                var firstReceive = await recipient.SynchronizeMusicAsync(recipientFolder); await RequireClean("genre-initial-receive", firstReceive);
                string receivedGenreFile = Path.Combine(recipientFolder, firstReceive.Catalog.Single(entry => entry.DocumentId == genreId).DownloadFileName);
                string audioBefore = SharedAudioMetadata.AudioIdentity(genreSource, CancellationToken.None)!;
                long uploadedBefore = aTransport.UploadedBytes, downloadedBefore = bTransport.DownloadedBytes;
                AppPaths.UseDataRoot(producerProfile);
                using (var tags = TagLib.File.Create(genreSource)) { tags.Tag.Genres = ["Dream Pop", "Nü Jazz / Ätherklänge"]; tags.Save(); }
                var genreSent = await producer.SynchronizeMusicAsync(producerFolder); await RequireClean("genre-publish", genreSent);
                AppPaths.UseDataRoot(recipientProfile);
                var genreReceived = await recipient.SynchronizeMusicAsync(recipientFolder); await RequireClean("genre-receive", genreReceived);
                using (var tags = TagLib.File.Create(receivedGenreFile))
                    Check(tags.Tag.Genres.SequenceEqual(["Dream Pop", "Nü Jazz / Ätherklänge"]) && tags.Tag.Pictures.Single().Data.Count == 70000
                        && SharedAudioMetadata.AudioIdentity(receivedGenreFile, CancellationToken.None) == audioBefore,
                        "Echter Zwei-Bestände-Abgleich erhält freie Mehrfachgenres einschließlich Unicode, Cover und Audiospur");
                Check(aTransport.UploadedBytes == uploadedBefore && bTransport.DownloadedBytes == downloadedBefore,
                    "Freie Genreänderungen erreichen den zweiten Bestand ohne erneute Audioübertragung");
                string stable = Sha(receivedGenreFile);
                var idleGenre = await recipient.SynchronizeMusicAsync(recipientFolder); await RequireClean("genre-idle", idleGenre);
                Check(Sha(receivedGenreFile) == stable && idleGenre.MetadataUpdated + idleGenre.Downloaded + idleGenre.Uploaded == 0,
                    "Freie Mehrfachgenres bleiben beim erneuten Abgleich bytegleich und erzeugen keine Schleife");
                return;
            }
            if (args.Contains("--rights"))
            {
                foreach (bool largeCover in new[] { false, true })
                {
                    string rightsTitle = "Rechte " + Guid.NewGuid().ToString("N")[..8];
                    AppPaths.UseDataRoot(producerProfile);
                    string rightsSource = TestAudio(producerFolder, rightsTitle, "Testgenerator");
                    if (largeCover)
                        using (var tags = TagLib.File.Create(rightsSource))
                        { tags.Tag.Pictures = [new TagLib.Picture(new TagLib.ByteVector(new byte[70000])) { MimeType = "image/png", Type = TagLib.PictureType.FrontCover }]; tags.Save(); }
                    var published = await producer.SynchronizeMusicAsync(producerFolder); await RequireClean("rights-initial-" + largeCover, published);
                    var entry = published.Catalog.Single(item => item.Title == rightsTitle);
                    string audioFolder = Path.Combine(root, "Audio-" + largeCover), audioProfile = Path.Combine(root, "AudioProfile-" + largeCover);
                    var audioTransport = new MusicEmulatorTransport(connection);
                    using var audio = new FirebaseMusicRepository(options, await Login("audio"), audioTransport,
                        new FirebaseSessionStore(Path.Combine(audioProfile, "session.bin")), audioProfile);
                    AppPaths.UseDataRoot(audioProfile);
                    await RequireClean("audio-initial-" + largeCover, await audio.SynchronizeMusicAsync(audioFolder));
                    string audioFile = Path.Combine(audioFolder, entry.DownloadFileName);
                    using (var tags = TagLib.File.Create(audioFile)) { tags.Tag.Genres = ["Funk"]; tags.Save(); }
                    using (var data = new FileStream(audioFile, FileMode.Open, FileAccess.ReadWrite))
                    { var (_, end) = Aufbereitung.Audio.Mp3Frames.AudioBounds(data); data.Position = end - 1; int value = data.ReadByte(); data.Position--; data.WriteByte((byte)(value ^ 1)); data.Flush(true); }
                    string privateFileHash = Sha(audioFile), newAudio = SharedAudioMetadata.AudioIdentity(audioFile, CancellationToken.None)!;
                    var changed = await audio.SynchronizeMusicAsync(audioFolder); await RequireClean("audio-only-" + largeCover, changed);
                    var confirmed = (await audio.LoadSharedCatalogAsync()).Single(item => item.DocumentId == entry.DocumentId);
                    Check(changed.Uploaded == 1 && Sha(audioFile) == privateFileHash && confirmed.Title == rightsTitle,
                        "Echter Audio-only-Client veröffentlicht die neue Audiospur und erhält seine privaten Tags; großes Cover=" + largeCover);
                    AppPaths.UseDataRoot(recipientProfile);
                    await RequireClean("audio-receive-" + largeCover, await recipient.SynchronizeMusicAsync(recipientFolder));
                    string receivedFile = Path.Combine(recipientFolder, confirmed.DownloadFileName);
                    using (var tags = TagLib.File.Create(receivedFile))
                        Check(tags.Tag.Genres.SequenceEqual(["House"]) && SharedAudioMetadata.AudioIdentity(receivedFile, CancellationToken.None) == newAudio
                            && (!largeCover || tags.Tag.Pictures.Single().Data.Count == 70000),
                            "Echter Empfänger erhält neue Audiospur mit ausschließlich gemeinsamen Tags und erhaltenem Cover; groß=" + largeCover);
                    long beforeUpload = audioTransport.UploadedBytes;
                    AppPaths.UseDataRoot(audioProfile);
                    var stable = await audio.SynchronizeMusicAsync(audioFolder); await RequireClean("audio-only-idle-" + largeCover, stable);
                    Check(stable.Uploaded == 0 && stable.MetadataUpdated == 0 && audioTransport.UploadedBytes == beforeUpload && Sha(audioFile) == privateFileHash,
                        "Audio-only mit privaten Tags erzeugt keinen Wiederupload; großes Cover=" + largeCover);
                }
                string metaFolder = Path.Combine(root, "Metadata"), metaProfile = Path.Combine(root, "MetadataProfile");
                var metaTransport = new MusicEmulatorTransport(connection);
                using var meta = new FirebaseMusicRepository(options, await Login("metadata"), metaTransport,
                    new FirebaseSessionStore(Path.Combine(metaProfile, "session.bin")), metaProfile);
                AppPaths.UseDataRoot(metaProfile);
                var metaInitial = await meta.SynchronizeMusicAsync(metaFolder); await RequireClean("metadata-initial", metaInitial);
                var metaEntry = metaInitial.Catalog.First(item => item.Title.StartsWith("Rechte ", StringComparison.Ordinal) && item.AudioMetadata is not null);
                string metaFile = Path.Combine(metaFolder, metaEntry.DownloadFileName);
                string metaAudioHash = SharedAudioMetadata.AudioIdentity(metaFile, CancellationToken.None)!;
                using (var tags = TagLib.File.Create(metaFile)) { tags.Tag.Title = metaEntry.Title + " berichtigt"; tags.Save(); }
                var metadataChanged = await meta.SynchronizeMusicAsync(metaFolder); await RequireClean("metadata-only", metadataChanged);
                Check(metadataChanged.Uploaded == 0 && metadataChanged.MetadataUpdated == 1 && metaTransport.UploadedBytes == 0
                    && (await meta.LoadSharedCatalogAsync()).Single(item => item.DocumentId == metaEntry.DocumentId).Title.EndsWith(" berichtigt", StringComparison.Ordinal)
                    && SharedAudioMetadata.AudioIdentity(metaFile, CancellationToken.None) == metaAudioHash,
                    "Echter Metadaten-only-Client korrigiert Angaben bei unveränderter Audiospur ohne Audio-Upload");
                var largeMetaEntry = metaInitial.Catalog.First(item => item.Title.StartsWith("Rechte ", StringComparison.Ordinal) && item.AudioMetadata is null);
                string largeMetaFile = Path.Combine(metaFolder, largeMetaEntry.DownloadFileName);
                using (var tags = TagLib.File.Create(largeMetaFile)) { tags.Tag.Title = largeMetaEntry.Title + " geprüft"; tags.Tag.Genres = ["Funk"]; tags.Tag.Year = 1988; tags.Save(); }
                var reviewedTrack = Cleaner.Read(largeMetaFile); reviewedTrack.MetadataReviewed = true;
                ProcessingCache.Current.Remember(ProcessingStamp.From(reviewedTrack, reviewedTrack.OriginalHash, false) with { CleanRevision = 0 });
                long metaUploadBefore = metaTransport.UploadedBytes;
                var largeTags = await meta.SynchronizeMusicAsync(metaFolder); await RequireClean("large-tags-publish", largeTags);
                Check(largeTags.Uploaded == 0 && largeTags.MetadataUpdated == 1 && metaTransport.UploadedBytes == metaUploadBefore
                    && largeTags.Catalog.Single(item => item.DocumentId == largeMetaEntry.DocumentId).Tags is { Revision: 1 },
                    "Echter kleiner Tagpatch verteilt vier Angaben und Bestätigung trotz großem Cover ohne Audio-Upload");
                AppPaths.UseDataRoot(recipientProfile);
                long recipientBeforeTags = bTransport.DownloadedBytes;
                await RequireClean("metadata-receive", await recipient.SynchronizeMusicAsync(recipientFolder));
                string largeRecipient = Path.Combine(recipientFolder, largeMetaEntry.DownloadFileName);
                using (var tags = TagLib.File.Create(largeRecipient))
                    Check(tags.Tag.Title == largeMetaEntry.Title + " geprüft" && tags.Tag.Genres.SequenceEqual(["Funk"]) && tags.Tag.Year == 1988
                        && tags.Tag.Pictures.Single().Data.Count == 70000 && bTransport.DownloadedBytes == recipientBeforeTags
                        && Cleaner.Read(largeRecipient).MetadataReviewed,
                        "Echter Empfänger übernimmt die vier Tagangaben und Prüfung, erhält sein70KiB-Cover und lädt keine Audiodaten");
                string largeStableHash = Sha(largeRecipient);
                AppPaths.UseDataRoot(metaProfile);
                var metaIdle = await meta.SynchronizeMusicAsync(metaFolder); await RequireClean("large-tags-producer-idle", metaIdle);
                AppPaths.UseDataRoot(recipientProfile);
                var tagsIdle = await recipient.SynchronizeMusicAsync(recipientFolder); await RequireClean("large-tags-recipient-idle", tagsIdle);
                Check(metaIdle.Uploaded + metaIdle.MetadataUpdated + tagsIdle.Uploaded + tagsIdle.Downloaded + tagsIdle.MetadataUpdated == 0
                    && Sha(largeRecipient) == largeStableHash, "Gezielte Tags und Bestätigung erzeugen auf beiden echten Clients keine Hash- oder Übertragungsschleife");
                string taggedAudioFolder = Path.Combine(root, "TaggedAudio"), taggedAudioProfile = Path.Combine(root, "TaggedAudioProfile");
                var taggedAudioTransport = new MusicEmulatorTransport(connection);
                using var taggedAudio = new FirebaseMusicRepository(options, await Login("audio"), taggedAudioTransport,
                    new FirebaseSessionStore(Path.Combine(taggedAudioProfile, "session.bin")), taggedAudioProfile);
                AppPaths.UseDataRoot(taggedAudioProfile);
                await RequireClean("tagged-audio-initial", await taggedAudio.SynchronizeMusicAsync(taggedAudioFolder));
                string taggedAudioFile = Path.Combine(taggedAudioFolder, largeMetaEntry.DownloadFileName);
                using (var tags = TagLib.File.Create(taggedAudioFile)) { tags.Tag.Genres = ["Rock"]; tags.Save(); }
                using (var data = new FileStream(taggedAudioFile, FileMode.Open, FileAccess.ReadWrite))
                { var (_, end) = Aufbereitung.Audio.Mp3Frames.AudioBounds(data); data.Position = end - 1; int value = data.ReadByte(); data.Position--; data.WriteByte((byte)(value ^ 4)); data.Flush(true); }
                string taggedPrivateHash = Sha(taggedAudioFile), taggedNewAudio = SharedAudioMetadata.AudioIdentity(taggedAudioFile, CancellationToken.None)!;
                var audioAfterTags = await taggedAudio.SynchronizeMusicAsync(taggedAudioFolder); await RequireClean("audio-after-tags", audioAfterTags);
                var reboundTags = (await taggedAudio.LoadSharedCatalogAsync()).Single(item => item.DocumentId == largeMetaEntry.DocumentId).Tags;
                Check(audioAfterTags.Uploaded == 1 && Sha(taggedAudioFile) == taggedPrivateHash && reboundTags is { Revision: 2 }
                    && reboundTags.AudioSha256 == taggedNewAudio && reboundTags.Values.Genres!.SequenceEqual(["Funk"]),
                    "Echter Audio-only-Ersatz bindet den vorhandenen gemeinsamen Tagpatch neu und erhält private Genreabweichungen");
                AppPaths.UseDataRoot(recipientProfile);
                await RequireClean("audio-after-tags-receive", await recipient.SynchronizeMusicAsync(recipientFolder));
                using (var tags = TagLib.File.Create(largeRecipient))
                    Check(tags.Tag.Genres.SequenceEqual(["Funk"]) && tags.Tag.Year == 1988 && tags.Tag.Pictures.Single().Data.Count == 70000
                        && SharedAudioMetadata.AudioIdentity(largeRecipient, CancellationToken.None) == taggedNewAudio && Cleaner.Read(largeRecipient).MetadataReviewed,
                        "Echter Empfänger verbindet neue Audiodaten wieder mit den aktuellen gemeinsamen Tags statt veralteten Storage-Tags");
                AppPaths.UseDataRoot(taggedAudioProfile);
                var taggedAudioIdle = await taggedAudio.SynchronizeMusicAsync(taggedAudioFolder); await RequireClean("audio-after-tags-idle", taggedAudioIdle);
                Check(taggedAudioIdle.Uploaded + taggedAudioIdle.MetadataUpdated == 0 && Sha(taggedAudioFile) == taggedPrivateHash,
                    "Private Tags am Audio-only-Client bleiben auch nach Wiederholung erhalten, ohne Rückschleife");
                AppPaths.UseDataRoot(recipientProfile);
                string privateAudio = Path.Combine(recipientFolder, metaEntry.DownloadFileName);
                using (var tags = TagLib.File.Create(privateAudio)) { tags.Tag.Genres = ["Rock"]; tags.Save(); }
                using (var data = new FileStream(privateAudio, FileMode.Open, FileAccess.ReadWrite))
                { var (_, end) = Aufbereitung.Audio.Mp3Frames.AudioBounds(data); data.Position = end - 1; int value = data.ReadByte(); data.Position--; data.WriteByte((byte)(value ^ 2)); data.Flush(true); }
                string privateAudioHash = Sha(privateAudio);
                var deniedAudio = await recipient.SynchronizeMusicAsync(recipientFolder); await RequireClean("private-audio", deniedAudio);
                Check(deniedAudio.Uploaded == 0 && deniedAudio.MetadataUpdated == 0 && Sha(privateAudio) == privateAudioHash
                    && (await recipient.LoadSharedCatalogAsync()).Single(item => item.DocumentId == metaEntry.DocumentId).AudioMetadata?.AudioHash == metaAudioHash,
                    "Ohne gemeinsame Audiofreigabe erhält der echte Client seine private Fassung still und verändert den gemeinsamen Stand nicht");

                string allUid = (await Login("all")).UserId;
                async Task ChangePublish(bool granted, int revision)
                {
                    using var admin = new HttpClient(); admin.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", "owner");
                    using var response = await admin.PatchAsJsonAsync(connection.GetProperty("documentsBase").GetString() + "accountPermissions/" + allUid,
                        new { fields = new { version = new { integerValue = "1" }, revision = new { integerValue = revision.ToString(System.Globalization.CultureInfo.InvariantCulture) },
                            enabled = new { booleanValue = true }, ownerProtected = new { booleanValue = false }, permissions = new { mapValue = new { fields = new
                            { musicPublish = new { booleanValue = granted }, musicMetadataEdit = new { booleanValue = true }, musicAudioEdit = new { booleanValue = true } } } } } });
                    response.EnsureSuccessStatusCode();
                }
                AppPaths.UseDataRoot(producerProfile);
                await RequireClean("before-revocation", await producer.SynchronizeMusicAsync(producerFolder));
                string pendingFile = TestAudio(producerFolder, "Entzug " + Guid.NewGuid().ToString("N")[..8], "Testgenerator");
                string pendingHash = Sha(pendingFile);
                aTransport.AfterUpload = () => ChangePublish(false, 2);
                try
                {
                    var revoked = await producer.SynchronizeMusicAsync(producerFolder); await RequireClean("mid-flight-revocation", revoked);
                    Check(revoked.Uploaded == 0 && Sha(pendingFile) == pendingHash
                        && !(await producer.LoadSharedCatalogAsync()).Any(item => item.DocumentId == pendingHash),
                        "Ein echter Rechteentzug nach Upload vor Katalogcommit bleibt still lokal und meldet keine Veröffentlichung");
                }
                finally { await ChangePublish(true, 3); }
                long stagedBytes = aTransport.UploadedBytes;
                var grantedAgain = await producer.SynchronizeMusicAsync(producerFolder); await RequireClean("grant-after-revocation", grantedAgain);
                Check(grantedAgain.Uploaded == 1 && aTransport.UploadedBytes == stagedBytes
                    && (await producer.LoadSharedCatalogAsync()).Any(item => item.DocumentId == pendingHash),
                    "Nach echter erneuter Freigabe wird die unveränderte vorbereitete Fassung serverseitig bestätigt und ohne zweiten Audio-Upload veröffentlicht");
                return;
            }
            if (args.Contains("--idle"))
            {
                var hashes = Directory.GetFiles(producerFolder, "*.mp3").Concat(Directory.GetFiles(recipientFolder, "*.mp3")).ToDictionary(path => path, Sha);
                for (int cycle = 0; cycle < 3; cycle++)
                {
                    AppPaths.UseDataRoot(producerProfile);
                    var sent = await producer.SynchronizeMusicAsync(producerFolder); await RequireClean("idle-producer-" + cycle, sent);
                    AppPaths.UseDataRoot(recipientProfile);
                    var receivedIdle = await recipient.SynchronizeMusicAsync(recipientFolder); await RequireClean("idle-recipient-" + cycle, receivedIdle);
                    Check(sent.Uploaded + sent.Downloaded + sent.MetadataUpdated + receivedIdle.Uploaded + receivedIdle.Downloaded + receivedIdle.MetadataUpdated == 0
                        && hashes.All(pair => Sha(pair.Key) == pair.Value), "Echter Ruheabgleich " + (cycle + 1) + " erhält alle Dateihashes ohne weitere Tag- oder Audioübertragung");
                }
                Check(aTransport.UploadedBytes == 0 && bTransport.DownloadedBytes == 0, "Die echte Ruhephase überträgt insgesamt null Audiodaten");
                return;
            }
            AppPaths.UseDataRoot(producerProfile);
            string source = TestAudio(producerFolder, "Ramp Integration " + Guid.NewGuid().ToString("N")[..8], "Testgenerator");
            (RampMetadata Ramp, string Proof, long Correction)? automatic = null;
            // Die gemeinsame Uhr-Fixture erlaubt den Decktest über mehrere Sekunden; keine persönliche Aufnahme.
            string title; using (var tags = TagLib.File.Create(source)) title = tags.Tag.Title!;
            if (args.Contains("--automatic-reference"))
                automatic = await PrepareAutomaticRampReferenceAsync(Arg("--automatic-reference"), source, title, Arg("--runtime"), root, producer);
            else
            {
                File.Copy(Path.Combine(AppContext.BaseDirectory, "Fixtures", "ramp-clock-2000ms.mp3"), source, true);
                using var tags = TagLib.File.Create(source); tags.Tag.Title = title; tags.Tag.Performers = ["Testgenerator"]; tags.Save();
            }
            var initial = await producer.SynchronizeMusicAsync(producerFolder); await RequireClean("initial-publish", initial);
            string id = initial.Catalog.Single(entry => entry.Title == title).DocumentId;
            AppPaths.UseDataRoot(recipientProfile);
            var received = await recipient.SynchronizeMusicAsync(recipientFolder); await RequireClean("initial-receive", received);
            string recipientFile = Path.Combine(recipientFolder, received.Catalog.Single(entry => entry.DocumentId == id).DownloadFileName);
            string audioHash = SharedAudioMetadata.AudioIdentity(source, CancellationToken.None)!;
            using var examples = JsonDocument.Parse(File.ReadAllText(TestPaths.RampExamples));
            var first = automatic?.Ramp ?? RampMetadataFormat.Parse(examples.RootElement[0].GetProperty("payload").GetRawText()) with
            { Scope = "local", CatalogId = null, AudioSha256 = audioHash, RampMs = 2039, DurationMs = 4079, AnalyzedUntilMs = 4079, Revision = 1 };
            var corrected = first with { State = "corrected", Origin = "manual", Method = "manual", ModelSha256 = null, AnalysisVersion = "manual-v1", RampMs = automatic?.Correction ?? 2100, Revision = 2 };
            async Task Manifest(string stage)
            {
                await File.WriteAllTextAsync(manifestPath, JsonSerializer.Serialize(new { schema = 1, recipientFile, testRunId = manifestPath,
                    firstRamp = JsonSerializer.Deserialize<JsonElement>(RampMetadataFormat.Serialize(first with { Scope = "shared", CatalogId = id })),
                    correctedRamp = JsonSerializer.Deserialize<JsonElement>(RampMetadataFormat.Serialize(corrected with { Scope = "shared", CatalogId = id })),
                    stage, producerProof = proofPath, analysisProof = automatic?.Proof }, new JsonSerializerOptions { WriteIndented = true }));
                Console.WriteLine("Integrationsphase: " + stage + "; Manifest: " + manifestPath);
            }
            await Manifest("initial");
            await Marker("studio-ready.json", recipientFile);
            AppPaths.UseDataRoot(producerProfile); RampTagCodec.WritePreparedCopy(source, first, audioHash);
            var publishedRamp = await producer.SynchronizeMusicAsync(producerFolder); await RequireClean("first-ramp-publish", publishedRamp);
            AppPaths.UseDataRoot(recipientProfile); var receivedRamp = await recipient.SynchronizeMusicAsync(recipientFolder); await RequireClean("first-ramp-receive", receivedRamp);
            Check(RampTagCodec.Read(recipientFile, audioHash) is { Revision: 1 } firstReceived && firstReceived.RampMs == first.RampMs, "Echter Firebase-Abgleich schreibt erste Ramp in die vorhandene Empfängerkopie");
            await Manifest("first"); await Marker("studio-first-verified.json", recipientFile);
            AppPaths.UseDataRoot(producerProfile); RampTagCodec.WritePreparedCopy(source, corrected, audioHash);
            var publishedCorrection = await producer.SynchronizeMusicAsync(producerFolder); await RequireClean("corrected-publish", publishedCorrection);
            AppPaths.UseDataRoot(recipientProfile); var receivedCorrection = await recipient.SynchronizeMusicAsync(recipientFolder); await RequireClean("corrected-receive", receivedCorrection);
            Check(RampTagCodec.Read(recipientFile, audioHash) is { Revision: 2 } correctedReceived && correctedReceived.RampMs == corrected.RampMs, "Echter Firebase-Abgleich übernimmt nachträgliche manuelle Korrektur");
            await Manifest("corrected"); await Marker("studio-corrected-verified.json", recipientFile);
            Console.WriteLine("Gemeinsamer echter Sync-/Studio-Durchlauf abgeschlossen: " + proofPath);
        }
        catch (Exception error)
        {
            if (File.Exists(manifestPath))
            {
                var failed = System.Text.Json.Nodes.JsonNode.Parse(await File.ReadAllTextAsync(manifestPath))!;
                failed["stage"] = "failed"; failed["failure"] = error.Message;
                await File.WriteAllTextAsync(manifestPath, failed.ToJsonString());
            }
            throw;
        }
        finally { AppDomain.CurrentDomain.FirstChanceException -= TraceSharing; AppPaths.UseDataRoot(saved); }
    }
}
