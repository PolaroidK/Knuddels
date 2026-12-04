using System.IO;
using System.Windows;
using System.Windows.Controls;
using Aufbereitung;
using Aufbereitung.Audio;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    static void ManualMetadataWindowAudit()
    {
        string root = Path.Combine(_root, "Manuelle Tag-Eingabe");
        string path = TestAudio(root, "Manuelle Schreibweise", "Testgenerator", "dance;electro;pop", 2001);
        int lookups = 0;
        var view = new AufbereitungView
        {
            InitializeOnLoad = false,
            InitialPaths = [path],
            MusicFolderPath = root,
            WorkspaceFactory = () => new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings(),
                audioLookup: (_, _, _) => { lookups++; return Task.FromResult(new List<Recording>()); })
        };
        var window = new Window { Width = 1100, Height = 650, Content = view };
        try
        {
            ShowOffscreen(window); Complete(view.InitializeAsync());
            var workspace = (AufbereitungWorkspace)view.DataContext;
            var grid = Control<DataGrid>(view, "TracksGrid");
            Track Edit(string column, string text)
            {
                var track = workspace.Tracks.Single();
                grid.SelectedItem = track; grid.CurrentCell = new DataGridCellInfo(track,
                    grid.Columns.Single(item => Equals(item.Header, column)));
                grid.ScrollIntoView(track); grid.UpdateLayout();
                Check(grid.BeginEdit(), "Tabelleneditor für " + column + " lässt sich öffnen");
                grid.UpdateLayout();
                var editor = VisualChildren<TextBox>(grid).Single(item => item.IsVisible);
                editor.Text = text;
                return track;
            }
            foreach (string genre in new[] { "Pop-Rock", "Dance-Electro-Pop", "Pop-Rock&#x20;", "" })
            {
                var track = Edit("Genre", genre);
                // Kein Fokuswechsel: Der echte Button muss den Template-Editor übernehmen.
                Click(view, "CleanPreparationButton");
                PumpUntil(() => !view.IsBusy && lookups > 0, "Bereinigen nach Genre-Eingabe wird nicht fertig.");
                string expected = System.Net.WebUtility.HtmlDecode(genre).Trim();
                using var tags = TagLib.File.Create(track.Path);
                Check(track.Genre == expected && GenreTagCodec.Read(tags, track.Path)
                    .SequenceEqual(expected.Length == 0 ? [] : new[] { expected }),
                    "Bereinigen übernimmt den offenen Genre-Editor exakt in die MP3: „" + expected + "“");
                if (expected.Length == 0)
                    Check(track.State.Contains("Genre fehlt") && track.State.Contains("Namen prüfen") && track.State != "Fertig",
                        "Nach Bereinigung nennt der Status das fehlende Genre und die offene Namensprüfung ausdrücklich");
                Complete(view.OpenReviewFileAsync(track.Path));
            }
            var named = Edit("Titel", "Manuelle Schreibweise 2001");
            Click(view, "CleanPreparationButton");
            PumpUntil(() => !view.IsBusy, "Bereinigen nach Titelkorrektur wird nicht fertig.");
            using (var tags = TagLib.File.Create(named.Path))
                Check(tags.Tag.Title == "Manuelle Schreibweise 2001" && named.TitleEdited,
                    "Direkt gestartetes Bereinigen erhält den manuell gesetzten Titel einschließlich Jahreszahl");
            ProcessingCache.Current.Save();
            Complete(view.OpenReviewFileAsync(named.Path));
            Check(workspace.Tracks.Single().Title == "Manuelle Schreibweise 2001" && workspace.Tracks.Single().TitleEdited
                && ProcessingCache.Load(AppPaths.DataRoot).Find(Sha(named.Path))?.TitleManual == true,
                "Die manuelle Titelschreibweise bleibt mit ihrer Herkunft auch nach erneutem Laden erhalten");
        }
        finally { view.Dispose(); window.Close(); }
    }

    static async Task ManualMetadataAuditAsync()
    {
        string root = Path.Combine(_root, "Manuelle Entwürfe");
        string source = TestAudio(root, "Ein eindeutiger Testtite", "testgenerator", "dance;electro;pop", 1980);
        using var workspace = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings());
        await workspace.AddAsync([source]);
        var track = workspace.Tracks.Single();
        track.TitleSelection = "Ein eindeutiger Testtitel";
        track.ArtistSelection = "TestGenerator";
        track.GenreSelection = "Pop-Rock"; track.YearSelection = 1999;
        var online = new Recording("Ein eindeutiger Testtitel", "Testgenerator", track.Seconds,
            "f4444444-4444-4444-4444-444444444444", 100)
            { SourceChecksComplete = true, Genres = ["dance", "electro", "pop"], ReleaseDate = "2001-05-03", ReleaseDateSource = "MusicBrainz" };
        AutomaticRecognition.ApplyVerifiedSpelling(track, online);
        RecordingEvidence.ApplyFields(track, [online], new RunDiagnostics());
        Check(track.Artist == "TestGenerator" && track.Genre == "Pop-Rock" && track.YearSelection == 1999,
            "Belegte Online-Angaben überschreiben keines der manuell bearbeiteten Felder");
        // Eine parallele Änderung und ein erneutes Einlesen dürfen den Entwurf nicht ersetzen.
        using (var tags = TagLib.File.Create(source)) { tags.Tag.Album = "Parallel erhalten"; tags.Save(); }
        await workspace.AddAsync([source]);
        Check(ReferenceEquals(track, workspace.Tracks.Single()) && track.Artist == "TestGenerator" && track.Genre == "Pop-Rock"
            && track.YearSelection == 1999, "Erneutes Einlesen vor dem Wiederholen erhält die manuell eingegebenen Werte");
        track.TransientFailure = true;
        await workspace.RetryFailedAsync();
        using (var tags = TagLib.File.Create(track.Path))
            Check(tags.Tag.Title == "Ein eindeutiger Testtitel" && tags.Tag.Performers.SequenceEqual(["TestGenerator"])
                && GenreTagCodec.Read(tags, track.Path).SequenceEqual(["Pop-Rock"]) && tags.Tag.Year == 1999
                && tags.Tag.Album == "Parallel erhalten", "Erneut versuchen schreibt den erhaltenen Entwurf und bewahrt parallele fremde Tags");
        track.GenreSelection = ""; track.YearSelection = null;
        RecordingEvidence.ApplyFields(track, [online], new RunDiagnostics());
        Check(track.Genres.Length == 0 && track.YearSelection is null,
            "Bewusst geleertes Genre und Jahr werden durch Online-Recherche nicht erneut gesetzt");
        // Die Quelle ändert sich nach der Recherche, unmittelbar vor dem Schreiben.
        using (var tags = TagLib.File.Create(track.Path)) { tags.Tag.Comment = "Später ergänzt"; tags.Save(); }
        await workspace.CleanAsync();
        using (var tags = TagLib.File.Create(track.Path))
            Check(GenreTagCodec.Read(tags, track.Path).Length == 0 && tags.Tag.Year == 0 && tags.Tag.Comment == "Später ergänzt"
                && track.State.Contains("Genre und Jahr fehlen"),
                "Ein später geänderter Dateistand erhält bewusst geleerte Felder, fremde Tags und einen konkreten unvollständigen Status");
        var reopened = Cleaner.Read(track.Path);
        Check(reopened.GenreSource == "Manuell" && reopened.YearEdited && reopened.ArtistEdited,
            "Auch offene manuelle Werte behalten nach dem Einlesen ihren Schutz vor Online-Ergänzungen");
    }

    static void MetadataAudioEnvelopeAudit()
    {
        string root = Path.Combine(_root, "Tag-Hülle und Audiospur");
        foreach (string variant in new[] { "Randdaten", "ID3-Footer", "ID3-Endtag", "Doppelte ID3-Tags" })
        {
            string path = TestAudio(root, variant, "Testgenerator", "Rock", 2001);
            if (variant == "Randdaten")
            {
                using var stream = new FileStream(path, FileMode.Append); stream.Write("Fremddaten am MP3-Ende"u8);
            }
            else
            {
                using (var tags = TagLib.File.Create(path))
                {
                    var id3 = (TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, true);
                    id3.Version = 4; id3.Flags |= TagLib.Id3v2.HeaderFlags.FooterPresent; tags.Save();
                }
                if (variant is "ID3-Endtag" or "Doppelte ID3-Tags")
                {
                    byte[] bytes = File.ReadAllBytes(path);
                    using var input = File.OpenRead(path);
                    var bounds = Mp3Frames.AudioBounds(input);
                    input.Dispose();
                    File.WriteAllBytes(path, variant == "ID3-Endtag" ? bytes[(int)bounds.Start..(int)bounds.End]
                        .Concat(bytes[..(int)bounds.Start]).Concat(bytes[(int)bounds.End..]).ToArray()
                        : bytes[..(int)bounds.Start].Concat(bytes).ToArray());
                }
            }
            var track = Cleaner.Read(path); track.GenreSelection = "Pop-Rock";
            string audio = Mp3Tags.AudioHash(path), target = path + ".stage";
            Mp3Tags.Write(path, target, track); Mp3Tags.Validate(target, track);
            Mp3Frames.VerifyTransformation(path, target, 0);
            Check(Mp3Tags.AudioHash(target) == audio, "Genrekorrektur erhält die Audiospur einschließlich " + variant);
            if (variant == "ID3-Endtag")
            {
                using (var output = new FileStream(target, FileMode.Open, FileAccess.ReadWrite))
                {
                    var bounds = Mp3Frames.AudioBounds(output);
                    output.Position = bounds.Start + 100;
                    int value = output.ReadByte(); output.Position--; output.WriteByte((byte)(value ^ 1));
                }
                bool rejected = false;
                try { Mp3Frames.VerifyTransformation(path, target, 0); }
                catch (InvalidDataException) { rejected = true; }
                Check(rejected, "Eine echte Audioänderung wird auch bei ID3-Endtags weiterhin zurückgewiesen");
            }
        }
    }
}
