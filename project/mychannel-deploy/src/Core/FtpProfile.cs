namespace MyChannelDeploy.Core;

public sealed record FtpProfile(string Name, string Server, int Port, string User, string Password, string Root = "/")
{
    public override string ToString() => Name;

    public FtpProfile Normalize()
    {
        var name = Name?.Trim() ?? string.Empty;
        var serverValue = Server?.Trim() ?? string.Empty;
        var user = User?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(serverValue) || string.IsNullOrWhiteSpace(user) || string.IsNullOrEmpty(Password))
        {
            throw new ArgumentException("Profilname, FTP-Server, Benutzername und Passwort müssen ausgefüllt sein.");
        }

        if (!Uri.TryCreate(serverValue.Contains("://", StringComparison.Ordinal) ? serverValue : $"ftp://{serverValue}", UriKind.Absolute, out var uri)
            || uri.Scheme != "ftp" || string.IsNullOrWhiteSpace(uri.Host))
        {
            throw new ArgumentException("Bitte einen gültigen FTP-Server eingeben. Dieser Transport unterstützt kein FTPS oder SFTP.", nameof(Server));
        }

        var port = Port == 0 ? (uri.IsDefaultPort ? 21 : uri.Port) : Port;
        if (port is < 1 or > 65535)
        {
            throw new ArgumentOutOfRangeException(nameof(Port), "Der FTP-Port muss zwischen 1 und 65535 liegen.");
        }

        return new FtpProfile(name, uri.Host, port, user, Password, "/");
    }
}
