using System.Diagnostics;
using System.Xml.Linq;
using KnuddelsHotkeys.Core;
using Microsoft.Win32;

namespace KnuddelsHotkeys.Services;

public interface IAutostartService
{
    bool IsEnabled();

    void SetEnabled(bool enabled);
}

/// <summary>
/// Autostart unter der Solvex-Kennung de.solvex.quickkeys: bevorzugt die erhöhte Anmeldeaufgabe des Installers,
/// sonst der Run-Wert im Benutzerzweig. Bis Version 1.0 verwendete Aufgaben- und Wertnamen bleiben bedienbar;
/// alte Run-Werte übernimmt <see cref="MigrateLegacyRunValues"/> beim Start.
/// </summary>
public sealed class WindowsAutostartService : IAutostartService
{
    private const string ApplicationKey = AppIdentity.Id;
    private static readonly IReadOnlyList<string> LegacyApplicationKeys = AppIdentity.LegacyAutostartNames;
    private readonly IScheduledTaskClient _tasks;
    private readonly IRunKeyStore _runKey;

    public WindowsAutostartService() : this(new ScheduledTaskClient(), new RegistryRunKeyStore()) { }

    internal WindowsAutostartService(IScheduledTaskClient tasks, IRunKeyStore runKey)
    {
        _tasks = tasks;
        _runKey = runKey;
    }

    private static IEnumerable<string> AllKeys => [ApplicationKey, .. LegacyApplicationKeys];

    public bool IsEnabled()
    {
        try
        {
            foreach (var name in AllKeys)
            {
                if (_tasks.TryGetEnabled(name) is { } scheduledState)
                {
                    return scheduledState;
                }
            }
            return AllKeys.Any(_runKey.HasValue);
        }
        catch (Exception exception) when (exception is InvalidOperationException or UnauthorizedAccessException)
        {
            return false;
        }
    }

    public void SetEnabled(bool enabled)
    {
        foreach (var name in AllKeys)
        {
            if (_tasks.TryGetEnabled(name) is not null)
            {
                _tasks.SetEnabled(name, enabled);
                return;
            }
        }
        if (enabled)
        {
            _runKey.SetValue(ApplicationKey, TrayCommand());
            DeleteLegacyRunValues();
        }
        else
        {
            foreach (var name in AllKeys)
            {
                _runKey.DeleteValue(name);
            }
        }
    }

    /// <summary>
    /// Ersetzt einen bis Version 1.0 geschriebenen Run-Wert durch den Wert der Solvex-Kennung. Der alte Wert wird
    /// erst entfernt, nachdem der neue geschrieben ist. Gibt zurück, ob ein alter Wert übernommen wurde.
    /// </summary>
    public bool MigrateLegacyRunValues() => MigrateLegacyRunValues(TrayCommand);

    internal bool MigrateLegacyRunValues(Func<string> command)
    {
        if (!LegacyApplicationKeys.Any(_runKey.HasValue))
        {
            return false;
        }
        if (!_runKey.HasValue(ApplicationKey))
        {
            _runKey.SetValue(ApplicationKey, command());
        }
        DeleteLegacyRunValues();
        return true;
    }

    private void DeleteLegacyRunValues()
    {
        foreach (var name in LegacyApplicationKeys)
        {
            _runKey.DeleteValue(name);
        }
    }

    private static string TrayCommand()
    {
        var executablePath = Environment.ProcessPath
            ?? throw new InvalidOperationException("Anwendungspfad konnte nicht bestimmt werden.");
        return $"\"{executablePath}\" --tray";
    }

    internal static bool ParseTaskEnabled(string xml)
    {
        try
        {
            var document = XDocument.Parse(xml);
            var enabled = document.Descendants().FirstOrDefault(element => element.Name.LocalName == "Enabled");
            return !string.Equals(enabled?.Value, "false", StringComparison.OrdinalIgnoreCase);
        }
        catch (Exception exception) when (exception is System.Xml.XmlException or ArgumentException)
        {
            throw new InvalidOperationException("Autostart-Aufgabe konnte nicht gelesen werden.", exception);
        }
    }
}

internal interface IScheduledTaskClient
{
    bool? TryGetEnabled(string taskName);

    void SetEnabled(string taskName, bool enabled);
}

internal sealed class ScheduledTaskClient : IScheduledTaskClient
{
    public bool? TryGetEnabled(string taskName)
    {
        var result = Execute("/Query", "/TN", taskName, "/XML");
        return result.ExitCode == 0 ? WindowsAutostartService.ParseTaskEnabled(result.StandardOutput) : null;
    }

    public void SetEnabled(string taskName, bool enabled)
    {
        var result = Execute("/Change", "/TN", taskName, enabled ? "/ENABLE" : "/DISABLE");
        if (result.ExitCode != 0)
        {
            throw new InvalidOperationException("Autostart-Aufgabe konnte nicht geändert werden.");
        }
    }

    private static ProcessResult Execute(params string[] arguments)
    {
        var startInfo = new ProcessStartInfo("schtasks.exe")
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        foreach (var argument in arguments)
        {
            startInfo.ArgumentList.Add(argument);
        }
        using var process = Process.Start(startInfo)
            ?? throw new InvalidOperationException("schtasks.exe konnte nicht gestartet werden.");
        var standardOutput = process.StandardOutput.ReadToEnd();
        process.StandardError.ReadToEnd();
        process.WaitForExit();
        return new ProcessResult(process.ExitCode, standardOutput);
    }
}

internal interface IRunKeyStore
{
    bool HasValue(string name);

    void SetValue(string name, string command);

    void DeleteValue(string name);
}

/// <summary>Run-Werte im Benutzerzweig; Tests übergeben einen eigenen Registry-Pfad statt des Windows-Run-Schlüssels.</summary>
internal sealed class RegistryRunKeyStore(string runKeyPath = RegistryRunKeyStore.WindowsRunKeyPath) : IRunKeyStore
{
    internal const string WindowsRunKeyPath = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";

    public bool HasValue(string name)
    {
        using var key = Registry.CurrentUser.OpenSubKey(runKeyPath);
        return key?.GetValue(name) is not null;
    }

    public void SetValue(string name, string command)
    {
        using var key = Registry.CurrentUser.CreateSubKey(runKeyPath);
        key.SetValue(name, command, RegistryValueKind.String);
    }

    public void DeleteValue(string name)
    {
        using var key = Registry.CurrentUser.CreateSubKey(runKeyPath);
        key.DeleteValue(name, throwOnMissingValue: false);
    }
}

internal sealed record ProcessResult(int ExitCode, string StandardOutput);
