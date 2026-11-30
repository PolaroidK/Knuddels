namespace MyChannelDeploy.Core;

/// <summary>Content state proven by a local hash or a complete FTP download.</summary>
public sealed record FileState
{
    public FileState(long size, string sha256)
    {
        if (size < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(size));
        }

        // An empty hash is the intentional marker for a size mismatch during
        // an FTP baseline. It is never treated as proof of equal content.
        if (sha256 is null)
        {
            throw new ArgumentException("Ein SHA-256-Hash ist erforderlich.", nameof(sha256));
        }

        Size = size;
        Sha256 = sha256;
    }

    public long Size { get; }

    public string Sha256 { get; }
}
