using System.Text.Json;

namespace Mischwerk.AudioEngine;

internal static class Program
{
    private static readonly object OutputLock = new();

    public static async Task Main(string[] args)
    {
        Console.InputEncoding = System.Text.Encoding.UTF8;
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        if (args is ["--verify-runtime"])
        {
            var measurements = AudioRuntimeCheck.VerifyMicrophoneProcessing();
            WriteMessage(new { type = "runtime-verified", microphoneProcessing = true, audioDevicesOpened = false, measurements });
            return;
        }

        await using var engine = await AudioEngine.CreateAsync();
        using var hotkey = OperatingSystem.IsWindows() ? new GlobalKeyboardHotkey() : null;
        if (hotkey is not null) hotkey.PressedChanged += pressed => WriteMessage(new { type = "microphone-hotkey", pressed });
        WriteMessage(new { type = "ready" });
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(250));
        using var cancellation = new CancellationTokenSource();
        var statusTask = PublishStatusAsync(engine, timer, cancellation.Token);

        string? line;
        while ((line = await Console.In.ReadLineAsync()) is not null)
        {
            string? id = null;
            try
            {
                using var document = JsonDocument.Parse(line);
                var command = document.RootElement;
                id = command.TryGetProperty("id", out var idValue) ? idValue.GetString() : null;
                var action = command.GetProperty("action").GetString();
                object? result;
                if (action == "microphone-hotkey")
                {
                    hotkey?.SetHotkey(command.TryGetProperty("hotkey", out var hotkeyValue) ? hotkeyValue.GetString() : "");
                    result = new { configured = hotkey is not null };
                }
                else result = await engine.ExecuteAsync(action, command);
                WriteMessage(new { type = "result", id, ok = true, result });
            }
            catch (Exception exception)
            {
                WriteMessage(new { type = "error", id, message = SafeMessage(exception) });
            }
        }

        cancellation.Cancel();
        await statusTask;
    }

    private static async Task PublishStatusAsync(AudioEngine engine, PeriodicTimer timer, CancellationToken token)
    {
        try
        {
            while (await timer.WaitForNextTickAsync(token))
                WriteMessage(new { type = "status", decks = engine.GetStatus(), preview = engine.GetPreviewStatus(), jingle = engine.GetJingleStatus(), microphone = engine.GetMicrophoneStatus(), broadcast = engine.GetBroadcastStatus(), monitor = engine.GetMonitorStatus() });
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { }
    }

    internal static void WriteMessage(object value)
    {
        lock (OutputLock)
            Console.Out.WriteLine(JsonSerializer.Serialize(value));
    }

    private static string SafeMessage(Exception exception) => exception switch
    {
        AudioDeviceException deviceException => deviceException.Message,
        FileNotFoundException => "Die Musikdatei wurde nicht gefunden.",
        UnauthorizedAccessException => "Auf die Musikdatei kann nicht zugegriffen werden.",
        NotSupportedException => "Dieses Audioformat oder Kanalformat wird nicht unterstützt.",
        _ => "Der Audiobefehl konnte nicht ausgeführt werden."
    };
}

internal sealed class AudioDeviceException(string message) : Exception(message);
