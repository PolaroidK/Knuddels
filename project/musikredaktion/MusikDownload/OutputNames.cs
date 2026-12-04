namespace MischWerk.MusikDownload;

public static class OutputNames
{
    public static string SafeTitle(string title)
    {
        var invalid = "<>:\"/\\|?*";
        var cleaned = new string(title.Select(c => char.IsControl(c) || invalid.Contains(c) ? '_' : c).ToArray()).Trim().TrimEnd('.', ' ');
        if (cleaned.Length > 120)
        {
            cleaned = cleaned[..120];
            if (char.IsHighSurrogate(cleaned[^1])) cleaned = cleaned[..^1];
        }
        if (string.IsNullOrWhiteSpace(cleaned)) cleaned = "YouTube-Audio";
        return cleaned;
    }

    public static string SafeDirectory(string title)
    {
        var safe = SafeTitle(title);
        var stem = safe.Split('.')[0];
        if (System.Text.RegularExpressions.Regex.IsMatch(stem, "^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) safe = "_" + safe;
        if (safe.Length > 100) safe = safe[..100];
        if (char.IsHighSurrogate(safe[^1])) safe = safe[..^1];
        return safe.TrimEnd('.', ' ');
    }

    public static string Publish(string temporaryFile, string folder, string title, string? artist = null)
    {
        static string Part(string value)
        {
            string part = SafeTitle(value);
            if (part.Length > 80) part = part[..80];
            if (char.IsHighSurrogate(part[^1])) part = part[..^1];
            return part.TrimEnd('.', ' ');
        }
        // Beide Angaben bleiben auch bei überlangen Quelltiteln im Dateinamen erhalten.
        var stem = string.IsNullOrWhiteSpace(artist) ? SafeDirectory(title) : Part(title) + " - " + Part(artist);
        Directory.CreateDirectory(folder);
        string staged = Path.Combine(folder, ".mischwerk-download-" + Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            File.Copy(temporaryFile, staged, false);
            for (var number = 1; number < 10000; number++)
            {
                var suffix = number == 1 ? "" : " (" + number + ")";
                var candidate = Path.Combine(folder, stem + suffix + ".mp3");
                try { File.Move(staged, candidate, overwrite: false); return candidate; }
                catch (IOException) when (File.Exists(candidate)) { }
            }
            throw new DownloadException("Für diese Datei konnte kein freier Dateiname gefunden werden.");
        }
        finally { if (File.Exists(staged)) File.Delete(staged); }
    }
}
