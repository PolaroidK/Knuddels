using System.IO;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task PreparationRecoveryAuditAsync()
    {
        string previousProfile = AppPaths.DataRoot;
        string root = Path.Combine(_root, "Relative Pfade und Defekte");
        AppPaths.UseDataRoot(Path.Combine(root, "Profil"));
        try
        {
            string music = Path.Combine(root, "Musik vorher");
            string source = TestAudio(music, "Phonix", "Testensemble", "Pop-Rock", 2001);
            var track = Cleaner.Read(source);
            var paths = new PreparationPaths(music); paths.Remember(track); paths.Save();
            RunCheckpoint.Save([source], "Bereinigen", root: music);
            var checkpoint = RunCheckpoint.Load()!;
            Check(checkpoint.Paths.Single() == Path.GetFileName(source), "Laufstand speichert Musikdateien relativ zum Musikordner");
            Check(!File.ReadAllText(Path.Combine(AppPaths.DataRoot, "Dateizuordnungen.json")).Contains(music.Replace("\\", "\\\\")),
                "Auch Datei- und Umbenennungszuordnungen enthalten relative Pfade");
            string moved = Path.Combine(root, "Musik danach");
            Check(Path.GetFullPath(moved).StartsWith(Path.GetFullPath(_root) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase),
                "Ordnerwechsel der Prüfung bleibt ausschließlich bei synthetischen Daten");
            Directory.Move(music, moved);
            string relocated = RunCheckpoint.ResolvePaths(checkpoint.Paths, root: moved).Single();
            Check(File.Exists(relocated) && relocated.StartsWith(moved), "Relativer Laufstand funktioniert nach Verschieben des ganzen Musikordners");
            string renamed = Path.Combine(moved, "Phönix - Testensemble.mp3");
            File.Move(relocated, renamed);
            var movedPaths = new PreparationPaths(moved);
            Check(movedPaths.Resolve(checkpoint.Paths.Single()) == renamed, "Externe Umlaut-Umbenennung wird über Datei-ID und Hash wiedergefunden");
            track.Path = renamed; track.TitleSelection = "Phönix korrigiert"; track.ArtistSelection = "Testensemble";
            Cleaner.Apply(track, new CleaningBatch { Paths = movedPaths }, true);
            Check(new PreparationPaths(moved).Resolve(Path.GetFileName(renamed)) == track.Path,
                "Eigene Umbenennung ist bereits vor dem Sammelspeichern dauerhaft zugeordnet");
            bool rejected = false;
            try { PreparationPaths.Full(moved, "Unterordner/../../außerhalb.mp3"); } catch (InvalidDataException) { rejected = true; }
            Check(rejected, "Relative gespeicherte Pfade dürfen den Musikordner nicht verlassen");

            var sorter = new DefectiveAudioSorter(moved);
            string healthyHash = Sha(track.Path);
            Check(!await sorter.TryRecycleAsync(track, default) && Sha(track.Path) == healthyHash,
                "Unabhängige Audioprüfung erhält eine intakte MP3 bytegleich");
            string broken = Path.Combine(moved, "Synthetisch beschädigt.mp3");
            File.WriteAllBytes(broken, Enumerable.Repeat((byte)0x37, 4096).ToArray());
            var damaged = Cleaner.Read(broken); damaged.TitleSelection = "Synthetisch beschädigt"; damaged.ArtistSelection = "Testgenerator";
            int recycled = 0;
            var simulated = new DefectiveAudioSorter(moved) { Recycle = path => { File.Move(path, path + ".Papierkorbprobe"); recycled++; } };
            var result = await BatchProcessor.RunAsync([damaged], new CleaningBatch(), true, new GainSettings(), default,
                sortDefective: simulated.TryRecycleAsync);
            Check(result.Recycled == 1 && result.Errors.Length == 0 && damaged.Recycled && recycled == 1 && !File.Exists(damaged.Path),
                "Bestätigt defektes Audio wird automatisch aussortiert und nicht als offener Wiederholungsfehler behalten");
            string lockedPath = Path.Combine(moved, "Gesperrt.mp3"); File.WriteAllBytes(lockedPath, new byte[4096]);
            var lockedTrack = new Track { Path = lockedPath };
            bool lockedRetained = false;
            using (var held = new FileStream(lockedPath, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
                try { await simulated.TryRecycleAsync(lockedTrack, default); }
                catch (IOException) { lockedRetained = true; }
            Check(lockedRetained && File.Exists(lockedPath) && recycled == 1, "Dateisperre führt niemals zum Aussortieren");
            string outside = Path.Combine(root, "Außerhalb.mp3"); File.WriteAllBytes(outside, new byte[4096]);
            Check(!await simulated.TryRecycleAsync(new Track { Path = outside }, default) && File.Exists(outside),
                "Automatischer Papierkorb bleibt auf den konfigurierten Musikordner begrenzt");
            string replaced = Path.Combine(moved, "Ausgetauscht.mp3"); File.WriteAllBytes(replaced, new byte[4096]);
            Check(!await simulated.TryRecycleAsync(new Track { Path = replaced, OriginalHash = healthyHash }, default) && File.Exists(replaced),
                "Eine seit dem Einlesen ausgetauschte Datei bleibt erhalten");
            var noTool = new DefectiveAudioSorter(moved, Path.Combine(root, "fehlt.exe"));
            Check(!await noTool.TryRecycleAsync(lockedTrack, default) && File.Exists(lockedPath), "Fehlendes Prüfwerkzeug ist kein Dateidefekt");
            using var cancelled = new CancellationTokenSource(); cancelled.Cancel();
            bool stopped = false;
            try { await simulated.TryRecycleAsync(lockedTrack, cancelled.Token); } catch (OperationCanceledException) { stopped = true; }
            Check(stopped && File.Exists(lockedPath), "Abbruch erhält die noch nicht aussortierte Datei");
            // Eine einzige künstliche Datei prüft die echte Windows-Papierkorbschnittstelle.
            Check(await sorter.TryRecycleAsync(lockedTrack, default) && !File.Exists(lockedPath),
                "Bestätigter synthetischer Defekt erreicht tatsächlich den Windows-Papierkorb");
        }
        finally { AppPaths.UseDataRoot(previousProfile); }
    }
}
