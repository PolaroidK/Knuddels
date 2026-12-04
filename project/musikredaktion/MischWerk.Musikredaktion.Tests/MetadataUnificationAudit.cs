using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using Aufbereitung;

internal static partial class Program
{
    static async Task MetadataUnificationAuditAsync()
    {
        foreach (var (left, right) in new[] { ("Rock-Pop", "pop rock"), ("Hip Hop", "hip-hop"), ("disco", "Disco"), ("pop music", "Pop"), ("Synth-Pop", "synthpop"),
            ("contemporary R&B", "R&amp;B"), ("RnB/Swing", "R&B"), ("rhythm and blues", "R&B"), ("Drum n Bass", "drum and bass"), ("eurodance", "Euro-Dance") })
            Check(GenreNames.Key(left) == GenreNames.Key(right) && GenreNames.Display(left) == GenreNames.Display(right), $"Ein Genre, eine Schreibweise: {left} = {right}");
        Check(GenreNames.Display("Rock-Pop") == "Pop-Rock" && GenreNames.Display("hip hop") == "Hip-Hop" && GenreNames.Display("melodic death metal") == "Melodic Death Metal"
            && GenreNames.Display("Cloud Rap") == "Cloud Rap" && GenreNames.Display("IDM") == "IDM" && GenreNames.Key("Pop") != GenreNames.Key("Pop-Rock")
            && GenreNames.Key("Ballad") == "" && GenreNames.Key("Funk / Soul") == "" && GenreNames.Display("ebm") == "EBM" && GenreNames.Display("Hardcore Hip Hop") == "Hardcore Hip-Hop" && GenreNames.IsBroad("pop") && !GenreNames.IsBroad("Schlager"),
            "Unbekannte Genres bleiben offen, Stimmungs- und Formangaben zählen nicht als Genre");
        foreach (string genre in GenreEnrichment.SuggestedGenres.Concat(GenreEnrichment.SubgenresByGenre.Values.SelectMany(value => value)).Where(value => value != "Contemporary R&B"))
            Check(GenreNames.Display(genre) == genre, $"Vorschlag bleibt unverändert: {genre}");

        SongEvidence Evidence(string[] m, string[] w, string[] d, string[]? hints = null) => new() { Found = true, MusicBrainz = m, Wikidata = w, Discogs = d, ArtistHints = hints ?? [] };
        using (var contract = JsonDocument.Parse(File.ReadAllText(Path.Combine(TestPaths.AreaRoot, "../contracts/genre-groups.examples.json"))))
            foreach (var group in contract.RootElement.GetProperty("groups").EnumerateObject())
                foreach (var genre in group.Value.EnumerateArray())
                    Check(GenreNames.MainGroup(genre.GetString()) == group.Name, $"Hauptgruppe: {genre.GetString()} gehört zu {(group.Name.Length == 0 ? "keiner" : group.Name)}");
        FieldDecision Decide(string[] own, SongEvidence evidence, bool other = false) => MetadataConsensus.Genre(own, evidence, other);
        Check(Decide(["Pop"], Evidence(["pop", "schlager"], ["schlager music"], ["Pop", "Schlager"])).Value == "Schlager", "Mehrere Quellen bestimmen das genaue Genre");
        Check(Decide(["Pop"], Evidence(["soft rock", "pop rock"], ["pop rock", "soft rock"], ["Pop Rock", "Soft Rock"], ["soft rock"])).Value == "Soft Rock"
            && Decide(["Pop"], Evidence(["downtempo", "r&b"], ["contemporary R&B"], ["Downtempo"])).Value == "R&B", "Ein Gleichstand wird nach Interpret und Gewicht entschieden; vage Klangangaben treten zurück");
        Check(Decide(["Pop"], Evidence([], [], ["Europop"], ["pop"])).Value == "Europop" && Decide(["Pop"], Evidence([], [], ["Gabber"], ["pop"])).Value == "Pop",
            "Eine einzelne Quelle zählt nur, wenn sie zur Hauptgruppe passt");
        Check(Decide(["Schlager"], Evidence(["europop"], [], [])).Value == "Schlager" && Decide(["Schlager"], Evidence(["europop"], ["europop"], [])).Value == "Europop"
            && Decide(["Pop"], Evidence(["house"], ["house"], []), true).Value == "Pop", "Genaues bleibt gegenüber einer Einzelquelle; ein Remix behält sein Genre");
        Check(Decide(["pop", "pop rock", "rock", "teen pop"], Evidence(["pop rock"], [], ["Pop Rock"])).Value == "Pop-Rock" && Decide(["pop", "schlager"], Evidence([], [], [])).Value == "Schlager"
            && Decide([], Evidence([], [], [], ["reggae"])).Value == "Reggae" && Decide(["Pop"], Evidence(["rock", "pop"], ["rock music"], ["Rock"])) is { Value: "Rock" },
            "Aus Genrelisten und fehlenden Genres wird genau ein Genre");

        Check(Decide(["Pop"], Evidence(["electronic", "house", "pop"], [], ["House", "Pop"], ["pop", "dance-pop", "electro"])).Value == "Pop"
            && Decide(["Pop"], Evidence(["trance", "pop rock"], [], ["Trance", "Pop Rock"], ["rock", "pop"])).Value == "Pop-Rock"
            && Decide(["Pop"], Evidence(["techno", "industrial"], ["industrial metal"], ["Techno", "Industrial"], ["neue deutsche härte", "industrial metal"])).Value != "Techno",
            "Ein Clubmix verleiht einem Pop- oder Rocktitel kein Tanzgenre");
        Check(Decide(["Pop"], Evidence(["trance", "electronic"], [], ["Trance"], ["eurodance", "dance", "trance"])).Value == "Trance"
            && Decide(["Pop"], Evidence(["electronic"], ["electro house"], ["Electro House"], ["pop", "r&b"])).Value == "Electro House"
            && Decide(["Pop"], Evidence(["euro house"], [], ["Euro House"])).Value == "Euro House"
            && Decide(["Dance"], Evidence(["house"], [], ["House"], ["pop"])).Value == "House",
            "Passende Interpreten, das Stück selbst, rein tanzbare Belege und ein bisheriges Tanzgenre erlauben es weiterhin");

        string work = Path.Combine(_root, "Angleichung"), music = Path.Combine(work, "Musik"); Directory.CreateDirectory(music);
        string dump = Path.Combine(work, "masters.xml.gz"), target = Path.Combine(work, "auszug.bin");
        using (var gzip = new GZipStream(File.Create(dump), CompressionLevel.Fastest))
            gzip.Write(Encoding.UTF8.GetBytes("""
                <masters><master id="1"><artists><artist><id>1</id><name>Ini Kamoze (2)</name></artist></artists><genres><genre>Reggae</genre></genres><styles><style>Dancehall</style></styles><title>Here Comes The Hotstepper</title><videos><video><title>Falscher Titel</title></video></videos></master>
                <master id="2"><artists><artist><name>Doppel &amp; Seite</name></artist></artists><genres><genre>Pop</genre></genres><title>Erste / Zweite</title></master></masters>
                """));
        Check(DiscogsIndex.Build(dump, target, "Prüfstand") > 2 && DiscogsIndex.TryLoad(target) is { Source: "Prüfstand" } loaded
            && loaded.Genres("Here Comes the Hotstepper (Remix)", "Ini Kamoze").Order().SequenceEqual(new[] { "Dancehall", "Reggae" })
            && loaded.Contains("Zweite", "Doppel & Seite") && !loaded.Contains("Falscher Titel", "Ini Kamoze") && !loaded.Contains("Erste", "Andere")
            && DiscogsIndex.TryLoad(dump) is null, "Der Discogs-Auszug liefert nur passende Titel und weist fremde Dateien ab");
        string packed = Path.Combine(work, "auszug.pack"), unpacked = Path.Combine(work, "entpackt.bin");
        DiscogsIndex.Pack(target, packed); DiscogsIndex.Unpack(packed, unpacked);
        bool rejected = false; try { DiscogsIndex.Unpack(dump, Path.Combine(work, "fremd.bin")); } catch (Exception error) when (error is InvalidDataException or InvalidOperationException or IOException or OverflowException) { rejected = true; }
        Check(AtomicFileStore.Hash(target) == AtomicFileStore.Hash(unpacked) && rejected, "Der komprimierte Auszug entpackt bytegleich; fremde Dateien werden abgewiesen");
        var discogs = DiscogsIndex.TryLoad(target);
        Check(MetadataConsensus.Title("Here Comes the Hotspepper", "Ini Kamoze", new() { Titles = ["Here Comes the Hotstepper"] }, discogs) is { Confirmed: true, Value: "Here Comes the Hotstepper" }
            && !MetadataConsensus.Title("Die Macht in mir", "Zeraphine", new() { Titles = ["Die Macht in dir"] }, discogs).Confirmed
            && !MetadataConsensus.Title("Coco Jambo", "Mr. President", new() { Titles = ["Coco Jambo", "Coco Jamboo"] }, discogs).Confirmed
            && !MetadataConsensus.NearTitle("Love Me", "Love You") && MetadataConsensus.NearTitle("The Jocker", "The Joker"),
            "Schreibfehler werden nur mit zweiter Quelle und ohne belegten eigenen Wortlaut berichtigt");
        Check(MetadataConsensus.Title("Viva La Vida", "Coldplay", new() { Titles = ["Viva la Vida", "Viva la Vida"], WikidataTitles = ["Viva la Vida"] }, null) is { Confirmed: true, Value: "Viva la Vida" }
            && MetadataConsensus.Artist("Oli.P", "", new() { ArtistName = "Oli. P", WikidataArtists = ["Oli. P"] }, null) is { Confirmed: true, Value: "Oli. P" }
            && !MetadataConsensus.Artist("Oli.P", "", new() { ArtistName = "Oli. P" }, null).Confirmed && !MetadataConsensus.Artist("Anna", "", new() { ArtistName = "Berta", WikidataArtists = ["Berta"] }, null).Confirmed,
            "Groß- und Kleinschreibung sowie Interpreten brauchen zwei gleichlautende Quellen");

        Check(MetadataConsensus.Artist("Ini Kamose", "Here Comes the Hotstepper", new() { NearArtists = ["Ini Kamoze"] }, discogs) is { Confirmed: true, Value: "Ini Kamoze" }
            && !MetadataConsensus.Artist("Ini Kamose", "Anderes Lied", new() { NearArtists = ["Ini Kamoze"] }, discogs).Confirmed
            && !MetadataConsensus.Artist("Ini Kamose", "Here Comes the Hotstepper", new() { NearArtists = ["Ini Kamoze", "Ini Kamosa"] }, discogs).Confirmed
            && MetadataConsensus.NearName("Cascada", "Cascda") && !MetadataConsensus.NearName("Anna", "Hanna") && !MetadataConsensus.NearName("Falco", "Falco"),
            "Ein verschriebener Interpret wird nur mit zweiter Quelle und eindeutig berichtigt");
        await SongResearchAuditAsync(discogs);
        await AutomaticUnificationAuditAsync(work);
        await NumericGenreAuditAsync(work);
        await GenreRecheckAuditAsync(work);

        string Add(string name, string title, string artist, string[] genres)
        {
            string file = AudioCopy(AudioFixture, music, name);
            using var tags = TagLib.File.Create(file); tags.Tag.Title = title; tags.Tag.Performers = [artist]; tags.Tag.Genres = genres; tags.Save();
            return file;
        }
        string first = Add("A", "Lied (radio edit)", "Anna", ["Pop"]), second = Add("B", "Anderes", "Berta", ["rock-pop"]), third = Add("C", "Drittes", "Carla", ["Pop"]);
        string firstAudio = Mp3Tags.AudioHash(first); string untouched = AtomicFileStore.Hash(third);
        var calls = 0;
        Task<SongEvidence[]> Research(IReadOnlyList<Track> tracks, CancellationToken token)
        {
            calls += tracks.Count;
            return Task.FromResult(tracks.Select(track => track.Title switch { "Lied" => Evidence(["schlager"], ["schlager"], []), "Drittes" => Evidence([], [], []) with { Found = false }, _ => Evidence([], [], []) }).ToArray());
        }
        using (var run = new MetadataUnification(music, work, "Prüfung", Research, discogs))
        {
            var before = new[] { first, second, third }.Select(AtomicFileStore.Hash).ToArray();
            run.Start([first, second, third]);
            for (int i = 0; i < 400 && run.Running; i++) await Task.Delay(25);
            var rows = run.Entries.ToDictionary(entry => entry.Artist);
            using (var unknown = new MetadataUnification(music, work, "Unbekannt", (tracks, _) => Task.FromResult(tracks.Select(_ => new SongEvidence()).ToArray()), null))
            {
                unknown.Start([second]);
                for (int i = 0; i < 400 && unknown.Running; i++) await Task.Delay(25);
                Check(unknown.Entries.Single().Reason.Contains("In keiner Quelle gefunden"), "Auch ein bestätigter Titel gilt ohne jede Quelle nicht still als richtig geschrieben");
            }
            Check(calls == 3 && new[] { first, second, third }.Select(AtomicFileStore.Hash).SequenceEqual(before), "Die Suche verändert keine Musikdatei");
            Check(rows["Anna"] is { Status: UnificationEntry.Proposal, NewTitle: "Lied", NewGenre: "Schlager" } && rows["Berta"] is { Status: UnificationEntry.Proposal, NewGenre: "Pop-Rock" }
                && rows["Carla"] is { Status: UnificationEntry.Review, NewGenre: "Pop" }, "Vorschläge, offene Schreibweisen und regelbasierte Änderungen sind getrennt");
            Check(MetadataUnification.Table(run.Entries).Contains("\"Lied (radio edit)\";\"Lied\";\"Pop\";\"Schlager\"", StringComparison.Ordinal)
                && MetadataUnification.Table([new("x.mp3", Title: "=1+1")]).Contains("\"'=1+1\"", StringComparison.Ordinal), "Die Vorher-/Nachher-Liste enthält beide Stände und keine Formeln");
            var result = await run.Apply([rows["Anna"].RelativePath, rows["Carla"].RelativePath]);
            var applied = run.Entries.Single(entry => entry.Artist == "Anna");
            string moved = Path.Combine(music, applied.RelativePath);
            using (var tags = TagLib.File.Create(moved))
                Check(result is { Applied: 1, Skipped: 1 } && applied.Status == UnificationEntry.Applied && tags.Tag.Title == "Lied" && tags.Tag.Genres.SequenceEqual(["Schlager"]) && Mp3Tags.AudioHash(moved) == firstAudio,
                    "Nur der ausgewählte bestätigte Vorschlag wird geschrieben; die Tonspur bleibt gleich");
            Check(AtomicFileStore.Hash(third) == untouched, "Ein Prüfpunkt wird ohne eigene Entscheidung nie geschrieben");
            run.Edit(rows["Carla"].RelativePath, "Drittes", "Carla", "House");
            Check(run.Entries.Single(entry => entry.Artist == "Carla").Status == UnificationEntry.Proposal && (await run.Apply([rows["Carla"].RelativePath])).Applied == 1,
                "Eine eigene Auswahl lässt sich übernehmen");
        }
        using (var again = new MetadataUnification(music, work, "Prüfung", Research, discogs))
        {
            string berta = again.Entries.Single(entry => entry.Artist == "Berta").RelativePath;
            using (var tags = TagLib.File.Create(Path.Combine(music, berta))) { tags.Tag.Comment = "Zwischenzeitlich geändert"; tags.Save(); }
            Check((await again.Apply([berta])).Applied == 0 && again.Entries.Single(entry => entry.Artist == "Berta").Status == UnificationEntry.Waiting,
                "Der gespeicherte Stand bleibt erhalten; eine geänderte Datei wird nicht überschrieben");
            string house = Path.Combine(music, again.Entries.Single(entry => entry.Artist == "Carla").RelativePath);
            again.Start(Directory.GetFiles(music, "*.mp3", SearchOption.AllDirectories));
            for (int i = 0; i < 400 && again.Running; i++) await Task.Delay(25);
            Check(Cleaner.Read(house).GenreSource == "Manuell" && calls == 4, "Bereits geprüfte Titel werden nicht erneut abgefragt, eine eigene Auswahl wird als solche gespeichert");
            using var fresh = new MetadataUnification(music, work, "Ohne Vorrang", (tracks, _) => Task.FromResult(tracks.Select(_ => Evidence(["deep house"], ["deep house"], [])).ToArray()), null);
            fresh.Start([house]);
            for (int i = 0; i < 400 && fresh.Running; i++) await Task.Delay(25);
            Check(fresh.Entries.Single() is { Status: UnificationEntry.Proposal, NewGenre: "Deep House" },
                "Frühere Handangaben verhindern keinen Vorschlag");
        }
    }

