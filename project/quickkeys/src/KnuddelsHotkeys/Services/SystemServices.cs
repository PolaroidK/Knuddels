using System.Windows;
using System.Runtime.InteropServices;

namespace KnuddelsHotkeys.Services;

public interface IWaiter
{
    void Wait(TimeSpan duration);
}

public sealed class ThreadWaiter : IWaiter
{
    public void Wait(TimeSpan duration) => Thread.Sleep(duration);
}

public interface IClipboardService
{
    bool TryRead(out string text);

    bool TryWrite(string text);
}

public sealed class WpfClipboardService : IClipboardService
{
    private const int Attempts = 12;
    private static readonly TimeSpan RetryDelay = TimeSpan.FromMilliseconds(20);

    public bool TryRead(out string text)
    {
        for (var attempt = 0; attempt < Attempts; attempt++)
        {
            try
            {
                text = System.Windows.Clipboard.ContainsText(System.Windows.TextDataFormat.UnicodeText)
                    ? System.Windows.Clipboard.GetText(System.Windows.TextDataFormat.UnicodeText)
                    : string.Empty;
                return true;
            }
            catch (Exception exception) when (exception is ExternalException or COMException)
            {
                Thread.Sleep(RetryDelay);
            }
        }
        text = string.Empty;
        return false;
    }

    public bool TryWrite(string text)
    {
        for (var attempt = 0; attempt < Attempts; attempt++)
        {
            try
            {
                System.Windows.Clipboard.SetText(text, System.Windows.TextDataFormat.UnicodeText);
                return true;
            }
            catch (Exception exception) when (exception is ExternalException or COMException)
            {
                Thread.Sleep(RetryDelay);
            }
        }
        return false;
    }
}
