using System.Runtime.InteropServices;
using System.Threading.Channels;
using Mischwerk.AudioEngine;

/// <summary>Native Sprechtaste der Audioengine (GlobalKeyboardHotkey).</summary>
public sealed class SprechtastenTests
{
    private const uint InputKeyboard = 1;
    private const uint KeyeventfKeyup = 0x0002;

    [Fact(DisplayName = "Die native Sprechtaste erkennt Sonderzeichen, Kombinationen, Umbelegung und zuverlässiges Loslassen")]
    [Trait(Kategorie.Name, Kategorie.Sprechtaste)]
    public void AlleTastenUndKombinationen()
    {
        using var hotkey = new GlobalKeyboardHotkey();
        VerifyAllKeys(hotkey);
    }

    [Fact(DisplayName = "Halten und Loslassen der Funktionstaste wird über den Produktionsweg der Tastatureingabe erkannt")]
    [Trait(Kategorie.Name, Kategorie.Sprechtaste)]
    public Task HaltenUndLoslassen() => PressAndReleaseAsync(desktopInput: false);

    // Echte Windows-Tastatureingaben dürfen nur auf einem isolierten GitHub-Runner gesendet werden,
    // nie auf dem Desktop einer Person.
    [GithubRunnerFact(DisplayName = "Der systemweite Hook erkennt eine echte Windows-Tastatureingabe")]
    [Trait(Kategorie.Name, Kategorie.Abnahme)]
    public Task EchteDesktopEingabe() => PressAndReleaseAsync(desktopInput: true);

    private static async Task PressAndReleaseAsync(bool desktopInput, string key = "F8", int holdDuration = 1000)
    {
        var virtualKey = (ushort)(0x6F + int.Parse(key.AsSpan(1)));
        using var hotkey = new GlobalKeyboardHotkey();
        var transitions = Channel.CreateUnbounded<bool>();
        hotkey.PressedChanged += pressed => transitions.Writer.TryWrite(pressed);
        hotkey.SetHotkey(key);

        await DeliverKeyAsync(keyUp: false);
        try
        {
            var pressed = await transitions.Reader.ReadAsync().AsTask().WaitAsync(TimeSpan.FromSeconds(2));
            Assert.True(pressed, $"Der Hook hat das gedrückte {key} nicht erkannt.");
            await Task.Delay(holdDuration);
        }
        finally
        {
            await DeliverKeyAsync(keyUp: true);
        }
        var released = await transitions.Reader.ReadAsync().AsTask().WaitAsync(TimeSpan.FromSeconds(2));
        Assert.False(released, $"Der Hook hat das Loslassen von {key} nicht erkannt.");

        async Task DeliverKeyAsync(bool keyUp)
        {
            if (desktopInput) await SendKeyAsync(virtualKey, key, keyUp);
            else
            {
                hotkey.ProcessKeyboardInput(virtualKey, isDown: !keyUp, isUp: keyUp);
                await Task.Delay(80);
            }
        }
    }

    private static void VerifyAllKeys(GlobalKeyboardHotkey hotkey)
    {
        var observed = new List<bool>();
        hotkey.PressedChanged += observed.Add;
        using var cases = System.Text.Json.JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "microphone-hotkeys.json")));
        foreach (var item in cases.RootElement.EnumerateArray())
        {
            var vk = item.TryGetProperty("nativeKey", out var nativeKey) ? nativeKey.GetUInt32() : item.GetProperty("keyCode").GetUInt32();
            Check(item.GetProperty("hotkey").GetString()!, vk);
        }
        foreach (var letter in "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") Check(letter.ToString(), letter);
        Check("Ctrl+VK_BA", 0xBA, 0xA2);
        Check("Alt+Shift+F24", 0x87, 0xA4, 0xA1);
        Check("Win+A", 0x41, 0x5B);
        Check("Ctrl+VK_A4", 0xA4, 0xA3);

        hotkey.SetHotkey("Ctrl+A");
        observed.Clear();
        hotkey.ProcessKeyboardInput(0xA2, true, false);
        hotkey.ProcessKeyboardInput(0xA3, true, false);
        hotkey.ProcessKeyboardInput(0x41, true, false);
        hotkey.ProcessKeyboardInput(0xA2, false, true);
        if (!observed.SequenceEqual([true])) throw new InvalidOperationException("Die zweite gehaltene Strg-Taste muss aktiv bleiben.");
        hotkey.ProcessKeyboardInput(0xA3, false, true);
        if (!observed.SequenceEqual([true, false])) throw new InvalidOperationException("Loslassen der letzten Zusatztaste muss beenden.");
        hotkey.SetHotkey("A");
        observed.Clear();
        hotkey.ProcessKeyboardInput(0x41, true, false);
        hotkey.SetHotkey("B");
        if (!observed.SequenceEqual([true, false])) throw new InvalidOperationException("Umbelegen muss die Sprechtaste freigeben.");
        foreach (var invalid in new[] { "VK_00", "VK_FF", "Ctrl+Ctrl+A", "Ctrl+", "F25", "X+A" })
        {
            hotkey.SetHotkey(invalid);
            observed.Clear();
            hotkey.ProcessKeyboardInput(0x41, true, false);
            if (observed.Count != 0) throw new InvalidOperationException("Ungültige Belegungen müssen deaktiviert bleiben.");
        }
        hotkey.PressedChanged -= observed.Add;

        void Check(string specification, uint vk, params uint[] modifiers)
        {
            hotkey.SetHotkey(specification);
            observed.Clear();
            foreach (var modifier in modifiers) hotkey.ProcessKeyboardInput(modifier, true, false);
            hotkey.ProcessKeyboardInput(vk, true, false);
            hotkey.ProcessKeyboardInput(vk, true, false);
            hotkey.ProcessKeyboardInput(vk, false, true);
            foreach (var modifier in modifiers) hotkey.ProcessKeyboardInput(modifier, false, true);
            if (!observed.SequenceEqual([true, false])) throw new InvalidOperationException($"Drücken, Halten und Loslassen von {specification} fehlgeschlagen.");
        }
    }

    private static async Task SendKeyAsync(ushort virtualKey, string key, bool keyUp)
    {
        var input = new Input
        {
            Type = InputKeyboard,
            Union = new InputUnion
            {
                Keyboard = new KeyboardInput
                {
                    VirtualKey = virtualKey,
                    Flags = keyUp ? KeyeventfKeyup : 0,
                },
            },
        };
        if (SendInput(1, [input], Marshal.SizeOf<Input>()) != 1)
            throw new InvalidOperationException($"Windows hat das simulierte {key}-Tastaturereignis abgewiesen (Fehler {Marshal.GetLastWin32Error()}).");
        await Task.Delay(80);
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint count, [In] Input[] inputs, int size);

    [StructLayout(LayoutKind.Sequential)]
    private struct Input
    {
        public uint Type;
        public InputUnion Union;
    }

    [StructLayout(LayoutKind.Explicit, Size = 32)]
    private struct InputUnion
    {
        [FieldOffset(0)] public KeyboardInput Keyboard;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KeyboardInput
    {
        public ushort VirtualKey;
        public ushort ScanCode;
        public uint Flags;
        public uint Time;
        public UIntPtr ExtraInfo;
    }
}
