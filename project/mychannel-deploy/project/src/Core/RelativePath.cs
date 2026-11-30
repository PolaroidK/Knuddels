namespace MyChannelDeploy.Core;

public static class RelativePath
{
    /// <summary>Returns a traversal-free relative POSIX path suitable for FTP.</summary>
    public static string Validate(string value)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(value);
        var normalized = value.Replace('\\', '/');
        if (normalized.StartsWith("/", StringComparison.Ordinal) || normalized.Contains("//", StringComparison.Ordinal))
        {
            throw new ArgumentException($"Unsicherer relativer Pfad: {value}", nameof(value));
        }

        var segments = normalized.Split('/');
        if (segments.Length == 0 || segments.Any(segment => string.IsNullOrWhiteSpace(segment) || segment is "." or ".."))
        {
            throw new ArgumentException($"Unsicherer relativer Pfad: {value}", nameof(value));
        }

        return normalized;
    }
}
