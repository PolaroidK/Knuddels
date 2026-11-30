using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace MyChannelDeploy.Core;

public sealed record ImportProject(string Name, string Nick, string Project, string Repository,
    string? Profile, string Target, string? UploadDirectory, string? ReadyFile, string? AppName,
    bool AutomaticUpload, string? Issue)
{
    public override string ToString() => Name;
}
public sealed record ImportedSource(string SourcePath, string Sha256, List<FtpProfile> Profiles,
    List<ImportProject> Projects, List<string> Issues);

public sealed class MarkdownImport
{
    private sealed record Section(string Name, int Start, int Length, Dictionary<string, string> Fields);
    private readonly byte[] _bytes;
    private readonly string _text;
    private readonly List<Section> _sections;
    public ImportedSource Source { get; }
    private static readonly Regex Heading = new(@"^## ([^\r\n]+)\r?$", RegexOptions.Multiline);
    private static readonly Regex Field = new(@"^- \*\*(?<key>[^*]+):\*\*\s*`(?<value>[^`\r\n]*)`[^\r\n]*", RegexOptions.Multiline);

    public MarkdownImport(string path)
    {
        path = Path.GetFullPath(path); ReadyRelease.RejectLinks(path);
        using (var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            if (file.Length > 4 * 1024 * 1024) throw new InvalidDataException("Die Importdatei ist zu groß.");
            using var data = new MemoryStream(); file.CopyTo(data); _bytes = data.ToArray();
        }
        _text = new UTF8Encoding(false, true).GetString(_bytes).TrimStart('\uFEFF');
        var headings = Heading.Matches(_text).ToArray(); _sections = [];
        foreach (var (match, index) in headings.Select((match, index) => (match, index)))
        {
            var end = index + 1 < headings.Length ? headings[index + 1].Index : _text.Length;
            // Eine neue Hauptüberschrift beendet ebenfalls den Abschnitt.
            var next = Regex.Match(_text[(match.Index + match.Length)..end], @"^# ", RegexOptions.Multiline);
            if (next.Success) end = match.Index + match.Length + next.Index;
            var fields = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (Match field in Field.Matches(_text[match.Index..end]))
                if (!fields.TryAdd(field.Groups["key"].Value, field.Groups["value"].Value))
                    throw new InvalidDataException("Doppelte Felder in einem Importabschnitt.");
            _sections.Add(new Section(match.Groups[1].Value.Trim(), match.Index, end - match.Index, fields));
        }
        var issues = new List<string>(); var profiles = new List<FtpProfile>();
        var profileNicks = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var section in _sections.Where(s => !s.Name.StartsWith("Projektzuordnung:", StringComparison.Ordinal)))
        {
            if (!section.Fields.ContainsKey("Entwickler-Nick")) continue;
            if (!profileNicks.TryAdd(section.Name, Get(section, "Entwickler-Nick"))) throw new InvalidDataException("Doppelte Profilnamen.");
            try
            {
                var server = Get(section, "FTP-Server (LIVE)");
                var uri = new Uri(server.Contains("://") ? server : "ftp://" + server);
                if (uri.UserInfo.Length != 0 || uri.Scheme != "ftp") throw new ArgumentException();
                profiles.Add(new FtpProfile(section.Name, uri.Host, uri.Port, Get(section, "FTP-Nutzer", "FTP-Benutzername", "Benutzername"), Get(section, "FTP-Passwort", "Passwort")).Normalize());
            }
            catch (Exception error) when (error is ArgumentException or UriFormatException)
            { issues.Add($"{section.Name}: Zugangsdaten unvollständig oder ungültig."); }
        }
        var projects = new List<ImportProject>(); var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var section in _sections.Where(s => s.Name.StartsWith("Projektzuordnung:", StringComparison.Ordinal)))
        {
            var name = section.Name["Projektzuordnung:".Length..].Trim();
            if (!names.Add(name)) throw new InvalidDataException("Doppelte Projektzuordnungen.");
            var nick = Get(section, "Entwickler-Nick");
            var candidates = profileNicks.Where(p => p.Value.Equals(nick, StringComparison.OrdinalIgnoreCase)).Select(p => p.Key).ToArray();
            var profile = Get(section, "FTP-Profil");
            if (profile.Length == 0 && candidates.Length == 1) profile = candidates[0];
            string? issue = null;
            if (!candidates.Contains(profile, StringComparer.OrdinalIgnoreCase) || !profiles.Any(p => p.Name.Equals(profile, StringComparison.OrdinalIgnoreCase))) issue = "FTP-Profil fehlt, ist mehrdeutig oder unvollständig.";
            var project = Get(section, "Projektordner"); var upload = Get(section, "Quellordner");
            var ready = Get(section, "Freigabedatei"); var app = Get(section, "Appname");
            var target = Get(section, "FTP-Zielverzeichnis");
            try { FtpTargetPath.Validate(target); } catch (ArgumentException) { issue ??= "FTP-Ziel noch offen oder ungültig."; }
            if (!Path.IsPathFullyQualified(project) || !Path.IsPathFullyQualified(upload) || !Path.IsPathFullyQualified(ready) || string.IsNullOrWhiteSpace(app)) issue ??= "Konkreter Releaseordner, Freigabedatei oder Appname fehlt.";
            projects.Add(new ImportProject(name, nick, project, Get(section, "GitHub-Repository"), profile.Length == 0 ? null : profile, target,
                upload, ready, app, Get(section, "Überwachung") == "aktiviert", issue));
        }
        if (projects.Select(p => p.Project).Distinct(StringComparer.OrdinalIgnoreCase).Count() != projects.Count) throw new InvalidDataException("Ein Projektordner ist mehrfach zugeordnet.");
        Source = new ImportedSource(path, Convert.ToHexString(SHA256.HashData(_bytes)), profiles, projects, issues);
    }

    private static string Get(Section section, params string[] keys) => keys.Select(k => section.Fields.GetValueOrDefault(k)).FirstOrDefault(v => v is not null) ?? "";

    public IReadOnlyList<FtpProfile> ProfilesFor(ImportProject project) => Source.Profiles.Where(p =>
        _sections.Single(s => s.Name == p.Name).Fields.GetValueOrDefault("Entwickler-Nick") == project.Nick).ToList();

    public IReadOnlyList<FtpProfile> ProfilesForEditing() => _sections
        .Where(s => !s.Name.StartsWith("Projektzuordnung:", StringComparison.Ordinal) && s.Fields.ContainsKey("Entwickler-Nick"))
        .Select(ProfileForEditing).ToList();

    private FtpProfile ProfileForEditing(Section section)
    {
        var complete = Source.Profiles.FirstOrDefault(p => p.Name == section.Name);
        if (complete is not null) return complete;
        var server = Get(section, "FTP-Server (LIVE)");
        var parsed = Uri.TryCreate(server.Contains("://") ? server : "ftp://" + server, UriKind.Absolute, out var uri)
            && uri.Scheme == "ftp" && uri.UserInfo.Length == 0;
        return new FtpProfile(section.Name, parsed ? uri!.Host : server, parsed ? uri!.Port : 21,
            Get(section, "FTP-Nutzer", "FTP-Benutzername", "Benutzername"), Get(section, "FTP-Passwort", "Passwort"));
    }

    public void SetAssignment(string projectName, FtpProfile profile, string target, bool automatic, CancellationToken cancellationToken = default)
    {
        target = FtpTargetPath.Validate(target);
        var project = Source.Projects.Single(p => p.Name == projectName);
        if (!ProfilesFor(project).Contains(profile)) throw new InvalidDataException("Projekt und ausgewählter Zugang stimmen nicht überein.");
        var section = _sections.Single(s => s.Name == "Projektzuordnung: " + projectName);
        var body = _text.Substring(section.Start, section.Length);
        if (ProfilesFor(project).Count > 1 || section.Fields.ContainsKey("FTP-Profil"))
        {
            var field = new Regex(@"(^- \*\*FTP-Profil:\*\*\s*`)[^`\r\n]*(`)", RegexOptions.Multiline);
            if (field.IsMatch(body)) body = field.Replace(body, m => m.Groups[1].Value + profile.Name + m.Groups[2].Value);
            else body = body.TrimEnd('\r', '\n') + (_text.Contains("\r\n") ? "\r\n" : "\n") + "- **FTP-Profil:** `" + profile.Name + "`" + (_text.Contains("\r\n") ? "\r\n\r\n" : "\n\n");
        }
        foreach (var (key, value) in new[] { ("FTP-Zielverzeichnis", target), ("Überwachung", automatic ? "aktiviert" : "deaktiviert") })
        {
            var expression = new Regex(@"(^- \*\*" + Regex.Escape(key) + @":\*\*\s*`)[^`\r\n]*(`)", RegexOptions.Multiline);
            if (expression.Matches(body).Count != 1) throw new InvalidDataException("Das Quellfeld ist nicht eindeutig vorhanden.");
            body = expression.Replace(body, m => m.Groups[1].Value + value + m.Groups[2].Value);
        }
        ReplaceSource(_text[..section.Start] + body + _text[(section.Start + section.Length)..], cancellationToken: cancellationToken);
    }

    public void SetProfile(FtpProfile original, FtpProfile updated, Action<ImportedSource>? validate = null, CancellationToken cancellationToken = default)
    {
        updated = updated.Normalize();
        if (!ProfilesForEditing().Contains(original) || updated.Name != original.Name)
            throw new InvalidDataException("Das importierte Profil muss seine eindeutige Identität behalten.");
        var section = _sections.Single(s => s.Name == original.Name);
        var changes = new List<(string, string)>();
        if (original.Server != updated.Server || original.Port != updated.Port)
            changes.Add(("FTP-Server (LIVE)", new UriBuilder("ftp", updated.Server, updated.Port).Uri.AbsoluteUri));
        if (original.User != updated.User) changes.Add((ExistingKey(section, "FTP-Nutzer", "FTP-Benutzername", "Benutzername"), updated.User));
        if (original.Password != updated.Password) changes.Add((ExistingKey(section, "FTP-Passwort", "Passwort"), updated.Password));
        ReplaceSection(section, changes, validate, cancellationToken);
    }

    public void SetProject(string name, DeploymentDefinition updated, Action<ImportedSource>? validate = null, CancellationToken cancellationToken = default)
    {
        if (updated.Name != name || !Source.Projects.Any(p => p.Name == name))
            throw new InvalidDataException("Die importierte Zuordnung muss ihren eindeutigen Namen behalten.");
        updated = updated.Normalize();
        var project = Source.Projects.Single(p => p.Name == name);
        if (!ProfilesFor(project).Any(p => p.Name == updated.Profile))
            throw new InvalidDataException("Das gewählte FTP-Profil gehört nicht zum Entwickler-Nick.");
        var section = _sections.Single(s => s.Name == "Projektzuordnung: " + name);
        ReplaceSection(section, [("Projektordner", updated.Project), ("Quellordner", updated.UploadDirectory!),
            ("Freigabedatei", updated.ReadyFile!), ("Appname", updated.AppName!), ("FTP-Profil", updated.Profile),
            ("FTP-Zielverzeichnis", updated.Root), ("Überwachung", updated.AutomaticUpload == true ? "aktiviert" : "deaktiviert")], validate, cancellationToken);
    }

    private static string ExistingKey(Section section, params string[] keys) => keys.FirstOrDefault(section.Fields.ContainsKey) ?? keys[0];

    private void ReplaceSection(Section section, IEnumerable<(string Key, string Value)> changes, Action<ImportedSource>? validate, CancellationToken cancellationToken)
    {
        var body = _text.Substring(section.Start, section.Length);
        foreach (var (key, value) in changes)
        {
            if (value is null || value.IndexOfAny(['`', '\r', '\n']) >= 0)
                throw new InvalidDataException("Quellfelder dürfen keine Backticks oder Zeilenumbrüche enthalten.");
            var expression = new Regex(@"(^- \*\*" + Regex.Escape(key) + @":\*\*[^\S\r\n]*`)[^`\r\n]*(`)", RegexOptions.Multiline | RegexOptions.IgnoreCase);
            if (expression.IsMatch(body)) body = expression.Replace(body, m => m.Groups[1].Value + value + m.Groups[2].Value);
            else
            {
                var placeholder = new Regex(@"(^- \*\*" + Regex.Escape(key) + @":\*\*[^\S\r\n]*)([^\r\n]*)", RegexOptions.Multiline | RegexOptions.IgnoreCase);
                if (placeholder.IsMatch(body))
                {
                    body = placeholder.Replace(body, m =>
                    {
                        var previous = m.Groups[2].Value;
                        var comment = previous.IndexOf("<!--", StringComparison.Ordinal);
                        return m.Groups[1].Value + "`" + value + "`" + (comment < 0 ? "" : " " + previous[comment..]);
                    });
                    continue;
                }
                var eol = _text.Contains("\r\n") ? "\r\n" : "\n";
                body = body.TrimEnd('\r', '\n') + eol + "- **" + key + ":** `" + value + "`" + eol + eol;
            }
        }
        ReplaceSource(_text[..section.Start] + body + _text[(section.Start + section.Length)..], validate, cancellationToken);
    }

    public void ReplaceSource(string text, Action<ImportedSource>? validate = null, CancellationToken cancellationToken = default)
    {
        using var mutex = new Mutex(false, "Local\\MyChannelImport-" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Source.SourcePath.ToUpperInvariant()))));
        var acquired = WaitHandle.WaitAny([mutex, cancellationToken.WaitHandle], TimeSpan.FromSeconds(5));
        if (acquired == WaitHandle.WaitTimeout) throw new IOException("Die Importdatei wird gerade bearbeitet.");
        if (acquired == 1) throw new OperationCanceledException(cancellationToken);
        var temporary = Source.SourcePath + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            cancellationToken.ThrowIfCancellationRequested();
            using var locked = new FileStream(Source.SourcePath, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
            using var original = new MemoryStream(); locked.CopyTo(original);
            if (!original.ToArray().AsSpan().SequenceEqual(_bytes)) throw new IOException("Die Quelldatei wurde geändert. Bitte erneut einlesen.");
            var bom = _bytes.AsSpan().StartsWith(Encoding.UTF8.GetPreamble());
            using (var output = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                // Die neue Klartextdatei erhält vor dem Schreiben dieselben Zugriffsrechte.
                new FileInfo(temporary).SetAccessControl(new FileInfo(Source.SourcePath).GetAccessControl());
                if (bom) output.Write(Encoding.UTF8.GetPreamble());
                output.Write(Encoding.UTF8.GetBytes(text)); output.Flush(flushToDisk: true);
            }
            var candidate = new MarkdownImport(temporary);
            validate?.Invoke(candidate.Source with { SourcePath = Source.SourcePath });
            cancellationToken.ThrowIfCancellationRequested();
            File.Replace(temporary, Source.SourcePath, null);
        }
        finally
        {
            // Kurzlebige Geheimniskopie, ausdrücklich kein Papierkorb.
            if (File.Exists(temporary)) File.Delete(temporary);
            mutex.ReleaseMutex();
        }
    }

    public void PauseAll(CancellationToken cancellationToken = default)
    {
        var text = _text;
        foreach (var section in _sections.Where(s => s.Name.StartsWith("Projektzuordnung:", StringComparison.Ordinal)).OrderByDescending(s => s.Start))
        {
            var body = text.Substring(section.Start, section.Length);
            body = Regex.Replace(body, @"(^- \*\*Überwachung:\*\*\s*`)[^`\r\n]*(`)", m => m.Groups[1].Value + "deaktiviert" + m.Groups[2].Value, RegexOptions.Multiline);
            text = text[..section.Start] + body + text[(section.Start + section.Length)..];
        }
        ReplaceSource(text, cancellationToken: cancellationToken);
    }
}
