using System.Diagnostics;
using System.Drawing;
using System.IO;
using KnuddelsHotkeys.Interop;

namespace KnuddelsHotkeys.Services;

public sealed record TargetWindow(nint Handle, string Title, string ProcessPath, uint ProcessId, Rectangle Bounds,
    nint FocusHandle = default);

public interface ITargetWindowService
{
    TargetWindow Current();
}

public sealed class TargetWindowService : ITargetWindowService
{
    public TargetWindow Current()
    {
        var handle = NativeMethods.GetForegroundWindow();
        if (handle == nint.Zero)
        {
            return new TargetWindow(nint.Zero, string.Empty, string.Empty, 0, Rectangle.Empty);
        }
        var threadId = NativeMethods.GetWindowThreadProcessId(handle, out var processId);
        var info = new NativeMethods.GuiThreadInfo { Size = (uint)System.Runtime.InteropServices.Marshal.SizeOf<NativeMethods.GuiThreadInfo>() };
        var focus = NativeMethods.GetGUIThreadInfo(threadId, ref info) ? info.Focus : nint.Zero;
        return new TargetWindow(handle, ReadTitle(handle), ReadProcessPath(processId), processId, ReadBounds(handle), focus);
    }

    private static string ReadTitle(nint handle)
    {
        var buffer = new char[1024];
        var length = NativeMethods.GetWindowText(handle, buffer, buffer.Length);
        return length > 0 ? new string(buffer, 0, length) : string.Empty;
    }

    private static string ReadProcessPath(uint processId)
    {
        if (processId == 0)
        {
            return string.Empty;
        }
        var process = NativeMethods.OpenProcess(NativeMethods.ProcessQueryLimitedInformation, false, processId);
        if (process == nint.Zero)
        {
            return string.Empty;
        }
        try
        {
            var buffer = new char[32768];
            uint size = (uint)buffer.Length;
            return NativeMethods.QueryFullProcessImageName(process, 0, buffer, ref size)
                ? new string(buffer, 0, checked((int)size))
                : string.Empty;
        }
        finally
        {
            NativeMethods.CloseHandle(process);
        }
    }

    private static Rectangle ReadBounds(nint handle)
    {
        if (!NativeMethods.GetWindowRect(handle, out var rectangle))
        {
            return Rectangle.Empty;
        }
        return Rectangle.FromLTRB(rectangle.Left, rectangle.Top, rectangle.Right, rectangle.Bottom);
    }
}

public static class WindowGuard
{
    public static bool IsAllowed(TargetWindow target, bool enabled)
    {
        if (!enabled)
        {
            return true;
        }

        // The standalone client changes its title to e.g. "Channel: …, Nick: …".
        // That title is only accepted together with its known Java runtime path;
        // either signal alone would permit an unrelated application.
        return IsKnuddelsRuntime(target.ProcessPath) && IsKnuddelsTitle(target.Title);
    }

    private static bool IsKnuddelsRuntime(string processPath)
    {
        // The client has been installed both as "Knuddels-Stapp" and below
        // custom or program-files folders. Its launcher may use java.exe or
        // javaw.exe, depending on the client version. The directory still has
        // to identify Knuddels, so an unrelated Java process is never allowed.
        var isKnuddelsInstallation = processPath.Contains("Knuddels",
            StringComparison.OrdinalIgnoreCase);
        var executable = Path.GetFileName(processPath);
        var isJavaRuntime = string.Equals(executable, "java.exe",
                StringComparison.OrdinalIgnoreCase) ||
            string.Equals(executable, "javaw.exe", StringComparison.OrdinalIgnoreCase);
        return isKnuddelsInstallation && isJavaRuntime;
    }

    private static bool IsKnuddelsTitle(string title) =>
        title.Contains("Knuddels", StringComparison.OrdinalIgnoreCase) ||
        (title.StartsWith("Channel:", StringComparison.OrdinalIgnoreCase) &&
         title.Contains("Nick:", StringComparison.OrdinalIgnoreCase));
}
