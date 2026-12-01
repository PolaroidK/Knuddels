using System.Runtime.InteropServices;
using System.Threading;

namespace Mischwerk.AudioEngine;

internal sealed class GlobalKeyboardHotkey : IDisposable
{
    private const int WhKeyboardLl = 13;
    private const int WmKeyDown = 0x0100;
    private const int WmKeyUp = 0x0101;
    private const int WmSysKeyDown = 0x0104;
    private const int WmSysKeyUp = 0x0105;
    private const uint WmQuit = 0x0012;
    private const uint VkControl = 0x11;
    private const uint VkShift = 0x10;
    private const uint VkMenu = 0x12;
    private readonly Thread hookThread;
    private readonly object configLock = new();
    private readonly HashSet<uint> pressedKeys = [];
    private readonly TaskCompletionSource hookReady = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private LowLevelKeyboardProc? callback;
    private IntPtr hook;
    private uint targetKey;
    private bool needsControl;
    private bool needsShift;
    private bool needsAlt;
    private bool needsWin;
    private bool speaking;
    private bool disposed;
    private uint hookThreadId;

    public event Action<bool>? PressedChanged;

    public GlobalKeyboardHotkey()
    {
        hookThread = new Thread(RunHook) { IsBackground = true, Name = "Mischwerk system-wide talk hotkey" };
        hookThread.Start();
        hookReady.Task.GetAwaiter().GetResult();
    }

    public void SetHotkey(string? specification)
    {
        var parsed = Parse(specification);
        var release = false;
        lock (configLock)
        {
            release = speaking;
            targetKey = parsed.Key;
            needsControl = parsed.Control;
            needsShift = parsed.Shift;
            needsAlt = parsed.Alt;
            needsWin = parsed.Win;
            speaking = false;
            pressedKeys.Clear();
        }
        if (release) PressedChanged?.Invoke(false);
    }

    private static (uint Key, bool Control, bool Shift, bool Alt, bool Win) Parse(string? specification)
    {
        if (string.IsNullOrWhiteSpace(specification) || specification.Length > 64) return default;
        var key = 0u;
        var control = false;
        var shift = false;
        var alt = false;
        var win = false;
        var parts = specification.Split('+');
        var seen = new HashSet<string>();
        foreach (var part in parts[..^1])
        {
            if (!seen.Add(part)) return default;
            if (part == "Ctrl") control = true;
            else if (part == "Shift") shift = true;
            else if (part == "Alt") alt = true;
            else if (part == "Win") win = true;
            else return default;
        }
        var target = parts[^1];
        if (target.Length == 1 && (target[0] is >= 'A' and <= 'Z' or >= '0' and <= '9')) key = target[0];
        else if (target.StartsWith('F') && int.TryParse(target[1..], out var function) && function is >= 1 and <= 24
            && target == $"F{function}") key = (uint)(0x6F + function);
        else if (target.Length == 5 && target.StartsWith("VK_")
            && uint.TryParse(target[3..], System.Globalization.NumberStyles.HexNumber, null, out var vk)
            && vk is >= 8 and <= 254 && target == $"VK_{vk:X2}") key = vk;
        return (key, control, shift, alt, win);
    }

    private void RunHook()
    {
        hookThreadId = GetCurrentThreadId();
        callback = HandleKeyboard;
        hook = SetWindowsHookEx(WhKeyboardLl, callback, GetModuleHandle(null), 0);
        if (hook == IntPtr.Zero)
        {
            hookReady.TrySetException(new InvalidOperationException("Der systemweite Sprechtasten-Hotkey konnte nicht gestartet werden."));
            return;
        }
        hookReady.TrySetResult();
        try
        {
            while (GetMessage(out var message, IntPtr.Zero, 0, 0) > 0)
            {
                TranslateMessage(in message);
                DispatchMessage(in message);
            }
        }
        finally
        {
            UnhookWindowsHookEx(hook);
            hook = IntPtr.Zero;
            ReleaseSpeaking();
        }
    }

