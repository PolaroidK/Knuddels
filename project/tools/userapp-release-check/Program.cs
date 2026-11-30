using MyChannelDeploy.Core;

var root = Path.GetFullPath(args[0]);
var name = args[1];
using var release = ReadyRelease.Capture(Path.Combine(root, name), Path.Combine(root, ".freigaben", name + ".json"), name, Path.Combine(root, "test-staging"));
if (release.Manifest.AppVersion != "1.0" || release.Manifest.BuildNumber != 1 || release.Snapshot.Files.Count != 2)
    throw new InvalidDataException("Die synthetische Freigabe enthält unerwartete Metadaten oder Dateien.");
Console.WriteLine("MyChannel Deploy hat die erzeugte Freigabe vollständig geprüft.");
