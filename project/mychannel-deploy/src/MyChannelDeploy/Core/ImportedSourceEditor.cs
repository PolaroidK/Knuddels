using System.IO;

namespace MyChannelDeploy.Core;

/// <summary>Gezieltes Rückschreiben mit Konfliktprüfung und dauerhaft pausiertem Zwischenstand.</summary>
public sealed class ImportedSourceEditor(ImportStore imports, ProfileStore profiles, DeploymentStore deployments)
{
    public MarkdownImport Read()
    {
        var stored = imports.Load() ?? throw new InvalidDataException("Keine gespeicherte Importquelle vorhanden.");
        var document = new MarkdownImport(stored.SourcePath);
        if (document.Source.Sha256 != stored.Sha256)
            throw new IOException("Die Importquelle wurde geändert. Bitte zuerst erneut einlesen und übernehmen.");
        return document;
    }

    public void SaveProfile(FtpProfile original, FtpProfile updated, CancellationToken cancellationToken = default)
    {
        updated = updated.Normalize();
        var document = Read();
        var local = profiles.Load().FirstOrDefault(p => p.Name.Equals(original.Name, StringComparison.OrdinalIgnoreCase));
        if (local is not null && local != updated)
            throw new InvalidDataException("Das Profil ist zusätzlich manuell gespeichert. Die doppelte Herkunft zuerst auflösen.");
        Commit(document, validate => document.SetProfile(original, updated, validate, cancellationToken), cancellationToken: cancellationToken);
    }

    public void SaveProject(string name, DeploymentDefinition updated, bool verifiedAutomatic = false, CancellationToken cancellationToken = default)
    {
        var document = Read();
        if (updated.ImportDigest != document.Source.Sha256)
            throw new IOException("Die Zuordnung wurde seit dem Öffnen geändert. Bitte erneut öffnen.");
        if (updated.AutomaticUpload == true && !verifiedAutomatic)
            throw new InvalidDataException("Vor dem Aktivieren muss das FTP-Ziel erneut geprüft werden.");
        Commit(document, validate => document.SetProject(name, updated, validate, cancellationToken), name, verifiedAutomatic && updated.AutomaticUpload == true, cancellationToken);
    }

    private void Validate(ImportedSource candidate)
    {
        imports.Validate(candidate);
        var manualProfiles = profiles.Load();
        foreach (var profile in candidate.Profiles)
            if (manualProfiles.Any(p => p.Name.Equals(profile.Name, StringComparison.OrdinalIgnoreCase) && p != profile))
                throw new InvalidDataException("Ein gleichnamiges manuelles Profil hat andere Zugangsdaten.");
        var manual = deployments.LoadManual().Deployments;
        foreach (var project in candidate.Projects)
        {
            if (manual.Any(d => d.Name.Equals(project.Name, StringComparison.OrdinalIgnoreCase) || d.Project.Equals(project.Project, StringComparison.OrdinalIgnoreCase)))
                throw new InvalidDataException("Eine manuelle Zuordnung verwendet bereits diesen Namen oder Projektordner.");
            var importedProfile = candidate.Profiles.FirstOrDefault(p => p.Name == project.Profile);
            if (importedProfile is not null && manual.Any(d => d.Root.Equals(project.Target, StringComparison.OrdinalIgnoreCase) &&
                manualProfiles.Any(p => p.Name == d.Profile && p.Server.Equals(importedProfile.Server, StringComparison.OrdinalIgnoreCase) && p.Port == importedProfile.Port && p.User == importedProfile.User)))
                throw new InvalidDataException("Das FTP-Konto und Ziel wird bereits durch eine manuelle Zuordnung verwendet.");
        }
    }

    private void Commit(MarkdownImport document, Action<Action<ImportedSource>> write, string? selectedProject = null, bool automatic = false, CancellationToken cancellationToken = default)
    {
        var previous = imports.Load()!;
        if (previous.Sha256 != document.Source.Sha256) throw new IOException("Der Importstand wurde geändert. Bitte erneut öffnen.");
        cancellationToken.ThrowIfCancellationRequested();
        imports.Save(previous with { Projects = previous.Projects.Select(p => p with { AutomaticUpload = false }).ToList() });
        write(Validate);
        var fresh = new MarkdownImport(previous.SourcePath).Source;
        imports.Save(fresh with { Projects = fresh.Projects.Select(p => p with { AutomaticUpload = !cancellationToken.IsCancellationRequested && (p.Name == selectedProject ? automatic :
            previous.Projects.Any(old => old == p && old.AutomaticUpload) &&
            previous.Profiles.Any(old => old.Name == p.Profile && fresh.Profiles.Contains(old))) }).ToList() });
    }
}
