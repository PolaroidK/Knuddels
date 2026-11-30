using System.ComponentModel;
using System.Diagnostics;
using System.Security.Principal;

namespace KnuddelsHotkeys.Services;

public sealed class ElevationService
{
    public bool EnsureElevated(IEnumerable<string> arguments)
    {
        if (IsElevated())
        {
            return true;
        }

        var executable = Environment.ProcessPath;
        if (string.IsNullOrWhiteSpace(executable))
        {
            return false;
        }
        try
        {
            Process.Start(new ProcessStartInfo(executable)
            {
                UseShellExecute = true,
                Verb = "runas",
                Arguments = string.Join(' ', arguments.Select(Quote)),
            });
            return false;
        }
        catch (Win32Exception)
        {
            // A cancelled UAC dialog must never fall through to normal mode.
            return false;
        }
    }

    private static bool IsElevated()
    {
        using var identity = WindowsIdentity.GetCurrent();
        return new WindowsPrincipal(identity).IsInRole(WindowsBuiltInRole.Administrator);
    }

    private static string Quote(string value) => $"\"{value.Replace("\"", "\\\"", StringComparison.Ordinal)}\"";
}
