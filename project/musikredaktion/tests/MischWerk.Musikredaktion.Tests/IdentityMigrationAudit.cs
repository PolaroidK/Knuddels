using System.IO;
using Microsoft.Win32;
using MischWerk.Musikredaktion.Services;

// Übernahme der Kennung bis Version 1.2 nach de.solvex.musikredaktion. Ausschließlich
// Temp-Verzeichnisse unter dem Prüfordner und ein eigener Test-Registry-Schlüssel.
internal static partial class Program
{
    private static void IdentityMigrationAudit()
    {
        DataDirectoryMigrationAudit();
        RegistryMigrationAudit();
        LegacyInstanceAudit();
    }

    private static void DataDirectoryMigrationAudit()
    {
        string root = Path.Combine(_root, "Kennungsübernahme");
        string legacyParent = Path.Combine(root, "MischWerk"), legacy = Path.Combine(legacyParent, "Musikredaktion");
        string target = Path.Combine(root, "de.solvex.musikredaktion");
        void Profile(string directory)
        {
            Directory.CreateDirectory(Path.Combine(directory, "Aufbereitung"));
            File.WriteAllText(Path.Combine(directory, "music-folders.json"), "{\"MusicFolderPath\":\"C:\\\\Synthetisch\"}");
            File.WriteAllBytes(Path.Combine(directory, "session.bin"), [1, 2, 3]);
            File.WriteAllText(Path.Combine(directory, "Aufbereitung", "Einstellungen.json"), "{}");
        }

        Profile(legacy);
        Check(LegacyIdentityMigration.MoveDataDirectory(legacy, target) == target
            && File.ReadAllBytes(Path.Combine(target, "session.bin")).SequenceEqual(new byte[] { 1, 2, 3 })
            && File.Exists(Path.Combine(target, "Aufbereitung", "Einstellungen.json"))
            && File.ReadAllText(Path.Combine(target, "music-folders.json")).Contains("Synthetisch"),
            "Kennungsübernahme: bisheriger Datenordner wird vollständig an den neuen Ort übernommen");
        Check(!Directory.Exists(legacy) && !Directory.Exists(legacyParent),
            "Kennungsübernahme: bisheriger Datenordner und leerer Herstellerordner sind nach erfolgreicher Übernahme entfernt");
        Check(LegacyIdentityMigration.MoveDataDirectory(legacy, target) == target && File.Exists(Path.Combine(target, "session.bin")),
            "Kennungsübernahme: ein zweiter Start ohne Altstand verwendet unverändert den neuen Ort");

        Directory.Delete(target, true);
        Profile(legacy);
        Directory.CreateDirectory(Path.Combine(legacyParent, "Verwaltung"));
        Directory.CreateDirectory(target);
        Check(LegacyIdentityMigration.MoveDataDirectory(legacy, target) == target && File.Exists(Path.Combine(target, "session.bin"))
            && Directory.Exists(Path.Combine(legacyParent, "Verwaltung")),
            "Kennungsübernahme: ein leerer neuer Ordner hindert die Übernahme nicht, Daten anderer Programme im Herstellerordner bleiben");

        Directory.Delete(target, true);
        Profile(legacy);
        Directory.CreateDirectory(target);
        File.WriteAllText(Path.Combine(target, "music-folders.json"), "{}");
        Check(LegacyIdentityMigration.MoveDataDirectory(legacy, target) == target
            && File.ReadAllText(Path.Combine(target, "music-folders.json")) == "{}" && File.Exists(Path.Combine(legacy, "session.bin")),
            "Kennungsübernahme: ein belegter neuer Ort bleibt maßgeblich und der Altstand unberührt");

        Directory.Delete(target, true);
        string resultWhileLocked;
        using (new FileStream(Path.Combine(legacy, "session.bin"), FileMode.Open, FileAccess.Read, FileShare.None))
            resultWhileLocked = LegacyIdentityMigration.MoveDataDirectory(legacy, target);
        Check(resultWhileLocked == legacy && File.Exists(Path.Combine(legacy, "session.bin")) && !Directory.Exists(target),
            "Kennungsübernahme: bei geöffneten Dateien arbeitet der Start am bisherigen Ort weiter, ohne Teilkopie");
        Check(LegacyIdentityMigration.MoveDataDirectory(legacy, target) == target && File.Exists(Path.Combine(target, "session.bin")),
            "Kennungsübernahme: der nächste Start holt die Übernahme nach");
    }

