using System.IO;
using System.Text;
using MyChannelDeploy.Core;

namespace MyChannelDeploy.Tests;

/// <summary>Gezieltes Rückschreiben importierter Profile und Zuordnungen in die private ftp.md.</summary>
public sealed class ImportedEditingTests
{
    [Fact(DisplayName = "Profiländerungen schreiben nur gewählte Felder zurück und erhalten UTF-8-BOM, Zeilenenden und fremde Bytes"), Trait(Kategorie.Name, Kategorie.Import)]
    public static void ProfilfelderGezielt()
    {
        foreach (var eol in new[] { "\n", "\r\n" })
        foreach (var bom in new[] { false, true })
        {
            using var f = new Fixture(eol, bom);
            var before = File.ReadAllBytes(f.Source);
            var original = f.Imports.Load()!.Profiles.Single();
            f.Editor.SaveProfile(original, original with { User = "neu$1", Password = "geändert$2", Port = 2121 });
            var expected = f.Text.Replace("`synthetisch`", "`neu$1`").Replace("`nur-synthetisch`", "`geändert$2`")
                .Replace("`ftp://example.invalid:21/`", "`ftp://example.invalid:2121/`");
            Check(File.ReadAllBytes(f.Source).SequenceEqual(f.Bytes(expected)), "Nur die gewählten Profilfelder dürfen sich ändern; BOM, Zeilenenden, Kommentare und fremde Konten bleiben erhalten.");
            Check(!f.Imports.Load()!.Projects.Single().AutomaticUpload, "Geänderte Zugangsdaten müssen die Zuordnung pausieren.");
            Check(f.Imports.Load()!.Profiles.Single().Password == "geändert$2" && f.Profiles.Load().Count == 0, "Importprofile müssen zusammen mit der Quelle im Importspeicher bleiben.");
            Check(!File.ReadAllText(f.ImportPath).Contains("geändert$2"), "Der DPAPI-Speicher darf kein Klartextpasswort enthalten.");
            Check(!Directory.EnumerateFiles(f.Root, "*.tmp").Any(), "Keine temporäre Klartextkopie darf zurückbleiben.");
        }
    }