    // ID3v2.4 mit mehreren Genres: Das eine neue Genre steht in der alten Nummernliste.
    static async Task NumericGenreAuditAsync(string work)
    {
        string music = Path.Combine(work, "Nummern"); Directory.CreateDirectory(music);
        string Add(string name, string title, params string[] genres)
        {
            string file = AudioCopy(AudioFixture, music, name);
            using var tags = TagLib.File.Create(file); ((TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, true)).Version = 4;
            tags.Tag.Title = title; tags.Tag.Performers = ["Nummer"]; tags.Tag.Genres = genres; tags.Save();
            return file;
        }
        async Task<MetadataUnification> Search(string scope, string[] genres, params string[] files)
        {
            var run = new MetadataUnification(music, work, scope, (tracks, _) => Task.FromResult(tracks.Select(_ => new SongEvidence
                { Found = true, MusicBrainz = genres, Wikidata = genres }).ToArray()), null);
            run.Start(files); for (int i = 0; i < 400 && run.Running; i++) await Task.Delay(25);
            return run;
        }
        foreach (string genre in new[] { "House", "Pop", "Punk", "Trance", "Classic Rock", "Alternative Rock", "New Wave", "R&B" })
        {
            string file = Add("Nummer " + genre.Replace("&", ""), "Titel " + genre, "electronic", "dance", "vocal trip"), audio = Mp3Tags.AudioHash(file);
            using var run = await Search("Nummer " + genre, [genre], file);
            run.Edit(run.Entries.Single().RelativePath, run.Entries.Single().NewTitle, "Nummer", genre);
            var result = await run.Apply(run.Entries.Select(entry => entry.RelativePath));
            string path = Path.Combine(music, run.Entries.Single().RelativePath);
            Check(result.Applied == 1 && result.Error is null && Cleaner.Read(path).Genre == genre && Mp3Tags.AudioHash(path) == audio
                && File.ReadAllBytes(path).AsSpan().IndexOf(Encoding.UTF8.GetBytes(genre)) >= 0, $"ID3v2.4 speichert {genre} als Klartext: {result.Error}");
        }
        string numbered = Add("Altbestand", "Altbestand", "Dream Pop");
        TagLib.Id3v2.Tag.UseNumericGenres = true;
        try { using var tags = TagLib.File.Create(numbered); tags.Tag.Genres = ["House"]; tags.Save(); }
        finally { TagLib.Id3v2.Tag.UseNumericGenres = false; }
        using (var tags = TagLib.File.Create(numbered))
            Check(GenreTagCodec.Read(tags, numbered).SequenceEqual(["House"]), "Vorhandene Genrenummern in ID3v2.4 werden als Name gelesen");

        // Ein Wert, der sich nach dem Schreiben nicht bestätigen lässt, darf auch den Dateinamen nicht ändern.
        string failing = Add("Fehlschlag", "Fehlschlag", "Dream Pop"), hash = AtomicFileStore.Hash(failing);
        using var failed = await Search("Fehlschlag", ["house"], failing);
        failed.Edit(failed.Entries.Single().RelativePath, "Neuer Titel", "Nummer", "House");
        var problem = await failed.Apply(failed.Entries.Select(entry => entry.RelativePath));
        Check(problem.Applied == 0 && File.Exists(failing) && AtomicFileStore.Hash(failing) == hash && problem.Error?.Contains("Tags konnten nicht") == true,
            $"Ein gescheiterter Schreibvorgang nennt den Grund und lässt Datei und Namen unverändert: {problem.Error}");
    }

