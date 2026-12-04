using System.Net;

namespace MyChannelDeploy.Core;

/// <summary>Turns known FTP protocol details into actionable German UI text.</summary>
public static class FtpErrorMessage
{
    private const int PassiveModeReply = 227;
    private const int CannotOpenDataConnectionReply = 425;

    public static string ForUser(Exception exception)
    {
        ArgumentNullException.ThrowIfNull(exception);

        return ContainsFtpStatus(exception, PassiveModeReply)
            ? "Die passive FTP-Datenverbindung konnte nicht eingerichtet werden. Der Server hat zwar einen Datenkanal angeboten, die Übertragung konnte aber nicht starten. Bitte den Abgleich erneut versuchen. Tritt das weiterhin auf, muss der FTP-Server beziehungsweise seine Firewall für passive FTP-Verbindungen geprüft werden."
            : ContainsFtpStatus(exception, CannotOpenDataConnectionReply)
                ? "Die FTP-Datenverbindung konnte nicht geöffnet werden. Der Server oder seine Firewall hat den Datenkanal abgelehnt. Bitte den Abgleich erneut versuchen. Tritt der Fehler weiterhin auf, müssen die passive FTP-Verbindung und die Firewall-Einstellungen des Servers geprüft werden."
            : exception.Message;
    }

    private static bool ContainsFtpStatus(Exception exception, int statusCode)
    {
        for (Exception? current = exception; current is not null; current = current.InnerException)
        {
            if (current is WebException { Response: FtpWebResponse response }
                && (int)response.StatusCode == statusCode)
            {
                return true;
            }

            // Some .NET FTP failures do not retain FtpWebResponse. Match the
            // protocol code rather than the English status text so localized
            // runtime messages are covered too. Depending on the runtime,
            // the code is reported with or without parentheses.
            if (current.Message.Contains($": {statusCode}", StringComparison.Ordinal)
                || current.Message.Contains($": ({statusCode})", StringComparison.Ordinal))
            {
                return true;
            }
        }

        return false;
    }
}
