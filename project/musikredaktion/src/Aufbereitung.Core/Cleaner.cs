using System.Text;
using System.Text.Json;
using Aufbereitung.Audio;

namespace Aufbereitung;

public static class Cleaner
{
    public static readonly HashSet<string> Extensions = new(StringComparer.OrdinalIgnoreCase) { ".mp3" };
    static Cleaner() => TagLib.Mpeg.AudioFile.CreateID3Tags = false;

    public static Track Read(string path, bool requireGain = false, bool requireRename = false, CancellationToken token = default)
        => ReadCore(path, requireGain, requireRename, null, token);

    internal static Track ReadWithHash(string path, bool requireGain, bool requireRename, string hash)
        => ReadCore(path, requireGain, requireRename, hash);

    static Track ReadCore(string path, bool requireGain, bool requireRename, string? knownHash, CancellationToken token = default,
        bool workingCopy = false)
    {
        using var timing = PerformanceTrace.Measure("Einlesen", path);
        var item = new Track { Path = System.IO.Path.GetFullPath(path) };
        try
        {
            if (!workingCopy && !Extensions.Contains(System.IO.Path.GetExtension(path))) throw new InvalidOperationException("Nur MP3-Dateien werden unterstützt.");
            FileStream? opened = null;
            AtomicFileStore.RetrySharingViolation(path, () => opened = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read), token);
            using var guard = opened!;
            item.OriginalHash = knownHash ?? Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(guard));
            // Ein älterer Bereinigungsstand bleibt eine hashgebundene Quelle für Namen, Gain und belegte Jahre.
            if (ProcessingCache.Current.Populate(item, requireGain, requireRename) && item.AppliedState?.CleanRevision > 0)
            {
                // Der frühere Index konnte freie Genrewerte ausblenden. Die
                // unveränderte Datei bleibt dafür die führende Lesequelle.
                using var tags = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.None);
                item.Genres = GenreTagCodec.Read(tags, path);
                return item;
            }
            item.Completed = false;
            try
            {
                using var media = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.Average);
                item.OriginalTitle = media.Tag.Title ?? "";
                string[] performers = media.Tag.Performers ?? [];
                // ID3v2.2/2.3 zerlegt auch Eigennamen wie AC/DC an jedem Schrägstrich.
                // Nur diese alte Darstellung wieder zusammensetzen; echte Mehrfachwerte in 2.4 bleiben getrennt.
                bool slashSeparated = media.GetTag(TagLib.TagTypes.Id3v2, false) is TagLib.Id3v2.Tag { Version: < 4 } id3 &&
                    (id3.Performers ?? []).SequenceEqual(performers);
                item.OriginalArtist = string.Join(slashSeparated ? "/" : "; ", performers);
                item.Genres = GenreTagCodec.Read(media, path);
                item.UnverifiedTaggedYear = media.Tag.Year <= int.MaxValue ? ReleaseYearMetadata.ValidStoredYear((int)media.Tag.Year) : null;
                item.Seconds = media.Properties.Duration.TotalSeconds; item.SampleRate = media.Properties.AudioSampleRate;
                item.Channels = media.Properties.AudioChannels; item.HadCover = media.Tag.Pictures.Length > 0;
            }
            catch (Exception ex) when (ex is not OutOfMemoryException)
            {
                // Ein defekter MPEG-Rand darf lesbare ID3-Tags nicht sperren.
                try
                {
                    var tags = Mp3Tags.Read(path); item.OriginalTitle = tags.Title; item.OriginalArtist = tags.Artist;
                    item.Genres = GenreEnrichment.One([tags.Genre]); item.UnverifiedTaggedYear = tags.Year;
                }
                catch (Exception tagError) when (tagError is IOException or InvalidDataException) { }
                item.AudioWarnings = ["Metadatenleser: " + ex.Message];
            }
            item.Title = item.OriginalTitle; item.Artist = item.OriginalArtist;
            if (item.Genres.Length > 0) item.GenreSource = "Vorhandener Tag";
            item.IdentificationTitle = item.OriginalTitle; item.IdentificationArtist = item.OriginalArtist; item.IdentificationFileName = item.SourceName;
            // Vorhandene Angaben bleiben erhalten; ein fehlender Online-Beleg darf sie nicht leeren.
            ReleaseYearMetadata.ReadTag(item, item.UnverifiedTaggedYear);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException and not OperationCanceledException)
        { item.RecordFailure(ex); }
        return item;
    }

    public static string MakeName(string title, string artist, string extension)
    {
        static string Safe(string s)
        {
            var invalid = System.IO.Path.GetInvalidFileNameChars();
            string result = string.Concat(s.Normalize(NormalizationForm.FormC).Select(c => invalid.Contains(c) || char.IsControl(c) ? ' ' : c));
            return System.Text.RegularExpressions.Regex.Replace(result, @"\s+", " ").Trim(' ', '.');
        }
        string t = Safe(Recognition.Clean(title)), a = Safe(Recognition.Clean(artist));
        // Die Endung bleibt erhalten; überlange Titel werden nur im Dateinamen gekürzt.
        if (t.Length > 110) t = t[..110].Trim();
        if (a.Length > 95) a = a[..95].Trim();
        string stem = $"{t} - {a}".Trim();
        if (System.Text.RegularExpressions.Regex.IsMatch(stem, @"^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase)) stem = "_" + stem;
        // Sicherstellen, dass auch nach dem Zusammensetzen kein Leerraum direkt vor der Endung bleibt.
        return stem.TrimEnd() + extension.ToLowerInvariant();
    }

    static string Destination(Track item, bool rename, HashSet<string>? reserved = null, HashSet<string>? protectedPaths = null)
    {
        if (!rename) return item.Path;
        string folder = System.IO.Path.GetDirectoryName(item.Path)!;
        string name = item.TargetName;
        string target = System.IO.Path.Combine(folder, name);
        int i = 2;
        while (reserved?.Contains(target) == true ||
            ((protectedPaths?.Contains(target) == true || System.IO.File.Exists(target) || Directory.Exists(target)) && !SamePath(item.Path, target)))
        {
            target = System.IO.Path.Combine(folder, System.IO.Path.GetFileNameWithoutExtension(name) + $" - {i++}" + System.IO.Path.GetExtension(name));
        }
        return target;
    }
    public static bool SamePath(string a, string b) => string.Equals(System.IO.Path.GetFullPath(a), System.IO.Path.GetFullPath(b),
        StringComparison.OrdinalIgnoreCase);

    static void WriteTags(string source, string destination, Track item) => Mp3Tags.Write(source, destination, item);
    static void Validate(string path, Track item, bool gainApplied) => Mp3Tags.Validate(path, item);
    internal static void ValidateExisting(Track item) => Validate(item.Path, item, false);

    public static string Apply(Track item, CleaningBatch batch, bool rename, GainSettings? gain = null, CancellationToken token = default, Action<string>?
        progress = null)
        => ApplyAsync(item, batch, rename, gain, token, progress).GetAwaiter().GetResult();

    internal static Task<string> ApplyAsync(Track item, CleaningBatch batch, bool rename, GainSettings? gain,
        CancellationToken token, Action<string>? progress = null)
        => Task.Run(() => ApplyCore(item, batch, rename, gain, token, progress, null), token);
    // Eine belegte Hintergrundkorrektur gilt ausschließlich für den gelesenen
    // Dateistand. Bei Austausch neu recherchieren, statt den Befund umzudeuten.
    internal static async Task<bool> TryApplyMetadataSnapshotAsync(Track item, bool rename, CancellationToken token)
    {
        try
        {
            await Task.Run(() => ApplySnapshot(item, new CleaningBatch(), rename, null, token, null, null, null, true), token).ConfigureAwait(false);
            return true;
        }
        catch (SourceChangedException) { return false; }
    }
    internal static string ApplyForAudit(Track item, CleaningBatch batch, bool rename, GainSettings? gain, Action<string> afterTagsWritten)
        => ApplyCore(item, batch, rename, gain, CancellationToken.None, null, afterTagsWritten).GetAwaiter().GetResult();

    internal static string ApplyRenameForAudit(Track item, CleaningBatch batch, GainSettings? gain, Action<string> beforeRename,
        CancellationToken token = default)
        => ApplyCore(item, batch, true, gain, token, null, null, beforeRename).GetAwaiter().GetResult();

    static async Task<string> ApplyCore(Track item, CleaningBatch batch, bool rename, GainSettings? gain, CancellationToken token, Action<string>? progress,
        Action<string>? afterTagsWritten, Action<string>? beforeRename = null)
    {
        if (!Extensions.Contains(System.IO.Path.GetExtension(item.Path))) throw new InvalidOperationException("Nur MP3-Dateien werden verarbeitet.");
        item.Outcome = null;
        for (int pass = 0; pass < 3; pass++)
        {
            try { return await ApplySnapshot(item, batch, rename, gain, token, progress, afterTagsWritten, beforeRename).ConfigureAwait(false); }
            catch (PersistenceException ex) { Persistence.Report(item, ex); throw; }
            catch (SourceChangedException) when (pass < 2)
            { item.Completed = false; progress?.Invoke("Datei geändert – wird neu eingelesen und erneut verarbeitet."); }
        }
        throw new IOException("Die Datei wird gleichzeitig verändert. Bitte erneut versuchen.");
    }
    sealed class SourceChangedException() : IOException("Die Datei wurde während der Bereinigung ersetzt und wird neu eingelesen.");

    sealed class CleaningWork(Track item, CleaningBatch batch, CancellationToken token)
    {
        internal Track Item { get; } = item;
        internal CleaningBatch Batch { get; } = batch;
        internal CancellationToken Token { get; } = token;
        internal string SourcePath { get; } = item.Path;
        internal PreparationWorkFiles Files { get; } = new(item.Path);
        internal string Working => Files.Working;
        internal string Stage => Files.Stage;
        internal string OriginalHash { get; set; } = "";
        internal ProcessingStamp? Processed { get; set; }
        internal (uint Volume, uint High, uint Low) Identity { get; set; }
        internal bool KnownName { get; set; }
        internal bool GainDone { get; set; } = item.GainAlreadyApplied;
        internal bool Changed { get; set; }
        internal StepResult Tags { get; set; } = StepResult.Skip("Name prüfen; vorhandene Tags erhalten.");
        internal StepResult Gain { get; set; } = StepResult.Skip("Gain ausgeschaltet.");
        internal StepResult Rename { get; set; } = StepResult.Skip("Dateiname beibehalten.");
        internal ProcessingOutcome Outcome => new(Tags, Gain, Rename, Changed)
            { Storage = Item.Outcome?.Storage ?? StepResult.Done() };
    }

    static async Task<string> ApplySnapshot(Track item, CleaningBatch batch, bool rename, GainSettings? gain,
        CancellationToken token, Action<string>? progress, Action<string>? afterTagsWritten, Action<string>? beforeRename, bool requireSnapshot = false)
    {
        var work = new CleaningWork(item, batch, token);
        token.ThrowIfCancellationRequested();
        if ((System.IO.File.GetAttributes(work.SourcePath) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidOperationException("Verknüpfte Dateien werden nicht verändert.");
        FileStream? opened = null;
        AtomicFileStore.RetrySharingViolation(work.SourcePath,
            () => opened = new FileStream(work.SourcePath, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete),
            token, () => ShowLocked(item));
        using var source = opened!;
        work.Identity = FileIdentity.Get(source); item.LastFailure = "";
        try
        {
            work.OriginalHash = CopySourceToWorking(work, source);
            if (requireSnapshot && item.OriginalHash != work.OriginalHash) throw new SourceChangedException();
            PrepareCurrentNames(work, progress);
            System.IO.File.SetAttributes(work.Working, FileAttributes.Normal);
            work.Tags = CleanTags(work, progress, afterTagsWritten);
            work.Gain = await CleanGain(work, gain, progress).ConfigureAwait(false);
            work.GainDone |= work.Gain.Successful;
            CollectAudioWarnings(work);
            ReplaceOriginal(work);
            // Eine Hintergrundkorrektur gilt ganz oder gar nicht: ohne geschriebene Tags auch kein neuer Dateiname.
            work.Rename = RenameFile(work, rename && !(requireSnapshot && work.Tags.State == "Fehler"), beforeRename);
            Finish(work);
            return item.Path;
        }
        finally
        {
            work.Files.Dispose();
        }
    }

    static string CopySourceToWorking(CleaningWork work, FileStream source)
    {
        using var hash = System.Security.Cryptography.IncrementalHash.CreateHash(System.Security.Cryptography.HashAlgorithmName.SHA256);
        using (var copy = new FileStream(work.Working, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            var buffer = new byte[131072]; int read;
            while ((read = source.Read(buffer)) > 0)
            {
                work.Token.ThrowIfCancellationRequested(); hash.AppendData(buffer.AsSpan(0, read)); copy.Write(buffer, 0, read);
            }
            copy.Flush(true);
        }
        return Convert.ToHexString(hash.GetHashAndReset());
    }

    static void PrepareCurrentNames(CleaningWork work, Action<string>? progress)
    {
        var item = work.Item;
        if (item.Failed || item.TransientFailure || item.OriginalHash != work.OriginalHash)
        {
            var current = ReadCore(work.Working, false, false, work.OriginalHash, work.Token, workingCopy: true); current.Path = work.SourcePath;
            Recognition.Analyze(current, FileOrder.Automatic); item.ReplaceScanStateFrom(current);
            work.GainDone = item.GainAlreadyApplied;
            progress?.Invoke("Aktueller Dateistand neu eingelesen.");
        }
        item.OriginalHash = work.OriginalHash;
        if (!item.TitleEdited && item.Title.Length == 0 && item.OriginalTitle.Length > 0) item.Title = item.OriginalTitle;
        if (!item.ArtistEdited && item.Artist.Length == 0 && item.OriginalArtist.Length > 0) item.Artist = item.OriginalArtist;
        item.Title = item.TitleEdited ? item.Title.Trim() : Recognition.TitleForOutput(item.Title);
        item.Artist = item.ArtistEdited ? item.Artist.Trim() : Recognition.ArtistForOutput(item.Artist);
        work.KnownName = !item.PreserveOriginalTags && !item.NeedsRecognitionReview &&
            !string.IsNullOrWhiteSpace(item.Title) && !string.IsNullOrWhiteSpace(item.Artist);
    }

    static StepResult CleanTags(CleaningWork work, Action<string>? progress, Action<string>? afterTagsWritten)
    {
        if (!work.KnownName) return work.Tags;
        try
        {
            progress?.Invoke("Tags bereinigen"); work.Item.Genres = GenreEnrichment.One(work.Item.Genres);
            WriteTags(work.Working, work.Stage, work.Item); afterTagsWritten?.Invoke(work.Stage);
            Validate(work.Stage, work.Item, false);
            Mp3Frames.VerifyTransformation(work.SourcePath, work.Stage, 0, work.Token);
            AtomicFileStore.RetrySharingViolation(work.Stage, () => System.IO.File.Move(work.Stage, work.Working, true), work.Token);
            return StepResult.Done();
        }
        catch (OperationCanceledException) { throw; }
        catch (Exception ex) when (ex is not OutOfMemoryException) { return StepResult.Error(ex.Message); }
        finally { PreparationWorkFiles.Delete(work.Stage); }
    }

    static async Task<StepResult> CleanGain(CleaningWork work, GainSettings? gain, Action<string>? progress)
    {
        if (gain == null || work.GainDone)
            return StepResult.Skip(gain == null ? "Gain ausgeschaltet." : "Gain bereits erledigt.");
        try
        {
            // Ein gescheiterter Gain-Versuch darf die gültigen Tags nicht beschädigen.
            System.IO.File.Copy(work.Working, work.Stage);
            string message = await Mp3Gain.NormalizeAsync(work.Stage, work.SourcePath, work.Item, work.Token, progress).ConfigureAwait(false);
            Mp3Frames.VerifyTransformation(work.Working, work.Stage, work.Item.LastGainSteps, work.Token);
            AtomicFileStore.RetrySharingViolation(work.Stage, () => System.IO.File.Move(work.Stage, work.Working, true), work.Token);
            return StepResult.Done(message);
        }
        catch (OperationCanceledException) { throw; }
        catch (Exception ex) when (ex is not OutOfMemoryException) { return StepResult.Error(ex.Message); }
        finally { PreparationWorkFiles.Delete(work.Stage); }
    }

    static void CollectAudioWarnings(CleaningWork work)
    {
        try
        {
            work.Item.AudioWarnings = work.Item.AudioWarnings.Concat(Mp3Frames.Visit(work.SourcePath, token: work.Token).Warnings)
                .Distinct().ToArray();
        }
        catch (InvalidDataException ex) { work.Item.AudioWarnings = [ex.Message]; }
    }

    static StepResult ReplaceOriginal(CleaningWork work)
    {
        work.Token.ThrowIfCancellationRequested();
        var item = work.Item;
        string resultHash = AtomicFileStore.Hash(work.Working);
        work.Changed = resultHash != work.OriginalHash;
        if (!FileIdentity.Same(work.SourcePath, work.Identity)) throw new SourceChangedException();
        work.Processed = ProcessingStamp.From(item, resultHash, work.GainDone) with
            { CleanRevision = work.Tags.Successful ? ProcessingStamp.CurrentCleanRevision : 0 };
        if (work.Changed)
        {
            if (!FileIdentity.Same(work.SourcePath, work.Identity)) throw new SourceChangedException();
            AtomicFileStore.RetrySharingViolation(work.SourcePath,
                () =>
                {
                    if (!FileIdentity.Same(work.SourcePath, work.Identity)) throw new SourceChangedException();
                    System.IO.File.Replace(work.Working, work.SourcePath, null);
                }, work.Token, () => ShowLocked(item));
        }
        // Ab jetzt gilt der Gain für die tatsächlich vorhandene Datei, auch bei späterem Speicherfehler oder Abbruch.
        item.GainAlreadyApplied = work.GainDone; item.AppliedState = work.Processed; item.OriginalHash = resultHash;
        Persistence.Try(item, () => ProcessingCache.Current.Remember(work.Processed!));
        return work.Changed ? StepResult.Done("Original ausgetauscht.") : StepResult.Skip("Dateiinhalt unverändert.");
    }

    static StepResult RenameFile(CleaningWork work, bool rename, Action<string>? beforeRename)
    {
        if (!rename || !work.KnownName)
            return StepResult.Skip(rename ? "Name prüfen; Dateiname erhalten." : "Dateiname beibehalten.");
        string? reserved = null;
        try
        {
            beforeRename?.Invoke(work.SourcePath);
            lock (work.Batch.SyncRoot)
            {
                reserved = Destination(work.Item, true, work.Batch.ReservedPaths, work.Batch.ProtectedPaths);
                work.Batch.ReservedPaths.Add(reserved);
            }
            if (!string.Equals(work.SourcePath, reserved, StringComparison.Ordinal))
            {
                AtomicFileStore.RetrySharingViolation(work.SourcePath, () => System.IO.File.Move(work.SourcePath, reserved, false), work.Token);
                work.Changed = true;
            }
            work.Item.Path = reserved;
            return StepResult.Done();
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            if (ex is PersistenceException) Persistence.Report(work.Item, ex);
            return StepResult.Error(ex.Message);
        }
        finally { if (reserved != null) lock (work.Batch.SyncRoot) work.Batch.ReservedPaths.Remove(reserved); }
    }

    static StepResult Finish(CleaningWork work)
    {
        var item = work.Item;
        if (work.Batch.Paths is { } locations)
            Persistence.Try(item, () => locations.Remember(item, work.SourcePath));
        item.Outcome = work.Outcome;
        item.Failed = item.TransientFailure = false; item.LastFailure = ""; item.Use = false;
        item.Completed = work.KnownName && work.Tags.Successful && work.Gain.State != "Fehler" &&
            work.Rename.State != "Fehler" && item.Outcome.Storage.State != "Fehler";
        PreparationConfirmation.TryConfirmCompleted(item);
        item.Reason = (work.KnownName ? "" : "Name prüfen. Vorhandene Tags unverändert. ") +
            (work.Tags.State == "Fehler" ? "Tags nicht möglich: " + work.Tags.Reason + ". " : "") +
            (work.Gain.State == "Fehler" ? "Gain nicht möglich: " + work.Gain.Reason : work.Gain.Reason);
        if (item.Outcome.Storage.State == "Fehler") item.Reason += " " + item.Outcome.Storage.Reason;
        if (item.Reason.Length == 0) item.Reason = "Fertig.";
        if (item.AudioWarnings.Length > 0) item.Reason += " " + string.Join(" ", item.AudioWarnings);
        item.Refresh();
        return item.Completed ? StepResult.Done() : StepResult.Skip(item.Reason);
    }

    static void ShowLocked(Track item)
    { item.LastFailure = "Datei gesperrt – wird erneut versucht"; item.Refresh(); }
}
