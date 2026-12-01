using System.IO;
using System.Text.Json;
using Aufbereitung;

internal static partial class Program
{
    static void AudioCandidateAudit()
    {
        static Recording Candidate(string title, string artist, double duration, double score = .95) =>
            new(title, artist, duration, Guid.NewGuid().ToString(), 0) { Source = "AcoustID", AudioScore = score };
        var track = new Track { Title = "21 Gnus", Artist = "Green Day", Seconds = 326 };
        var first = Candidate("The Garden (Official Music Video)", "Guns N’ Roses", 326, .99);
        var right = Candidate("21 Guns", "Green Day", 321.6);
        var selection = AudioCandidateMatching.Select(track, [first, right, Candidate("21 Guns", "Green Day", 321.373)]);
        Check(selection?.Id == right.Id && selection.AudioRecordingAmbiguous && AutomaticRecognition.ApplyVerifiedSpelling(track, selection)
            && track.Title == "21 Guns", "Hoher falscher Klangtreffer verliert gegen passende Namen, Buchstabendreher und Dauer; Aufnahme bleibt mehrdeutig");
        var miley = new Track { Title = "7 Thigns", Artist = "Miley Cyrus", Seconds = 218.13 };
        Check(AudioCandidateMatching.Select(miley, [Candidate("7 Things", "Miley Cyrus", 220)]) is { } found
            && AutomaticRecognition.ApplyVerifiedSpelling(miley, found) && miley.Title == "7 Things",
            "Klanggestützter Nachweis korrigiert auch einen Buchstabendreher im kurzen Titel");
        Check(AudioCandidateMatching.Select(new Track { Title = "Music", Artist = "John Miles", Seconds = 350 },
            [Candidate("Music (long version)", "John Miles", 350), Candidate("Music", "John Miles", 478)]) is null,
            "Falsche Fassung und unpassende Dauer bleiben trotz identischem Grundtitel ausgeschlossen");
        Check(AudioCandidateMatching.Select(new Track { Seconds = 200 }, [Candidate("Titel A", "Interpret A", 200), Candidate("Titel B", "Interpret B", 200)]) is null,
            "Ein namenloser Titel mit widersprüchlichen Klangzuordnungen wird nicht willkürlich benannt");
        var year = new Track { Title = "21 Guns", Artist = "Green Day", Seconds = 326 };
        ReleaseYearMetadata.ApplyOnline(year, selection! with { ReleaseDate = "2009", ReleaseDateSource = "MusicBrainz" }, new());
        Check(year.ReleaseYear is null, "Mehrdeutige Aufnahmeidentität liefert keine unbelegte Jahreszahl");
        year.ReleaseYear = 2080; year.ReleaseYearConfirmed = true; year.ReleaseYearSource = YearSource.Mp3Tag;
        Check(ReleaseYearMetadata.WritableYear(year) is null, "Ein zukünftiges ungeprüftes MP3-Jahr gilt nicht als belegtes Veröffentlichungsjahr");
        year.ReleaseYearSource = YearSource.Manual;
        Check(ReleaseYearMetadata.WritableYear(year) == 2080, "Eine ausdrücklich manuelle Jahresangabe bleibt geschützt");
        RadioTitleAudit((title, artist, duration, score) => Candidate(title, artist, duration, score));
    }