    [Fact(DisplayName = "Fremde Änderungen, Schreibsperren, Markdown-Injektion und widersprüchliche Konten blockieren das Rückschreiben"), Trait(Kategorie.Name, Kategorie.Import)]
    public static void UnsicheresRueckschreibenBlockiert()
    {
        using (var f = new Fixture())
        {
            var original = f.Imports.Load()!.Profiles.Single(); var before = File.ReadAllBytes(f.Source);
            Fails(() => f.Editor.SaveProfile(original, original with { Password = "ungültig`\n## Angriff" }));
            Check(File.ReadAllBytes(f.Source).SequenceEqual(before), "Ungültige Markdownwerte dürfen die Quelle nicht verändern.");
            File.AppendAllText(f.Source, "\nFremde Änderung"); before = File.ReadAllBytes(f.Source);
            Fails(() => f.Editor.SaveProfile(original, original with { User = "anders" }));
            Check(File.ReadAllBytes(f.Source).SequenceEqual(before), "Eine fremde Quelländerung bleibt erhalten.");
        }
        using (var f = new Fixture())
        {
            var original = f.Imports.Load()!.Profiles.Single(); var before = File.ReadAllBytes(f.Source);
            using (var locked = new FileStream(f.Source, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
                Fails(() => f.Editor.SaveProfile(original, original with { User = "anders" }));
            Check(File.ReadAllBytes(f.Source).SequenceEqual(before), "Eine gesperrte Quelle bleibt unverändert.");
            f.Profiles.Save([original]);
            Fails(() => f.Editor.SaveProfile(original, original with { Password = "anders" }));
            Check(File.ReadAllBytes(f.Source).SequenceEqual(before), "Doppelte widersprüchliche Profilherkunft darf nicht teilweise überschrieben werden.");
        }
    }

    [Fact(DisplayName = "Alle Zuordnungsfelder schreiben zurück; veraltete Editoren, ungeprüfte Aktivierung und Zielkollisionen blockieren"), Trait(Kategorie.Name, Kategorie.Import)]
    public static void ZuordnungsfelderGezielt()
    {
        using (var f = new Fixture())
        {
            File.WriteAllText(f.Source, f.Text.Replace("## Unvollständig\n", "## Unvollständig\n- **FTP-Server (LIVE):** `ftp://example.invalid:2121/`\n"));
            f.Imports.Save(new MarkdownImport(f.Source).Source);
            var draft = f.Editor.Read().ProfilesForEditing().Single(p => p.Name == "Unvollständig");
            Check(draft.Port == 2121, "Auch unvollständige Profile müssen ihren vorhandenen Serverport anzeigen.");
            f.Editor.SaveProfile(draft, draft with { User = "ergänzt", Password = "ergänzt" });
            var fresh = new MarkdownImport(f.Source);
            Check(fresh.Source.Profiles.Count == 2 && fresh.Source.Profiles.Any(p => p.Name == "Unvollständig" && p.Port == 2121), "Auch unvollständige Kontoabschnitte müssen ohne Portänderung ergänzbar sein.");
            Check(!File.ReadAllText(f.Source).Contains("_offen_"), "Ein ergänzter Platzhalter wird gezielt ersetzt.");
        }
        using (var f = new Fixture())
        {
            var stored = f.Imports.Load()!; var project = stored.Projects.Single();
            var updated = new DeploymentDefinition(project.Name, Path.Combine(f.Root, "Neues Projekt"), project.Profile!, "/ftp/neu", false,
                Path.Combine(f.Root, "Release"), Path.Combine(f.Root, "Freigabe.json"), "Neue App", f.Source, stored.Sha256);
            f.Editor.SaveProject(project.Name, updated);
            var fresh = f.Imports.Load()!;
            Check(fresh.Projects.Count == 1 && fresh.Projects.Single().Project == updated.Project, "Eine Pfadänderung darf keine veraltete zweite Zuordnung hinterlassen.");
            Check(fresh.Projects.Single().AppName == "Neue App" && fresh.Projects.Single().Target == "/ftp/neu" && !fresh.Projects.Single().AutomaticUpload,
                "Release, Appname und Ziel müssen aus der Quelle wiederherstellbar und pausiert sein.");
            var before = File.ReadAllBytes(f.Source);
            Fails(() => f.Editor.SaveProject(project.Name, updated));
            Check(File.ReadAllBytes(f.Source).SequenceEqual(before), "Ein veralteter Editor darf keinen neueren Stand überschreiben.");
            updated = updated with { ImportDigest = fresh.Sha256, AutomaticUpload = true };
            Fails(() => f.Editor.SaveProject(project.Name, updated));
            f.Editor.SaveProject(project.Name, updated, verifiedAutomatic: true);
            Check(f.Imports.Load()!.Projects.Single().AutomaticUpload, "Ausdrückliche Aktivierung nach geprüftem Ziel muss erhalten bleiben.");
        }
        using (var f = new Fixture())
        {
            var old = f.Imports.Load()!; var project = old.Projects.Single();
            f.Deployments.Save(new([], [new("Manuell", Path.Combine(f.Root, "Anderes Projekt"), "Konto", "/ftp/kollision", false)]));
            f.Profiles.Save([old.Profiles.Single()]);
            var before = File.ReadAllBytes(f.Source);
            Fails(() => f.Editor.SaveProject(project.Name, new(project.Name, project.Project, "Konto", "/ftp/kollision", false,
                project.UploadDirectory, project.ReadyFile, project.AppName, f.Source, old.Sha256)));
            Check(File.ReadAllBytes(f.Source).SequenceEqual(before) && !f.Imports.Load()!.Projects.Single().AutomaticUpload,
                "Eine Zielkollision muss vor dem Quelltausch blockieren und den Zwischenstand pausiert lassen.");
        }
    }

    private static void Fails(Action action)
    {
        try { action(); } catch (Exception error) when (error is IOException or InvalidDataException or ArgumentException or InvalidOperationException) { return; }
        throw new Exception("Ungültiges Rückschreiben wurde nicht verhindert.");
    }
    private static void Check(bool value, string message) { if (!value) throw new Exception(message); }

    private sealed class Fixture : IDisposable
    {
        internal string Root { get; } = Path.Combine(Path.GetTempPath(), "mychannel-edit-" + Guid.NewGuid().ToString("N"));
        internal string Source => Path.Combine(Root, "ftp.md");
        internal string ImportPath => Path.Combine(Root, "imports.v1");
        internal ImportStore Imports { get; }
        internal ProfileStore Profiles { get; }
        internal DeploymentStore Deployments { get; }
        internal ImportedSourceEditor Editor => new(Imports, Profiles, Deployments);
        internal string Text { get; }
        private readonly bool _bom;
        internal Fixture(string eol = "\n", bool bom = false)
        {
            _bom = bom; Directory.CreateDirectory(Root);
            Text = ($"# Konten\n## Konto\n- **Entwickler-Nick:** `Testnick`\n- **FTP-Benutzername:** `synthetisch` <!-- bleibt -->\n- **Passwort:** `nur-synthetisch`\n- **FTP-Server (LIVE):** `ftp://example.invalid:21/`\n\n## Unvollständig\n- **Entwickler-Nick:** `Anderer Nick`\n- **FTP-Passwort:** _offen_\n\n# Projekte\n## Projektzuordnung: Test-App\n- **Entwickler-Nick:** `Testnick`\n- **Projektordner:** `{Root}`\n- **Quellordner:** `{Path.Combine(Root, "App")}`\n- **Freigabedatei:** `{Path.Combine(Root, "ready.json")}`\n- **Appname:** `Test-App`\n- **FTP-Zielverzeichnis:** `/ftp/test`\n- **Überwachung:** `aktiviert`\n\n> Grüße bleiben erhalten.\n").Replace("\n", eol);
            File.WriteAllBytes(Source, Bytes(Text));
            Imports = new(ImportPath); Profiles = new(Path.Combine(Root, "profiles.v1")); Deployments = new(Path.Combine(Root, "projects.v1"));
            Imports.Save(new MarkdownImport(Source).Source);
        }
        internal byte[] Bytes(string text) => (_bom ? Encoding.UTF8.GetPreamble() : []).Concat(Encoding.UTF8.GetBytes(text)).ToArray();
        public void Dispose() => TestWorkspace.Delete(Root);
    }
}
