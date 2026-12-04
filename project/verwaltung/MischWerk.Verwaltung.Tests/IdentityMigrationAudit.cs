using System.IO;
using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung.Tests;

// Übernahme des Datenordners bis Version 1.1 nach de.solvex.verwaltung, ausschließlich in einem Temp-Verzeichnis.
static partial class Program
{
    static void IdentityMigrationAudit()
    {
        var root = Path.Combine(Path.GetTempPath(), "verwaltung-kennung-" + Guid.NewGuid().ToString("N"));
        try
        {
            string legacyParent = Path.Combine(root, "MischWerk"), legacy = Path.Combine(legacyParent, "Verwaltung");
            string target = Path.Combine(root, ProductIdentity.ProductId);
            void Config(string directory) { Directory.CreateDirectory(directory); File.WriteAllText(Path.Combine(directory, "firebase-config.json"), "{\"ProjectId\":\"radio-mischwerk\"}"); }

            Config(legacy);
            Check(ProductIdentity.MoveDataDirectory(legacy, target) == target
                && File.ReadAllText(Path.Combine(target, "firebase-config.json")) == "{\"ProjectId\":\"radio-mischwerk\"}",
                "Der bisherige Datenordner wird vollständig an den Ort der Kennung übernommen.");
            Check(!Directory.Exists(legacy) && !Directory.Exists(legacyParent), "Bisheriger Datenordner und leerer Herstellerordner sind nach der Übernahme entfernt.");
            Check(ProductIdentity.MoveDataDirectory(legacy, target) == target, "Ein weiterer Start ohne Altstand verwendet den neuen Ort.");

            Directory.Delete(target, true);
            Config(legacy);
            Directory.CreateDirectory(Path.Combine(legacyParent, "Musikredaktion"));
            Directory.CreateDirectory(target);
            Check(ProductIdentity.MoveDataDirectory(legacy, target) == target && File.Exists(Path.Combine(target, "firebase-config.json"))
                && Directory.Exists(Path.Combine(legacyParent, "Musikredaktion")),
                "Ein leerer neuer Ordner hindert die Übernahme nicht; Daten anderer Programme im Herstellerordner bleiben.");

            Directory.Delete(target, true);
            Config(legacy);
            Directory.CreateDirectory(target);
            File.WriteAllText(Path.Combine(target, "firebase-config.json"), "{}");
            Check(ProductIdentity.MoveDataDirectory(legacy, target) == target && File.ReadAllText(Path.Combine(target, "firebase-config.json")) == "{}"
                && File.Exists(Path.Combine(legacy, "firebase-config.json")),
                "Ein belegter neuer Ort bleibt maßgeblich, der Altstand unberührt.");

            Directory.Delete(target, true);
            string whileLocked;
            using (new FileStream(Path.Combine(legacy, "firebase-config.json"), FileMode.Open, FileAccess.Read, FileShare.None))
                whileLocked = ProductIdentity.MoveDataDirectory(legacy, target);
            Check(whileLocked == legacy && !Directory.Exists(target), "Bei geöffneten Dateien gilt für diesen Start der bisherige Ort, ohne Teilkopie.");
            Check(ProductIdentity.MoveDataDirectory(legacy, target) == target && File.Exists(Path.Combine(target, "firebase-config.json")),
                "Der nächste Start holt die Übernahme nach.");
            Check(FirebaseOptions.LocalConfigPath == Path.Combine(ProductIdentity.DataRoot, "firebase-config.json")
                && ProductIdentity.DataRoot.EndsWith(Path.DirectorySeparatorChar + "de.solvex.verwaltung", StringComparison.Ordinal),
                "Die lokale Clientkonfiguration liegt im Datenordner der Kennung.");
        }
        finally { if (Directory.Exists(root)) Directory.Delete(root, true); }
    }
}
