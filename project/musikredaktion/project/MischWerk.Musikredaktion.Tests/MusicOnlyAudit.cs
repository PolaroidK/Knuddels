using System.IO;
using System.Windows.Controls;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static void MusicOnlyWindowAudit()
    {
        foreach (var role in new[] { "editor", "requester", "future" })
        {
            var backend = new PreviewBackend();
            var root = Path.Combine(_root, "Musik-ohne-Verwaltung", role);
            Directory.CreateDirectory(root);
            var namesPath = Path.Combine(root, "dj-account-names.json");
            const string previousNames = "{\"synthetischerAltbestand\":\"Privater Name\"}";
            File.WriteAllText(namesPath, previousNames);
            backend.Put("permissionManagement/private/accountNames/requester", new { name = new { stringValue = "Privater Prüfkollege" } });
            backend.Put("users/requester/profiles/account/djAccess/server", new { password = new { stringValue = "synthetisch" } });
            var protectedData = backend.Documents.Where(row => !row.Key.StartsWith("musikredaktion_"))
                .ToDictionary(row => row.Key, row => row.Value.GetRawText());
            var window = PreviewWindow(backend, role, root);
            ShowOffscreen(window);
            try
            {
                PumpUntil(() => window.IsLoaded && window.MusicSync.IsBusy is false,
                    "Die Musikansicht startet nach der Verwaltungstrennung nicht.");
                Click(window, "SettingsNavButton");
                var settings = Control<TabControl>(window, "SettingsPanel");
                Check(settings.Items.Count == 1 && ((TabItem)settings.Items[0]).Header.ToString() == "Musikordner",
                    "Einstellungen enthalten ausschließlich den Musikordner: " + role);
                Check(new[] { "AdministrationTab", "PermissionsTab", "DjAccountSelector", "CreateDjAccountButton", "PermissionsWorkspaceView" }
                    .All(name => window.FindName(name) is null), "Keine Verwaltungsoberfläche bleibt im Musikfenster: " + role);
                Check(backend.Requests.All(request => !request.Contains("cloudfunctions.net")
                    && !request.Contains("/djAccess/") && !request.Contains("/djKnuddelsLinks")
                    && !request.Contains("/permissionManagement/") && !request.EndsWith("/musikredaktion_userProfiles")),
                    "Musikstart und Einstellungen rufen keine fremden Konten oder Verwaltungsdaten ab: " + role);
                Check(File.ReadAllText(namesPath) == previousNames && protectedData.All(row => backend.Documents[row.Key].GetRawText() == row.Value),
                    "Lokale Altnamen und zentrale private Daten bleiben unverändert: " + role);
                window.Width = window.MinWidth; window.Height = window.MinHeight; window.UpdateLayout();
                Check(Control<Button>(window, "ChooseMusicFolderButton").IsVisible && Control<Button>(window, "ResetMusicFolderButton").IsVisible,
                    "Musikordner bleibt bei minimaler Fenstergröße bedienbar: " + role);
                if (role == "editor") Render(window, "musik-ohne-verwaltung-minimal");
            }
            finally { window.Close(); }
            using var repository = backend.Repository(role, root);
            var access = repository.ReadSharedMusicAccessAsync(CancellationToken.None); Complete(access);
            var expected = backend.Documents.TryGetValue("accountPermissions/" + role, out var stored) ? SharedMusicAccess.Parse(stored) : SharedMusicAccess.None;
            Check(access.Result == expected,
                "Die lesende eigene Rechteauskunft über das eigene Freigabedokument bleibt verfügbar: " + role);
            Check(backend.Requests.All(request => !request.Contains("manageAccountPermissions")),
                "Die Musikredaktion ruft die Verwaltungs-Function für Berechtigungen nicht auf: " + role);
        }
        var removedMethods = new[] { "CreateFirebaseAccountAsync", "LoadDjAccountsAsync", "LoadDjServerAccessAsync", "SaveDjServerAccessAsync",
            "LoadPermissionAccountsAsync", "SavePermissionsAsync", "SavePrivateAccountNameAsync", "MigratePrivateAccountNamesAsync",
            "LoadPermissionHistoryAsync", "LoadDjKnuddelsNickAsync", "SaveDjKnuddelsNickAsync", "LoadOwnPermissionsAsync", "OwnPermissionRequestAsync" };
        const System.Reflection.BindingFlags all = System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic
            | System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.DeclaredOnly;
        var assembly = typeof(FirebaseMusicRepository).Assembly;
        Check(assembly.GetTypes().SelectMany(type => type.GetMethods(all)).All(method => !removedMethods.Contains(method.Name)),
            "Die Musikredaktion enthält keine Verwaltungs- oder Rechteverwaltungs-APIs mehr");
        Check(assembly.GetType("MischWerk.Musikredaktion.Models.PermissionSelf") is null && assembly.GetType("MischWerk.Musikredaktion.Models.PermissionDefinition") is null,
            "Die frühere Rechtekatalog-Auskunft der Verwaltung ist vollständig entfernt");
    }
}
