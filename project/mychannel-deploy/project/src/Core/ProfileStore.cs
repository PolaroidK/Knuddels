using System.IO;

namespace MyChannelDeploy.Core;

/// <summary>Account-private user-created FTP profiles, compatible with profiles.v1.</summary>
public sealed class ProfileStore
{
    public static string DefaultPath { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "MyChannel Deploy",
        "profiles.v1");

    private readonly string _path;

    public ProfileStore(string? path = null)
    {
        _path = path ?? DefaultPath;
    }

    public IReadOnlyList<FtpProfile> Load()
    {
        var profiles = DpapiJsonFile.Read(_path, () => new List<FtpProfile>(), 1);
        var normalized = profiles.Select(profile => profile.Normalize()).ToList();
        if (normalized.Select(profile => profile.Name).Distinct(StringComparer.OrdinalIgnoreCase).Count() != normalized.Count)
        {
            throw new InvalidDataException("Lokale FTP-Profile benötigen unterschiedliche Namen.");
        }

        return normalized;
    }

    public void Save(IEnumerable<FtpProfile> profiles)
    {
        ArgumentNullException.ThrowIfNull(profiles);
        var normalized = profiles.Select(profile => profile.Normalize()).ToList();
        if (normalized.Select(profile => profile.Name).Distinct(StringComparer.OrdinalIgnoreCase).Count() != normalized.Count)
        {
            throw new ArgumentException("Lokale FTP-Profile benötigen unterschiedliche Namen.", nameof(profiles));
        }

        DpapiJsonFile.Write(_path, normalized, version: 1);
    }
}