    // Frühere fragliche Tanzgenres werden einmalig neu geprüft, aber nur ausdrücklich geschrieben.
    static async Task GenreRecheckAuditAsync(string work)
    {
        string music = Path.Combine(work, "Nachprüfung"); Directory.CreateDirectory(music);
        string Add(string name, string genre)
        {
            string file = AudioCopy(AudioFixture, music, name);
            using var tags = TagLib.File.Create(file); tags.Tag.Title = name; tags.Tag.Performers = [name]; tags.Tag.Genres = [genre]; tags.Save();
            return Path.GetRelativePath(music, file);
        }
        string pop = Add("Popstar", "House"), club = Add("Klub", "House"), own = Add("Eigen", "House"), offen = Add("Offen", "Pop"), fremd = Add("Fremd", "Schlager");
        string root = Path.GetFullPath(music), name = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes("Nachprüfung\n" + root.ToUpperInvariant())))[..24];
        UnificationEntry Old(string path, string title, string status, string reason = "Genre: MusicBrainz + Discogs") =>
            new(path, status, "X", title, title, "Pop", title, title, "House", reason);
        File.WriteAllText(Path.Combine(work, "Angleichung-" + name + ".json"), JsonSerializer.Serialize(new { Schema = 1, Root = root, Paused = false, Automatic = true,
            Entries = new[] { Old(pop, "Popstar", UnificationEntry.Applied), Old(club, "Klub", UnificationEntry.Applied), Old(own, "Eigen", UnificationEntry.Applied, "Von dir angepasst"),
                Old(offen, "Offen", UnificationEntry.Proposal), Old(fremd, "Fremd", UnificationEntry.Applied) } }));
        Task<SongEvidence[]> Research(IReadOnlyList<Track> tracks, CancellationToken token) => Task.FromResult(tracks.Select(track => new SongEvidence
            { Found = true, MusicBrainz = ["house", "pop"], Discogs = ["House", "Pop"], ArtistHints = track.Title == "Klub" ? ["house", "edm"] : ["pop"] }).ToArray());
        string[] paths = [pop, club, own, offen, fremd];
        var before = paths.Select(path => AtomicFileStore.Hash(Path.Combine(music, path))).ToArray();
        using (var run = new MetadataUnification(music, work, "Nachprüfung", Research, null))
        {
            Check(run.Entries.Count(entry => entry.Status == UnificationEntry.Waiting) == 4, "Nur fragliche frühere Tanzgenres werden neu geprüft");
            run.Start(paths.Select(path => Path.Combine(music, path))); for (int i = 0; i < 400 && run.Running; i++) await Task.Delay(25);
            UnificationEntry Row(string path) => run.Entries.Single(entry => entry.RelativePath == path);
            Check(Row(pop) is { Status: UnificationEntry.Proposal, Genre: "House", NewGenre: "Pop" } && Row(club) is { Status: UnificationEntry.Applied, Genre: "Pop", NewGenre: "House", Recheck: "" }
                && Row(own).Status == UnificationEntry.Applied && Row(offen).Status == UnificationEntry.Unchanged && Row(fremd) is { NewGenre: "Schlager" },
                "Die Nachprüfung schlägt das ursprüngliche Genre vor; Passendes, Eigenes und inzwischen Geändertes bleibt");
            Check(paths.Select(path => AtomicFileStore.Hash(Path.Combine(music, path))).SequenceEqual(before), "Die Nachprüfung schreibt trotz Automatik nichts von selbst");
            Check((await run.Apply([pop])).Applied == 1 && run.Entries.Single(entry => entry.Title == "Popstar") is { Status: UnificationEntry.Applied, Recheck: "" }, "Die Korrektur lässt sich ausdrücklich übernehmen");
        }
        using (var again = new MetadataUnification(music, work, "Nachprüfung", Research, null))
            Check(again.Entries.All(entry => entry.Status != UnificationEntry.Waiting), "Die Nachprüfung läuft nur einmal");
    }

    static async Task AutomaticUnificationAuditAsync(string work)
    {
        string music = Path.Combine(work, "Automatisch"); Directory.CreateDirectory(music);
        string Add(string name, string title, string artist)
        {
            string file = AudioCopy(AudioFixture, music, name);
            using var tags = TagLib.File.Create(file); tags.Tag.Title = title; tags.Tag.Performers = [artist]; tags.Tag.Genres = ["Pop"]; tags.Save();
            return file;
        }
        async Task Finish(MetadataUnification run) { for (int i = 0; i < 400 && run.Running; i++) await Task.Delay(25); }
        Task<SongEvidence[]> Research(IReadOnlyList<Track> tracks, CancellationToken token) => Task.FromResult(tracks.Select(track => track.Artist == "Unsicher"
            ? new SongEvidence() : new SongEvidence { Found = true, MusicBrainz = ["schlager"], Wikidata = ["schlager"] }).ToArray());
        string first = Add("Eins", "Erstes", "Sicher"), second = Add("Zwei", "Zweites", "Unsicher");
        var reviewed = Cleaner.Read(first); Recognition.Analyze(reviewed, FileOrder.Automatic);
        reviewed.MetadataReviewed = true; ProcessingCache.Current.Remember(ProcessingStamp.From(reviewed, reviewed.OriginalHash, reviewed.GainAlreadyApplied));
        using (var run = new MetadataUnification(music, work, "Automatik", Research, null))
        {
            run.Start([first, second]); await Finish(run);
            Check(!run.Automatic && run.Entries.Count(entry => entry.Status == UnificationEntry.Proposal) == 1, "Vor der ersten Freigabe wird nichts geschrieben");
            string chosen = run.Entries.Single(entry => entry.Status == UnificationEntry.Proposal).RelativePath;
            Check((await run.Apply([chosen])).Applied == 1, "Die erste Übernahme erfolgt ausdrücklich");
            run.Automatic = true;
            Check(Cleaner.Read(Path.Combine(music, run.Entries.Single(entry => entry.Artist == "Sicher").RelativePath)).MetadataReviewed,
                "Ein bestätigter Titel bleibt nach der Angleichung bestätigt und kommt nicht zurück in die Aufbereitung");
        }
        using (var run = new MetadataUnification(music, work, "Automatik", Research, null))
        {
            string third = Add("Drei", "Drittes", "Neu"), fourth = Add("Vier", "Viertes", "Unsicher");
            string untouched = AtomicFileStore.Hash(fourth);
            run.Resume(Directory.GetFiles(music, "*.mp3", SearchOption.AllDirectories)); await Finish(run);
            Check(run.Automatic && Cleaner.Read(third).Genre == "Schlager" && run.Entries.Single(entry => entry.Artist == "Neu").Status == UnificationEntry.Applied
                && AtomicFileStore.Hash(fourth) == untouched && run.Entries.Count(entry => entry.Status == UnificationEntry.Review) == 2,
                "Nach der Freigabe werden neue sichere Änderungen selbst übernommen; Unsicheres bleibt unangetastet zur Prüfung");
            run.SetPaused(true);
        }
        using (var run = new MetadataUnification(music, work, "Automatik", Research, null))
        {
            run.Resume(Directory.GetFiles(music, "*.mp3", SearchOption.AllDirectories));
            Check(run.UserPaused && !run.Running, "Eine eigene Pause übersteht den Neustart");
        }
    }

    static async Task SongResearchAuditAsync(DiscogsIndex? discogs)
    {
        const string group = "22222222-2222-2222-2222-222222222222", artist = "33333333-3333-3333-3333-333333333333";
        var paths = new List<string>(); int refusals = 0;
        object Person(string id, string name) => new { name, artist = new { id, name } };
        var brainz = new Handler(request =>
        {
            string path = request.RequestUri!.AbsolutePath; paths.Add(path);
            if (path.Contains("genre/all")) return Task.FromResult(new HttpResponseMessage { Content = new StringContent("dancehall\nreggae fusion\nreggae\npop\nrock\njazz\nsoul\nfunk\nhouse\ntechno\n") });
            if (path.Contains("release-group")) return Task.FromResult(Json(new Dictionary<string, object> { ["release-groups"] = new object[] {
                new Dictionary<string, object> { ["id"] = group, ["title"] = "Here Comes the Hotstepper / Andere Seite", ["artist-credit"] = new[] { Person(artist, "Ini Kamoze") },
                    ["tags"] = new[] { new { name = "reggae fusion", count = 2 }, new { name = "dancehall", count = 5 }, new { name = "gute laune", count = 9 }, new { name = "jazz", count = 0 } } },
                new Dictionary<string, object> { ["id"] = "55555555-5555-5555-5555-555555555555", ["title"] = "Here Comes the Hotstepper", ["secondary-types"] = new[] { "Compilation" },
                    ["artist-credit"] = new[] { Person(artist, "Ini Kamoze") }, ["tags"] = new[] { new { name = "rock", count = 1 } } },
                new Dictionary<string, object> { ["id"] = "66666666-6666-6666-6666-666666666666", ["title"] = "Here Comes the Hotstepper", ["artist-credit"] = new[] { Person("77777777-7777-7777-7777-777777777777", "Fremd") },
                    ["tags"] = new[] { new { name = "pop", count = 1 } } } } }));
            if (path.Contains("artist/")) return Task.FromResult(Json(new { artists = new[] { new { id = artist, name = "Ini Kamoze", tags = new[] { new { name = "reggae", count = 1 } } } } }));
            return Task.FromResult(Json(new { recordings = new object[] {
                new Dictionary<string, object> { ["id"] = "88888888-8888-8888-8888-888888888888", ["title"] = "Albumstück", ["length"] = 200000, ["artist-credit"] = new[] { Person(artist, "Ini Kamoze") }, ["tags"] = new[] { new { name = "soul", count = 1 } } },
                new Dictionary<string, object> { ["id"] = "99999999-9999-9999-9999-999999999999", ["title"] = "Albumstück (Live)", ["length"] = 200000, ["artist-credit"] = new[] { Person(artist, "Ini Kamoze") }, ["tags"] = new[] { new { name = "funk", count = 1 } } } } }));
        });
        var wiki = new Handler(async request =>
        {
            // Eine kurze Ablehnung unter Last darf das Bündel nicht verwerfen.
            if (refusals++ == 0)
            {
                var refused = new HttpResponseMessage(System.Net.HttpStatusCode.TooManyRequests); refused.Headers.RetryAfter = new(TimeSpan.FromSeconds(1)); return refused;
            }
            string query = Uri.UnescapeDataString((await request.Content!.ReadAsStringAsync()).Replace('+', ' '));
            object Cell(string value) => new { value };
            object[] rows = query.Contains("wdt:P175") ? [new { m = Cell(artist), l = Cell("Here Comes the Hotstepper"), gl = Cell("dancehall") }]
                : query.Contains("wdt:P434") ? [new { m = Cell(artist), l = Cell("Ini Kamoze"), gl = Cell("reggae") }] : [new { m = Cell(group), l = Cell("Here Comes the Hotstepper"), gl = Cell("reggae fusion") }];
            return Json(new { results = new { bindings = rows } });
        });
        using var research = new SongResearch(new MusicBrainz(brainz), new Wikidata(wiki), discogs);
        Track Song(string title, string name, double seconds) => new() { Title = title, OriginalTitle = title, Artist = name, Seconds = seconds };
        var found = await research.Research([Song("Here Comes the Hotstepper", "Ini Kamoze", 241), Song("Albumstück", "Ini Kamoze", 200), Song("Unbekannt", "Niemand", 100)], CancellationToken.None);
        Check(found[0].MusicBrainz.SequenceEqual(["dancehall", "reggae fusion"]) && found[0].Wikidata.Order().SequenceEqual(["dancehall", "reggae fusion"]) && found[0].Discogs.Contains("Dancehall")
            && found[0].ArtistHints.SequenceEqual(["reggae"]) && found[0].ArtistName == "Ini Kamoze" && found[0].Found,
            "Nur passende Veröffentlichung, Interpret und Wikidata-Eintrag liefern Belege; Fremde, Sammlungen und freie Schlagworte nicht");
        Check(found[1].MusicBrainz.SequenceEqual(["soul"]) && !found[2].Found && paths.Count(path => path.Contains("release-group")) == 1 && refusals == 4,
            "Ein Bündel braucht eine gemeinsame Suche; Albumtitel folgen als Aufnahme, Live-Fassungen zählen nicht, kurze Ablehnungen werden wiederholt");
        Check(MetadataConsensus.Genre(["Reggae"], found[0], false).Value == "Dancehall", "Die drei Quellen ergeben gemeinsam das genaue Genre");
        Check(DiscogsIndex.ArtistKeys("The Beastie Boys").Intersect(DiscogsIndex.ArtistKeys("Beastie Boys")).Any() && !DiscogsIndex.ArtistKeys("Them").Contains("m"), "Ein vorangestelltes The trennt keinen Interpreten");
    }
}
