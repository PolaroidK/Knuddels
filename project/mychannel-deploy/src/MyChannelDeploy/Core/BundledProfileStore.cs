using System.Text.Json;
using System.IO;

namespace MyChannelDeploy.Core;

/// <summary>
/// Reads the optional profile package embedded into a private published build.
/// The source file exists only in the temporary publish directory.
/// </summary>
public sealed class BundledProfileStore
{
    private static readonly JsonSerializerOptions SerializerOptions = new() { PropertyNameCaseInsensitive = true };
    private readonly string _path;

    public BundledProfileStore(string? path = null)
    {
        _path = path ?? Path.Combine(AppContext.BaseDirectory, "ftp_profiles.json");
    }

    public IReadOnlyList<FtpProfile> Load()
    {
        if (!File.Exists(_path))
        {
            return [];
        }

        try
        {
            var profiles = JsonSerializer.Deserialize<List<FtpProfile>>(File.ReadAllText(_path), SerializerOptions)
                ?? throw new InvalidDataException("Ungültige eingebettete Profilpakete.");
            return profiles.Select(profile => profile.Normalize()).ToList();
        }
        catch (Exception exception) when (exception is IOException or JsonException or ArgumentException)
        {
            throw new InvalidDataException($"Eingebettete FTP-Profile können nicht gelesen werden: {exception.Message}", exception);
        }
    }
}

public static class ProfileCatalog
{
    /// <summary>Lokale und ausdrücklich importierte Profile; keine Konten aus dem Installationspaket.</summary>
    public static IReadOnlyList<FtpProfile> Load(ProfileStore? profiles = null, ImportStore? imports = null)
    {
        var result = new List<FtpProfile>();
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var profile in (profiles ?? new ProfileStore()).Load().Concat((imports ?? new ImportStore()).Load()?.Profiles ?? []))
        {
            if (names.Add(profile.Name))
            {
                result.Add(profile);
            }
            else if (result.Single(p => p.Name.Equals(profile.Name, StringComparison.OrdinalIgnoreCase)) != profile)
            {
                throw new InvalidDataException("Gleichnamige Profile mit unterschiedlichen Zugangsdaten müssen vor der Übertragung geklärt werden.");
            }
        }

        return result;
    }
}
