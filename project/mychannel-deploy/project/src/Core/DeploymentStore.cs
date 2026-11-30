using System.IO;

namespace MyChannelDeploy.Core;

/// <summary>A named, indivisible project/profile/FTP-target assignment.</summary>
public sealed record DeploymentDefinition(
    string Name,
    string Project,
    string Profile,
    string Root,
    bool? AutomaticUpload = null,
    string? UploadDirectory = null, string? ReadyFile = null, string? AppName = null,
    string? ImportSource = null, string? ImportDigest = null)
{
    public DeploymentDefinition Normalize()
    {
        var name = Name?.Trim() ?? string.Empty;
        var project = Project?.Trim() ?? string.Empty;
        var profile = Profile?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(project) || string.IsNullOrWhiteSpace(profile))
        {
            throw new ArgumentException("Jede Bereitstellung benötigt einen Namen, ein Projekt und ein FTP-Profil.");
        }

        if (!Path.IsPathFullyQualified(project))
        {
            throw new ArgumentException("Der Projektordner muss ein absoluter Pfad sein.", nameof(Project));
        }

        if (ReadyFile is not null && (UploadDirectory is null || !Path.IsPathFullyQualified(UploadDirectory)
            || !Path.IsPathFullyQualified(ReadyFile) || string.IsNullOrWhiteSpace(AppName)))
            throw new ArgumentException("Freigabe, Appname und absoluter Uploadordner müssen gemeinsam angegeben werden.");
        return this with { Name = name, Project = Path.GetFullPath(project), Profile = profile, Root = FtpTargetPath.Validate(Root), AutomaticUpload = AutomaticUpload ?? true };
    }
}

public sealed record DeploymentSettings(IReadOnlyList<string> Projects, IReadOnlyList<DeploymentDefinition> Deployments);

/// <summary>
/// Local DPAPI storage for project paths and named deployments. Server state is
/// intentionally absent: every process starts with a fresh verified baseline.
/// </summary>
public sealed class DeploymentStore
{
    public static string DefaultPath { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "MyChannel Deploy",
        "projects.v1");

    private readonly string _path;

    public DeploymentStore(string? path = null)
    {
        _path = path ?? DefaultPath;
    }

    public DeploymentSettings Load()
    {
        var manual = LoadManual();
        return _path == DefaultPath ? Normalize(manual.Projects, manual.Deployments.Concat(new ImportStore().Deployments())) : manual;
    }

    public DeploymentSettings LoadManual()
    {
        var payload = DpapiJsonFile.Read(_path, () => new SettingsPayload(), 1, 2);
        return Normalize(payload.Projects ?? [], payload.Deployments ?? []);
    }

    public void Save(DeploymentSettings settings)
    {
        ArgumentNullException.ThrowIfNull(settings);
        var normalized = Normalize(settings.Projects, settings.Deployments.Where(d => d.ImportSource is null));
        // Version 2 and camelCase field names retain compatibility with the
        // Python release during migration. No snapshots are written.
        DpapiJsonFile.Write(_path, new SettingsPayload
        {
            Projects = normalized.Projects.ToList(),
            Deployments = normalized.Deployments.ToList(),
        }, version: 2);
    }

    private static DeploymentSettings Normalize(IEnumerable<string> projects, IEnumerable<DeploymentDefinition> deployments)
    {
        ArgumentNullException.ThrowIfNull(projects);
        ArgumentNullException.ThrowIfNull(deployments);
        var normalizedProjects = projects
            .Where(project => !string.IsNullOrWhiteSpace(project) && Path.IsPathFullyQualified(project))
            .Select(Path.GetFullPath)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        var normalizedDeployments = deployments.Select(deployment => deployment.Normalize()).ToList();
        if (normalizedDeployments.Select(deployment => deployment.Name).Distinct(StringComparer.OrdinalIgnoreCase).Count() != normalizedDeployments.Count)
        {
            throw new ArgumentException("Bereitstellungsnamen müssen unterschiedlich sein.", nameof(deployments));
        }

        var targets = normalizedDeployments
            .Select(deployment => (Project: deployment.Project, Profile: deployment.Profile, Root: deployment.Root))
            .Distinct(new DeploymentTargetComparer())
            .Count();
        if (targets != normalizedDeployments.Count)
        {
            throw new ArgumentException("Diese Projekt-/FTP-/Ziel-Zuordnung existiert bereits.", nameof(deployments));
        }

        return new DeploymentSettings(normalizedProjects, normalizedDeployments);
    }

    private sealed class SettingsPayload
    {
        public List<string>? Projects { get; init; }

        public List<DeploymentDefinition>? Deployments { get; init; }
    }

    private sealed class DeploymentTargetComparer : IEqualityComparer<(string Project, string Profile, string Root)>
    {
        public bool Equals((string Project, string Profile, string Root) x, (string Project, string Profile, string Root) y) =>
            string.Equals(x.Project, y.Project, StringComparison.OrdinalIgnoreCase)
            && string.Equals(x.Profile, y.Profile, StringComparison.OrdinalIgnoreCase)
            && string.Equals(x.Root, y.Root, StringComparison.OrdinalIgnoreCase);

        public int GetHashCode((string Project, string Profile, string Root) value) =>
            HashCode.Combine(
                StringComparer.OrdinalIgnoreCase.GetHashCode(value.Project),
                StringComparer.OrdinalIgnoreCase.GetHashCode(value.Profile),
                StringComparer.OrdinalIgnoreCase.GetHashCode(value.Root));
    }
}
