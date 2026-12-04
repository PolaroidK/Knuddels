using System.Runtime.InteropServices;
using System.Security.Principal;
using AntiExtremismusTool.Core;

namespace AntiExtremismusTool;

/// <summary>
/// Optionaler Anmeldestart als Windows-Aufgabe <see cref="AppIdentity.Id"/>. Eingerichtet wird er ausschließlich vom
/// bewusst gestarteten MSI-Setup, das die installierte EXE mit <c>--configure-autostart &lt;on|off|keep&gt; &lt;SID&gt;</c>
/// als SYSTEM aufruft: interaktive Anmeldung des installierenden Kontos ohne gespeichertes Kennwort, Start im
/// Infobereich (<c>--hidden</c>) und wie bisher mit höchstem Runlevel. <c>keep</c> übernimmt eine vorhandene Aufgabe –
/// auch unter den früheren Namen – auf den aktuellen Programmordner und dasselbe Konto; frühere Aufgaben werden
/// danach entfernt. Die Anwendung selbst verändert keine Aufgaben.
/// </summary>
public static class AutostartTask
{
    /// <summary>Frühere Aufgabennamen, unter anderem aus dem Inno-Setup bis Version 1.0.</summary>
    public static IReadOnlyList<string> LegacyNames { get; } = ["AntiExtremismusTool (AET)", "AntiExtremisTool (AET)", "Knuddels-Aussage (KAT)"];

    public enum Mode { On, Off, Keep }

    public static Mode ParseMode(string value) => value switch
    {
        "on" => Mode.On,
        "off" => Mode.Off,
        "keep" => Mode.Keep,
        _ => throw new ArgumentException("Unbekannte Anmeldestart-Auswahl: " + value),
    };

    /// <summary>Konto der neuen Aufgabe: bei <c>keep</c> das der vorhandenen Aufgabe, sonst das installierende Konto.</summary>
    public static string? SelectUser(Mode mode, string? existingUser, string installingUser) => mode switch
    {
        Mode.On => installingUser,
        Mode.Keep => string.IsNullOrWhiteSpace(existingUser) ? (existingUser is null ? null : installingUser) : existingUser,
        _ => null,
    };

    public static void Configure(Mode mode, string userSid, string executable)
    {
        var type = Type.GetTypeFromProgID("Schedule.Service", throwOnError: true)!;
        dynamic service = Activator.CreateInstance(type)!;
        service.Connect();
        dynamic folder = service.GetFolder("\\");
        string? existingUser = null;
        foreach (var name in LegacyNames.Prepend(AppIdentity.Id))
        {
            existingUser = TryGetUser(folder, name);
            if (existingUser is not null) break;
        }
        var user = SelectUser(mode, existingUser, ResolveAccount(userSid));
        if (user is not null) Register(service, folder, user, executable);
        else if (mode == Mode.Off) TryDelete(folder, AppIdentity.Id);
        foreach (var name in LegacyNames) TryDelete(folder, name);
    }

    private static string ResolveAccount(string sid)
    {
        try { return new SecurityIdentifier(sid).Translate(typeof(NTAccount)).Value; }
        catch (SystemException) { return sid; }
    }

    private static string? TryGetUser(dynamic folder, string name)
    {
        try
        {
            dynamic task = folder.GetTask(name);
            return (string?)task.Definition.Principal.UserId ?? "";
        }
        catch (COMException) { return null; }
    }

    private static void TryDelete(dynamic folder, string name)
    {
        try { folder.DeleteTask(name, 0); } catch (COMException) { }
    }

    private static void Register(dynamic service, dynamic folder, string user, string executable)
    {
        dynamic definition = service.NewTask(0);
        definition.RegistrationInfo.Author = "Solvex";
        definition.RegistrationInfo.Description = "AntiExtremismusTool bei der eigenen Windows-Anmeldung im Infobereich starten.";
        definition.Principal.UserId = user;
        definition.Principal.LogonType = 3; // TASK_LOGON_INTERACTIVE_TOKEN: ohne gespeichertes Kennwort
        definition.Principal.RunLevel = 1; // TASK_RUNLEVEL_HIGHEST wie im bisherigen Setup
        definition.Settings.ExecutionTimeLimit = "PT0S";
        definition.Settings.DisallowStartIfOnBatteries = false;
        definition.Settings.StopIfGoingOnBatteries = false;
        definition.Settings.MultipleInstances = 2; // TASK_INSTANCES_IGNORE_NEW
        dynamic trigger = definition.Triggers.Create(9); // TASK_TRIGGER_LOGON
        trigger.UserId = user;
        dynamic action = definition.Actions.Create(0); // TASK_ACTION_EXEC
        action.Path = executable;
        action.Arguments = "--hidden";
        action.WorkingDirectory = Path.GetDirectoryName(executable);
        folder.RegisterTaskDefinition(AppIdentity.Id, definition, 6, user, "", 3); // TASK_CREATE_OR_UPDATE
    }
}
