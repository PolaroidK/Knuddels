using System.IO;
using Aufbereitung;
using Microsoft.Win32;

namespace MischWerk.Musikredaktion.Services;

// Übernimmt beim ersten Start Daten und Einstellungen der Kennung bis Version 1.2
// (Ordner %LOCALAPPDATA%\MischWerk\Musikredaktion, Registry-Schlüssel
// HKCU\Software\MischWerk\Musikredaktion, Autostart-Wert „MischWerk Musikredaktion“)
// an die Orte der Kennung de.solvex.musikredaktion und räumt die alten Einträge auf.
internal static class LegacyIdentityMigration
{
    internal const string RunPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
    internal const string PreferencesPath = @"Software\" + AppPaths.ProductId;
    internal const string AutostartValue = AppPaths.ProductId;
    internal const string LegacyPreferencesPath = @"Software\MischWerk\Musikredaktion";
    internal const string LegacyCompanyPath = @"Software\MischWerk";
    internal const string LegacyAutostartValue = "MischWerk Musikredaktion";
    internal const string LegacyInstanceName = "MischWerk.Musikredaktion";

    /// <summary>Übernimmt Datenordner und Registry-Einträge des angemeldeten Windows-Kontos.</summary>
    internal static void Run()
    {
        AppPaths.UseProductDataRoot(MoveDataDirectory(AppPaths.LegacyProductDataRoot, AppPaths.ProductDataRoot));
        try { MigrateRegistry(Registry.CurrentUser); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or System.Security.SecurityException)
        {
            // Der Autostart bleibt dann unter dem bisherigen Namen wirksam; der nächste Start versucht es erneut.
        }
    }

    /// <summary>
    /// Benennt den bisherigen Datenordner in einem Schritt um und liefert den für diesen Start
    /// gültigen Ordner. Ein belegter neuer Ort bleibt maßgeblich und der alte unberührt. Scheitert
    /// das Umbenennen (etwa durch geöffnete Dateien), gilt für diesen Start der bisherige Ordner.
    /// </summary>
    internal static string MoveDataDirectory(string legacy, string target)
    {
        if (!Directory.Exists(legacy)) return target;
        try
        {
            if (Directory.Exists(target))
            {
                if (Directory.EnumerateFileSystemEntries(target).Any()) return target;
                Directory.Delete(target);
            }
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            Directory.Move(legacy, target);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return Directory.Exists(legacy) ? legacy : target;
        }
        DeleteIfEmpty(Path.GetDirectoryName(legacy)!);
        return target;
    }

    /// <summary>Überträgt Einstellungen und Autostart unterhalb von <paramref name="root"/> (HKCU oder Testschlüssel).</summary>
    internal static void MigrateRegistry(RegistryKey root)
    {
        bool legacyPreferences;
        using (var legacy = root.OpenSubKey(LegacyPreferencesPath))
        {
            legacyPreferences = legacy is not null;
            if (legacy is not null)
            {
                using var current = root.CreateSubKey(PreferencesPath);
                CopyMissing(legacy, current);
            }
        }
        if (legacyPreferences)
        {
            root.DeleteSubKeyTree(LegacyPreferencesPath, throwOnMissingSubKey: false);
            using var company = root.OpenSubKey(LegacyCompanyPath);
            bool empty = company is not null && company.SubKeyCount == 0 && company.ValueCount == 0;
            company?.Dispose();
            if (empty) root.DeleteSubKey(LegacyCompanyPath, throwOnMissingSubKey: false);
        }
        using var run = root.OpenSubKey(RunPath, writable: true);
        if (run?.GetValue(LegacyAutostartValue) is string command)
        {
            if (run.GetValue(AutostartValue) is null) run.SetValue(AutostartValue, command, RegistryValueKind.String);
            run.DeleteValue(LegacyAutostartValue, throwOnMissingValue: false);
        }
    }

    static void CopyMissing(RegistryKey source, RegistryKey target)
    {
        foreach (string name in source.GetValueNames())
            if (target.GetValue(name) is null)
                target.SetValue(name, source.GetValue(name, null, RegistryValueOptions.DoNotExpandEnvironmentNames)!, source.GetValueKind(name));
        foreach (string name in source.GetSubKeyNames())
        {
            using var child = source.OpenSubKey(name)!;
            using var copy = target.CreateSubKey(name);
            CopyMissing(child, copy);
        }
    }

    static void DeleteIfEmpty(string directory)
    {
        try { if (Directory.Exists(directory) && !Directory.EnumerateFileSystemEntries(directory).Any()) Directory.Delete(directory); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
    }
}
