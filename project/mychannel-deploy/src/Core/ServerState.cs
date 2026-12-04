namespace MyChannelDeploy.Core;

/// <summary>
/// The proven state of one FTP target. This type is deliberately in-memory only
/// and must never be serialized to the user's profile store.
/// </summary>
public sealed class ServerState
{
    public Dictionary<string, FileState> Files { get; } = new(StringComparer.Ordinal);

    public HashSet<string> Directories { get; } = new(StringComparer.Ordinal);
}
