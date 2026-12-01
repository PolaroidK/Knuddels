using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    // Ausschließlich ausdrücklich aufgerufen; der normale Testlauf verwendet keine echten Konten.
    static async Task LiveCatalogFeedAuditAsync()
    {
        string installed = OperatorPaths.InstalledProgram;
        var options = FirebaseOptions.LoadForApplication(FirebaseOptions.LocalConfigPath, installed)
            ?? throw new InvalidOperationException("Keine bestehende Client-Verbindung vorhanden.");
        if (options.ProjectId != "radio-mischwerk") throw new InvalidOperationException("Unerwartetes Firebase-Ziel.");
        using var identity = new FirebaseIdentityClient(options);
        var restored = await identity.RestoreSessionAsync()
            ?? throw new InvalidOperationException("Bitte zuerst im installierten Programm anmelden.");
        var ready = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        using var stop = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        int changes = 0;
        var listener = new FirestoreCatalogListener(options, (_, _) => Task.FromResult((restored.Session.IdToken, restored.Session.ExpiresAt)));
        var running = listener.RunAsync(_ => Interlocked.Increment(ref changes), state =>
        {
            if (state == MusicFeedState.Connected) ready.TrySetResult();
            if (state == MusicFeedState.AccessDenied) ready.TrySetException(new InvalidOperationException("Die vorhandene Anmeldung darf den Katalog nicht abonnieren."));
        }, stop.Token);
        try
        {
            await ready.Task.WaitAsync(stop.Token);
            Check(changes >= 1050, "Die vorhandene persönliche Firebase-Anmeldung empfängt den echten Katalog über den geschützten Änderungsstream");
        }
        finally { await stop.CancelAsync(); await running; }
        Check(running.IsCompletedSuccessfully, "Der echte Katalogstream endet nach Abmeldung oder Programmende ohne zurückbleibenden Abfrageauftrag");
    }
}
