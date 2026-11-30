using System.IO;
using System.Security.Cryptography;

namespace MyChannelDeploy.Core;

public sealed class ImportStore(string? path = null)
{
    private readonly string _path = path ?? DefaultPath;
    public static string DefaultPath => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MyChannel Deploy", "imports.v1");
    public ImportedSource? Load() => DpapiJsonFile.Read<ImportedSource?>(_path, () => null, 1);
    public void Save(ImportedSource source)
    {
        var previous = Load();
        if (previous is not null)
            source = source with { Projects = source.Projects.Concat(previous.Projects
                .Where(old => !source.Projects.Any(p => p.Project.Equals(old.Project, StringComparison.OrdinalIgnoreCase) || p.Name.Equals(old.Name, StringComparison.OrdinalIgnoreCase)))
                .Select(old => old with { AutomaticUpload = false, Issue = "Projekt nicht mehr in der aktuellen Quelle enthalten." })).ToList() };
        // Alle Daten gemeinsam verschlüsselt übernehmen, niemals getrennte Profil-/Projektteilerfolge.
        foreach (var profile in _path == DefaultPath ? source.Profiles : [])
        {
            var existing = new ProfileStore().Load().FirstOrDefault(p => p.Name.Equals(profile.Name, StringComparison.OrdinalIgnoreCase));
            if (existing is not null && existing != profile) throw new InvalidDataException("Ein gleichnamiges lokales Profil hat andere Zugangsdaten.");
        }
        Validate(source);
        DpapiJsonFile.Write(_path, source, 1);
    }
    public void Validate(ImportedSource source) => ValidateTargets(source, _path == DefaultPath);
    public static void ValidateTargets(ImportedSource source, bool includeManual = true)
    {
        var targets = source.Projects.Where(p => p.Issue is null).Select(p =>
        {
            var profile = source.Profiles.Single(f => f.Name == p.Profile);
            return $"{profile.Server.ToUpperInvariant()}:{profile.Port}:{profile.User}:{p.Target}";
        }).ToList();
        if (targets.Distinct(StringComparer.OrdinalIgnoreCase).Count() != targets.Count) throw new InvalidDataException("Dasselbe FTP-Konto und Ziel ist mehreren Projekten zugeordnet.");
        if (!includeManual) return;
        var manual = new DeploymentStore().LoadManual();
        if (manual.Deployments.Any(d => source.Projects.Any(p => p.Project.Equals(d.Project, StringComparison.OrdinalIgnoreCase))))
            throw new InvalidDataException("Ein importiertes Projekt besitzt bereits eine manuelle Zuordnung. Diese zuerst ausdrücklich auflösen.");
        var manualProfiles = new ProfileStore().Load();
        foreach (var deployment in manual.Deployments)
        {
            var profile = manualProfiles.FirstOrDefault(p => p.Name.Equals(deployment.Profile, StringComparison.OrdinalIgnoreCase));
            if (profile is not null && targets.Contains($"{profile.Server.ToUpperInvariant()}:{profile.Port}:{profile.User}:{deployment.Root}", StringComparer.OrdinalIgnoreCase))
                throw new InvalidDataException("Das FTP-Konto und Ziel wird bereits durch eine manuelle Zuordnung verwendet.");
        }
    }
    public IReadOnlyList<DeploymentDefinition> Deployments()
    {
        var source = Load();
        return source?.Projects.Where(p => p.Issue is null).Select(p => new DeploymentDefinition(p.Name, p.Project, p.Profile!, p.Target,
            p.AutomaticUpload, p.UploadDirectory, p.ReadyFile, p.AppName, source.SourcePath, source.Sha256).Normalize()).ToList() ?? [];
    }
    public static void VerifySource(DeploymentDefinition deployment)
    {
        if (deployment.ImportSource is null) return;
        ReadyRelease.RejectLinks(deployment.ImportSource);
        using var stream = File.OpenRead(deployment.ImportSource);
        if (!Convert.ToHexString(SHA256.HashData(stream)).Equals(deployment.ImportDigest, StringComparison.Ordinal))
            throw new InvalidDataException("Importquelle geändert oder entfernt. Zuordnungen bleiben bis zum erneuten Import pausiert.");
    }
}
