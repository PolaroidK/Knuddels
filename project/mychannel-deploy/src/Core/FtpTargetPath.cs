namespace MyChannelDeploy.Core;

public static class FtpTargetPath
{
    /// <summary>Allows only a direct application folder below /ftp.</summary>
    public static string Validate(string value)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(value);
        var normalized = value.Replace('\\', '/');
        var segments = normalized.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (!normalized.StartsWith("/", StringComparison.Ordinal) || segments.Length != 2 || !string.Equals(segments[0], "ftp", StringComparison.Ordinal) || segments.Any(segment => segment is "." or ".."))
        {
            throw new ArgumentException($"Ungültiger FTP-Zielordner: {value}", nameof(value));
        }

        return $"/ftp/{segments[1]}";
    }
}
