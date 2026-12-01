using System.Text.Json;
using System.IO;

namespace MischWerk.MusikSchnitt;

internal static class SelfTest
{
    private static void Check(bool test, string message)
    {
        if (!test)
            throw new InvalidOperationException("Prüfung fehlgeschlagen: " + message);
    }
    public static async Task<int> Run(AudioEngine audio, string assets, string folder, string? speechSample, string? report)
    {
        Directory.CreateDirectory(folder);
        List<string> checks = [];
        var normalized = CutPlan.Normalize(10, [new() { Enabled = true, Start = 0, End = 3 }, new() { Enabled = true, Start = 2, End = 4 }, new() { Enabled = false, Start = 5, End = 9 }]);
        Check(normalized.Count == 1 && normalized[0] == new TimeRange(0, 4), "Zusammenhängende Randbereiche zusammenführen");
        bool middleRejected = false;
        try { CutPlan.Normalize(10, [new() { Enabled = true, Start = 3, End = 6 }]); }
        catch (InvalidOperationException) { middleRejected = true; }
        Check(middleRejected, "Der Mittelteil bleibt auch beim Export geschützt");
        checks.Add("Überlappende und deaktivierte Schnitte");
        bool invalid = false;
        try
        {
            CutPlan.Normalize(10, [new() { Enabled = true, Start = -1, End = 4 }]);
        }
        catch (InvalidOperationException) { invalid = true; }
        Check(invalid, "Ungültige Grenzen ablehnen");
        checks.Add("Grenzprüfung");
        bool wholeFileRejected = false;
        try
        {
            CutPlan.Normalize(10, [new() { Enabled = true, Start = 0, End = 10 }]);
        }
        catch (InvalidOperationException) { wholeFileRejected = true; }
        Check(wholeFileRejected, "Die gesamte Datei darf nicht entfernt werden");
        checks.Add("Schutz vor Entfernung der gesamten Datei");
        string sourceFolder = Path.Combine(folder, "Quelle");
        string outputFolder = Path.Combine(folder, "Ausgabe-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(sourceFolder);
        Directory.CreateDirectory(outputFolder);
        string source = Path.Combine(sourceFolder, "Prueftitel.mp3");
        if (!File.Exists(source))
            await audio.RunAsync(["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=10:sample_rate=44100", "-metadata", "title=Prüftitel – Größe", "-metadata", "artist=Künstler", "-codec:a", "libmp3lame", "-q:a", "0", source]);
        var before = await Format.HashAsync(source);
        using var analyzer = new Analyzer(audio, assets);
        var track = await analyzer.AnalyzeAsync(source, false, false, null, CancellationToken.None);
        Check(Math.Abs(track.Duration - 10) < .1 && track.Peaks.Length == 1800, "Vollständige Analyse und Wellenform");
        checks.Add("Native ONNX-Analyse und Wellenform");
        track.Suggestions = [new() { Enabled = true, Start = 0, End = 2 }, new() { Enabled = true, Start = 9, End = track.Duration }];
        string output = await audio.ExportAsync(track, outputFolder);
        var decoded = await TestAudioDecoder.DecodeAsync(audio, output);
        Check(Math.Abs(decoded.Length / 16000d - 7) < .12, "Anfangs- und Endschnitt erhalten den vollständigen Mittelteil");
        Check(before == await Format.HashAsync(source), "Original beim Export unverändert");
        Check(Path.GetFileName(output) == "Prueftitel.mp3" && !File.Exists(output + ".schnitt.json"), "Titelnamen ohne zusätzliche Schnittdatei exportieren");
        checks.Add("Echte MP3-Randschnitte und Ausgabe ohne Zusatzdatei");
        await File.WriteAllTextAsync(output, "Vorhandene Ausgabe");
        string second = await audio.ExportAsync(track, outputFolder);
        var overwritten = await TestAudioDecoder.DecodeAsync(audio, second);
        Check(second == output && Math.Abs(overwritten.Length / 16000d - 7) < .12, "Vorhandene gleichnamige Ausgabe überschreiben");
        checks.Add("Gleichnamige Ausgabedateien überschreiben");
        string beforePreview = await audio.PreviewAsync(track, track.Suggestions[1], false, folder), afterPreview = await audio.PreviewAsync(track, track.Suggestions[1], true, folder);
        using (var sound = new System.Media.SoundPlayer(beforePreview))
            sound.Load();
        using (var sound = new System.Media.SoundPlayer(afterPreview))
            sound.Load();
        checks.Add("Vorher-/Nachher-Hörproben als abspielbare WAV-Dateien");
        track.SourceHash = "geändert";
        bool refused = false;
        try
        {
            await audio.ExportAsync(track, folder);
        }
        catch (InvalidOperationException) { refused = true; }
        Check(refused, "Veränderte Quelle ablehnen");
        track.SourceHash = before;
        checks.Add("Schutz vor veralteten Schnittmarken");
        using (var cts = new CancellationTokenSource())
        {
            cts.Cancel();
            bool cancelled = false;
            try
            {
                await analyzer.AnalyzeAsync(source, false, false, null, cts.Token);
            }
            catch (OperationCanceledException) { cancelled = true; }
            Check(cancelled, "Abbrechen");
        }
        checks.Add("Abbruch");
        TrackAnalysis? spoken = null;
        if (speechSample is not null)
        {
            string sample = Path.Combine(folder, "Sprachprobe.mp3");
            if (!File.Exists(sample))
                await audio.RunAsync(["-v", "error", "-i", speechSample, "-t", "32", "-codec:a", "libmp3lame", "-q:a", "0", sample]);
            spoken = await analyzer.AnalyzeAsync(sample, true, false, null, CancellationToken.None);
            Check(spoken.Suggestions.Any(s => s.Category == "Sprache"), "Ansage erkannt");
            Check(spoken.Suggestions.Any(s => s.Transcript.Contains("Michael", StringComparison.OrdinalIgnoreCase) || s.Transcript.Contains("music", StringComparison.OrdinalIgnoreCase)), "Lokale Sprachtranskription");
            Check(spoken.Suggestions.All(s => !s.Enabled), "Vorschläge brauchen eine Auswahl");
            checks.Add("Echte Anmoderation mit lokalem Whisper erkannt");
            await File.WriteAllTextAsync(Path.Combine(folder, "Beispielpruefung.json"), JsonSerializer.Serialize(new AnalysisProject { Tracks = [spoken, track] }, AnalysisProject.JsonOptions));
        }
        string serialized = JsonSerializer.Serialize(new AnalysisProject { Tracks = [track] }, AnalysisProject.JsonOptions);
        var restored = JsonSerializer.Deserialize<AnalysisProject>(serialized, AnalysisProject.JsonOptions);
        Check(restored?.Tracks[0].Suggestions.Count == 2, "Prüfliste speichern und lesen");
        checks.Add("Prüflisten-Rundlauf");
        var edgeWave = new float[4 * 16000];
        for (int i = 12800; i < 44800; i++)
            edgeWave[i] = .2f * MathF.Sin(2 * MathF.PI * 440 * i / 16000f);
        var edgeTrack = new TrackAnalysis { Duration = 4 };
        Analyzer.AddSilentEdges(edgeTrack, edgeWave);
        Check(edgeTrack.Suggestions.Count == 2 && edgeTrack.Suggestions.Any(s => s.Location == "Anfang" && s.Start == 0 && s.End > .7 && s.End < .8) && edgeTrack.Suggestions.Any(s => s.Location == "Ende" && s.End == 4 && s.Start > 2.8 && s.Start < 2.9), "Stille am Anfang und Ende mit Tonpuffer erkennen");
        var silenceOnly = new TrackAnalysis { Duration = 4 };
        Analyzer.AddSilentEdges(silenceOnly, new float[4 * 16000]);
        Check(silenceOnly.Suggestions.Count == 0, "Vollständig stille Datei nicht als zwei Randschnitte vorschlagen");
        var clickWave = (float[])edgeWave.Clone();
        for (int i = 1600; i < 1800; i++) clickWave[i] = .8f;
        for (int i = 52800; i < 53000; i++) clickWave[i] = -.8f;
        var clickTrack = new TrackAnalysis { Duration = 4 };
        Analyzer.AddSilentEdges(clickTrack, clickWave);
        Check(clickTrack.Suggestions.Count == 2 && clickTrack.Suggestions.All(s => s.End < 1 || s.Start > 2), "Einzelne Knackser in Randstille ignorieren");
        var fadeInWave = new float[4 * 16000];
        for (int i = 8000; i < 17600; i++)
        {
            float envelope = (i - 8000) / 9600f;
            fadeInWave[i] = .2f * envelope * MathF.Sin(2 * MathF.PI * 440 * i / 16000f);
        }
        for (int i = 17600; i < 44800; i++) fadeInWave[i] = .2f * MathF.Sin(2 * MathF.PI * 440 * i / 16000f);
        var fadeInTrack = new TrackAnalysis { Duration = 4 };
        Analyzer.AddSilentEdges(fadeInTrack, fadeInWave);
        Check(!fadeInTrack.Suggestions.Any(s => s.Location == "Anfang"), "Musikalische Einblendung am Anfang erhalten");
        var fadeOutWave = new float[4 * 16000];
        for (int i = 8000; i < 40000; i++)
        {
            float envelope = i < 40000 - 9600 ? 1 : (40000 - i) / 9600f;
            fadeOutWave[i] = .2f * envelope * MathF.Sin(2 * MathF.PI * 440 * i / 16000f);
        }
        var fadeOutTrack = new TrackAnalysis { Duration = 4 };
        Analyzer.AddSilentEdges(fadeOutTrack, fadeOutWave);
        Check(!fadeOutTrack.Suggestions.Any(s => s.Location == "Ende"), "Musikalisches Ausblenden am Ende erhalten");
        var shortTrack = new TrackAnalysis { Duration = 3 };
        var shortWave = new float[3 * 16000];
        for (int i = 19200; i < 24000; i++) shortWave[i] = .2f * MathF.Sin(2 * MathF.PI * 440 * i / 16000f);
        Analyzer.AddSilentEdges(shortTrack, shortWave);
        Check(shortTrack.Suggestions.Count == 0, "Bei kurzem hörbarem Mittelteil keine überlappenden Randschnitte vorschlagen");
        var quietIntroWave = (float[])edgeWave.Clone();
        for (int i = 0; i < 12800; i++) quietIntroWave[i] = .0005f * MathF.Sin(2 * MathF.PI * 220 * i / 16000f);
        var quietIntroTrack = new TrackAnalysis { Duration = 4 };
        Analyzer.AddSilentEdges(quietIntroTrack, quietIntroWave);
        Check(!quietIntroTrack.Suggestions.Any(s => s.Location == "Anfang"), "Leisen musikalischen Auftakt erhalten");
        var noisyEdgeWave = (float[])edgeWave.Clone();
        for (int i = 0; i < 12800; i++) noisyEdgeWave[i] = .0005f * MathF.Sin(2 * MathF.PI * 173 * i / 16000f);
        for (int i = 44800; i < noisyEdgeWave.Length; i++) noisyEdgeWave[i] = .0005f * MathF.Sin(2 * MathF.PI * 197 * i / 16000f);
        var noisyEdgeTrack = new TrackAnalysis { Duration = 4 };
        Analyzer.AddSilentEdges(noisyEdgeTrack, noisyEdgeWave);
        Check(!noisyEdgeTrack.Suggestions.Any(s => s.Location == "Anfang" || s.Location == "Ende"), "Leises Grundrauschen nicht als sichere Stille werten");
        string boundaryMp3 = Path.Combine(folder, "Randprobe.mp3");
        await audio.RunAsync(["-v", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=0.8", "-f", "lavfi", "-i", "sine=frequency=440:duration=2:sample_rate=44100", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=1.2", "-filter_complex", "[0:a][1:a][2:a]concat=n=3:v=0:a=1[out]", "-map", "[out]", "-codec:a", "libmp3lame", "-q:a", "0", boundaryMp3]);
        var decodedBoundary = await TestAudioDecoder.DecodeAsync(audio, boundaryMp3);
        var mp3EdgeTrack = new TrackAnalysis { Duration = decodedBoundary.Length / 16000d };
        Analyzer.AddSilentEdges(mp3EdgeTrack, decodedBoundary);
        Check(mp3EdgeTrack.Suggestions.Count(s => s.Location == "Anfang") == 1 && mp3EdgeTrack.Suggestions.Count(s => s.Location == "Ende") == 1, "Stille an echten MP3-Rändern trotz Encoderverzögerung erkennen");
        string overwriteFolder = Path.Combine(folder, "Original-überschreiben");
        Directory.CreateDirectory(overwriteFolder);
        string overwriteSource = Path.Combine(overwriteFolder, "Originaltest.mp3");
        File.Copy(source, overwriteSource, true);
        var overwriteTrack = await analyzer.AnalyzeAsync(overwriteSource, false, false, null, CancellationToken.None);
        string originalHash = overwriteTrack.SourceHash;
        overwriteTrack.Suggestions = [new() { Enabled = true, Start = 0, End = 2 }];
        string replacedSource = await audio.ExportAsync(overwriteTrack, overwriteFolder);
        var replacedWave = await TestAudioDecoder.DecodeAsync(audio, overwriteSource);
        Check(replacedSource == overwriteSource && Math.Abs(replacedWave.Length / 16000d - 8) < .12 && originalHash != await Format.HashAsync(overwriteSource), "Gleichnamigen Export über Originaldatei schreiben");
        checks.Add("Gleichnamige Quelldatei geprüft erstellen und überschreiben");
        checks.Add("Stille mit Knacksern, leisem Grundrauschen, Ein- und Ausblendungen, kurzen Mittelteilen und MP3-Randverzögerung absichern");
        await File.WriteAllTextAsync(report ?? Path.Combine(folder, "Pruefergebnis.json"), JsonSerializer.Serialize(new
        {
            Success = true,
            Checks = checks,
            Source = source,
            Output = output,
            OutputDuration = decoded.Length / 16000d,
            Spoken = spoken
        }, AnalysisProject.JsonOptions));
        return 0;
    }
}