    private static void RegistryMigrationAudit()
    {
        const string testParent = @"Software\de.solvex.musikredaktion.Tests";
        string testPath = testParent + @"\" + Guid.NewGuid().ToString("N");
        try
        {
            using (var root = Registry.CurrentUser.CreateSubKey(testPath))
            {
                using (var legacy = root.CreateSubKey(LegacyIdentityMigration.LegacyPreferencesPath))
                    legacy.SetValue("AutostartConfigured", 1, RegistryValueKind.DWord);
                using (var run = root.CreateSubKey(LegacyIdentityMigration.RunPath))
                {
                    run.SetValue(LegacyIdentityMigration.LegacyAutostartValue, "\"C:\\Synthetisch\\MischWerk.Musikredaktion.exe\" --tray");
                    run.SetValue("Fremdes Programm", "fremd.exe");
                }
                LegacyIdentityMigration.MigrateRegistry(root);
                using (var current = root.OpenSubKey(LegacyIdentityMigration.PreferencesPath))
                    Check(current?.GetValue("AutostartConfigured") is 1 && current.GetValueKind("AutostartConfigured") == RegistryValueKind.DWord,
                        "Kennungsübernahme: Einstellungen werden in den Registry-Schlüssel der neuen Kennung übernommen");
                Check(root.OpenSubKey(LegacyIdentityMigration.LegacyPreferencesPath) is null && root.OpenSubKey(LegacyIdentityMigration.LegacyCompanyPath) is null,
                    "Kennungsübernahme: bisheriger Registry-Schlüssel und leerer Herstellerschlüssel sind entfernt");
                using (var run = root.OpenSubKey(LegacyIdentityMigration.RunPath)!)
                    Check(run.GetValue(LegacyIdentityMigration.AutostartValue) as string == "\"C:\\Synthetisch\\MischWerk.Musikredaktion.exe\" --tray"
                        && run.GetValue(LegacyIdentityMigration.LegacyAutostartValue) is null && run.GetValue("Fremdes Programm") as string == "fremd.exe",
                        "Kennungsübernahme: aktiver Autostart läuft unter der neuen Kennung weiter, der alte Wert ist entfernt, fremde Werte bleiben");

                using (var legacy = root.CreateSubKey(LegacyIdentityMigration.LegacyPreferencesPath))
                    legacy.SetValue("AutostartConfigured", 0, RegistryValueKind.DWord);
                using (var run = root.OpenSubKey(LegacyIdentityMigration.RunPath, writable: true)!)
                {
                    run.DeleteValue(LegacyIdentityMigration.AutostartValue);
                    run.SetValue(LegacyIdentityMigration.AutostartValue, "neu");
                    run.SetValue(LegacyIdentityMigration.LegacyAutostartValue, "alt");
                }
                LegacyIdentityMigration.MigrateRegistry(root);
                using (var current = root.OpenSubKey(LegacyIdentityMigration.PreferencesPath)!)
                using (var run = root.OpenSubKey(LegacyIdentityMigration.RunPath)!)
                    Check(current.GetValue("AutostartConfigured") is 1 && run.GetValue(LegacyIdentityMigration.AutostartValue) as string == "neu"
                        && run.GetValue(LegacyIdentityMigration.LegacyAutostartValue) is null,
                        "Kennungsübernahme: vorhandene Werte der neuen Kennung haben Vorrang, Altwerte werden trotzdem aufgeräumt");
            }
        }
        finally
        {
            Registry.CurrentUser.DeleteSubKeyTree(testPath, throwOnMissingSubKey: false);
            using var parent = Registry.CurrentUser.OpenSubKey(testParent);
            bool empty = parent is not null && parent.SubKeyCount == 0 && parent.ValueCount == 0;
            parent?.Dispose();
            if (empty) Registry.CurrentUser.DeleteSubKey(testParent, throwOnMissingSubKey: false);
        }
    }

    private static void LegacyInstanceAudit()
    {
        string legacyName = "MischWerk.Vorschau.Alt." + Guid.NewGuid().ToString("N");
        using var legacyShown = new ManualResetEventSlim();
        using (var legacy = new SingleInstanceService(legacyName))
        {
            Check(legacy.TryStart(legacyShown.Set), "Kennungsübernahme: synthetische ältere Version hält ihre bisherige Prozesssperre");
            bool started = Task.Run(() =>
            {
                using var current = new SingleInstanceService("MischWerk.Vorschau.Neu." + Guid.NewGuid().ToString("N"), legacyName);
                return current.TryStart(() => { });
            }).GetAwaiter().GetResult();
            Check(!started && legacyShown.Wait(TimeSpan.FromSeconds(3)),
                "Kennungsübernahme: eine laufende ältere Version wird erkannt und nach vorn geholt statt eines zweiten Programms");
        }
        using var alone = new SingleInstanceService("MischWerk.Vorschau.Neu." + Guid.NewGuid().ToString("N"), legacyName);
        Check(alone.TryStart(() => { }), "Kennungsübernahme: ohne ältere Version startet die neue Kennung normal");
    }
}