    private IntPtr HandleKeyboard(int code, IntPtr message, IntPtr data)
    {
        if (code >= 0)
        {
            var keyData = Marshal.PtrToStructure<KeyboardData>(data);
            var isDown = message == (IntPtr)WmKeyDown || message == (IntPtr)WmSysKeyDown;
            var isUp = message == (IntPtr)WmKeyUp || message == (IntPtr)WmSysKeyUp;
            ProcessKeyboardInput(keyData.VirtualKey, isDown, isUp);
        }
        return CallNextHookEx(hook, code, message, data);
    }

    // Derselbe Verarbeitungspfad ist ohne Tastatureingaben auf dem Nutzerdesktop prüfbar.
    internal void ProcessKeyboardInput(uint virtualKey, bool isDown, bool isUp)
    {
        lock (configLock)
        {
            if (isDown) pressedKeys.Add(virtualKey);
            else if (isUp) pressedKeys.Remove(virtualKey);
        }
        UpdatePressedState();
    }

    private void UpdatePressedState()
    {
        bool notify;
        bool next;
        lock (configLock)
        {
            next = targetKey != 0 && HasModifier(targetKey)
                && (!needsControl || HasModifier(VkControl))
                && (!needsShift || HasModifier(VkShift))
                && (!needsAlt || HasModifier(VkMenu))
                && (!needsWin || pressedKeys.Contains(0x5B) || pressedKeys.Contains(0x5C));
            notify = next != speaking;
            if (notify) speaking = next;
        }
        if (notify) PressedChanged?.Invoke(next);
    }

    private bool HasModifier(uint key) => pressedKeys.Contains(key)
        || key == VkControl && (pressedKeys.Contains(0xA2) || pressedKeys.Contains(0xA3))
        || key == VkShift && (pressedKeys.Contains(0xA0) || pressedKeys.Contains(0xA1))
        || key == VkMenu && (pressedKeys.Contains(0xA4) || pressedKeys.Contains(0xA5));

    private void ReleaseSpeaking()
    {
        bool notify;
        lock (configLock)
        {
            notify = speaking;
            speaking = false;
        }
        if (notify) PressedChanged?.Invoke(false);
    }

    public void Dispose()
    {
        if (disposed) return;
        disposed = true;
        if (hookThread.IsAlive && hookThreadId != 0) PostThreadMessage(hookThreadId, WmQuit, UIntPtr.Zero, IntPtr.Zero);
        hookThread.Join(TimeSpan.FromSeconds(2));
    }

    private delegate IntPtr LowLevelKeyboardProc(int code, IntPtr message, IntPtr data);

    [StructLayout(LayoutKind.Sequential)]
    private struct KeyboardData
    {
        public uint VirtualKey;
        public uint ScanCode;
        public uint Flags;
        public uint Time;
        public UIntPtr ExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Point { public int X; public int Y; }

    [StructLayout(LayoutKind.Sequential)]
    private struct Message
    {
        public IntPtr Window;
        public uint Id;
        public UIntPtr WParam;
        public IntPtr LParam;
        public uint Time;
        public Point Point;
        public uint Private;
    }

    [DllImport("user32.dll", SetLastError = true)] private static extern IntPtr SetWindowsHookEx(int hookType, LowLevelKeyboardProc callback, IntPtr module, uint threadId);
    [DllImport("user32.dll", SetLastError = true)] private static extern bool UnhookWindowsHookEx(IntPtr hook);
    [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr message, IntPtr data);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] private static extern IntPtr GetModuleHandle(string? moduleName);
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
    [DllImport("user32.dll", SetLastError = true)] private static extern int GetMessage(out Message message, IntPtr window, uint minimum, uint maximum);
    [DllImport("user32.dll")] private static extern bool TranslateMessage(in Message message);
    [DllImport("user32.dll")] private static extern IntPtr DispatchMessage(in Message message);
    [DllImport("user32.dll", SetLastError = true)] private static extern bool PostThreadMessage(uint threadId, uint message, UIntPtr wParam, IntPtr lParam);
}