    static void RadioTitleAudit(Func<string, string, double, double, Recording> candidate)
    {
        foreach (var (from, to) in new[]
        {
            ("Verdammt, ich lieb dich (German New Version)", "Verdammt, ich lieb dich"), ("Pyromania (New Single!)", "Pyromania"),
            ("Tough Enough [Radio Edit]", "Tough Enough"), ("Zeitreise (Demoversion)", "Zeitreise"), ("Last Christmas (Christmas Promo)", "Last Christmas"),
            ("All Good Things (Come to an End) (radio edit)", "All Good Things (Come to an End)"), ("Troy (kurz)", "Troy"),
            ("Tsunami (Original Mix)", "Tsunami"), ("Never Stop That Feeling (Video Cut)", "Never Stop That Feeling"), ("Faded (Unreleased single)", "Faded"),
            ("Titel - Radio Edit", "Titel"), ("Titel (2011 Remastered Version)", "Titel"),
            ("Prayer in C (Robin Schulz radio edit)", "Prayer in C (Robin Schulz Edit)"), ("Geiles Leben (Madizin single mix)", "Geiles Leben (Madizin Mix)"),
            ("A Little Less Conversation (JXL radio edit remix)", "A Little Less Conversation (JXL Remix)"), ("Missing (Todd Terry remix)", "Missing (Todd Terry Remix)"),
            ("A Night Like This [Dorian White Remix]", "A Night Like This (Dorian White Remix)"), ("Thank You [Not So Bad]", "Thank You (Not So Bad)"),
            ("Clothes Off (Nanana) (Phil Praise club edit)", "Clothes Off (Nanana) (Phil Praise Club Edit)"), ("Alles (unplugged)", "Alles (Unplugged)"),
            ("Hey Ya! (radio mix) [club mix]", "Hey Ya! (Club Mix)"), ("The In‐Between (piano solo)", "The In-Between (Piano Solo)"),
            ("Boombastic (Hot Shot )", "Boombastic (Hot Shot)"), ("I’m Good (Blue)", "I'm Good (Blue)"), ("Perfect Life (Madizin mix)", "Perfect Life (Madizin Mix)"),
            ("Play with Fire (aus Sing meinen Song, Vol. 10)", "Play with Fire"), ("Vater unser (Synchronstimme: Robert De Niro)", "Vater unser"),
            ("Euphoria (ESC Sweden)", "Euphoria"), ("Titel (Akustik Version)", "Titel (Akustik)"),
        }) Check(Recognition.TitleForOutput(from) == to, $"Technische Angabe entfällt: {from}");
        foreach (string title in new[]
        {
            "Blue (Da Ba Dee)", "Missing (Todd Terry Remix)", "S&M (Remix)", "Alles (Unplugged)", "Up! (Green Version)", "From Paris to Berlin", "Breaking Free (from Me)",
            "Hamburger Berg (Cover)", "Runaway (U & I)", "Robin (Live)", "(Feels Like) Heaven", "One Day (Vandaag)", "Nobody (Club Mix)",
            "Walking in Memphis (Akustik)", "Radio Edit", "(Radio Edit)", "Titel - Demo", "U Got 2 Let the Music", "Single Ladies (Put a Ring on It)",
        }) Check(Recognition.TitleForOutput(title) == title, $"Titelbestandteil oder eigene Fassung bleibt: {title}");

        Check(Recognition.ArtistForOutput("Gigi D’Agostino") == "Gigi D'Agostino" && Recognition.ArtistForOutput("blink‐182") == "blink-182"
            && Recognition.ArtistForOutput("A Feat. B") == "A feat. B" && Recognition.ArtistForOutput("Bernd ft. Ute") == "Bernd feat. Ute",
            "Apostroph, Bindestrich und Gastangabe haben genau eine Schreibweise");
        string Credit(string shown, string main)
        {
            using var json = JsonDocument.Parse(JsonSerializer.Serialize(new { recordings = new[] { new Dictionary<string, object>
                { ["id"] = "a", ["title"] = "T", ["artist-credit"] = new[] { new { name = shown, artist = new { name = main } } } } } }));
            return MusicBrainz.Parse(json.RootElement)[0].Artist;
        }
        Check(Credit("ZAYN", "Zayn") == "Zayn" && Credit("Snoop Lion", "Snoop Dogg") == "Snoop Lion" && Credit("Mike & the Mechanics", "Mike + The Mechanics") == "Mike & the Mechanics",
            "Reine Schreibweisen folgen dem Hauptnamen, echte andere Künstlernamen bleiben");
        var number = new Track { OriginalTitle = "Nummer 1", Title = "Nummer 1", Artist = "Interpret", Seconds = 200 };
        Check(AutomaticRecognition.ApplyVerifiedSpelling(number, candidate("Nummer Eins", "Interpret", 200, .95)) && number.Title == "Nummer Eins"
            && !MetadataMatching.SameTitle("One", "Eins") && !MetadataMatching.SameTitle("Live 4 Music", "Live for Music"),
            "Eine belegte ausgeschriebene Zahl ersetzt die Ziffer; Sprachen und gewollte Ziffern bleiben getrennt");
        var labelled = new Track { OriginalTitle = "Fairytale (radio edit)", Title = "Fairytale", Artist = "Interpret", Seconds = 200 };
        Check(AudioCandidateMatching.Select(labelled, [candidate("Fairytale (radio edit)", "Interpret", 200, .95)]) is not null
            && AudioCandidateMatching.Select(labelled, [candidate("Fairytale", "Interpret", 200, .95)]) is null,
            "Der gekürzte Titel bleibt seiner bisherigen Fassung zugeordnet und übernimmt keine andere Aufnahme");
        var spelling = new Track { OriginalTitle = "I Wanna Danse (Who Loves Me)", Title = "I Wanna Dance", Artist = "Interpret", Seconds = 200 };
        Check(!AutomaticRecognition.ApplyVerifiedSpelling(spelling, candidate("I Wanna Dance (who loves me)", "Interpret", 200, .95))
            && spelling.Title == "I Wanna Dance", "Ein Treffer ergänzt keinen Klammerzusatz am vorhandenen Titel");
        var verified = candidate("Zeitreise (Demoversion)", "Interpret", 200, .95);
        var demo = new Track { OriginalTitle = "Zeitreise (Demoversion)", Title = "Zeitreise", Artist = "Interpret", Seconds = 200 };
        Check(!AutomaticRecognition.ApplyVerifiedSpelling(demo, verified) && demo.Title == "Zeitreise",
            "Ein bestätigter Treffer trägt die entfernte Ausgabeangabe nicht wieder ein");
    }
}
