using System.Buffers.Binary;

namespace KnuddelsHotkeys.UiTests;

/// <summary>Stufe 2: Die echte passive Ansicht entsteht ohne Desktop-Integration und nimmt Einstellungen an.</summary>
[Trait(Kategorie.Name, Kategorie.Grundtest)]
public sealed class PreviewCaptureTests
{
    [Fact]
    public void RealViewRendersSyntheticDefaultsWithoutDesktopIntegration() => WpfHost.Run(() =>
    {
        var image = PreviewCapture.Render();
        Assert.Equal(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }, image[..8]);
        Assert.True(image.Length > 10000);
        Assert.Equal(1200, BinaryPrimitives.ReadInt32BigEndian(image.AsSpan(16, 4)));
        Assert.Equal(900, BinaryPrimitives.ReadInt32BigEndian(image.AsSpan(20, 4)));
        Assert.True(PreviewCapture.Render(clipboardTyping: true).Length > 10000);
        var window = MainWindow.CreatePreview();
        try
        {
            Assert.False(window.HasDesktopIntegration);
            var panel = (ClipboardTypingView)window.FindName("ClipboardTypingPanel");
            panel.LoadSettings(new Core.ClipboardTypingSettings(Modifiers: Core.HotkeyNotation.Control,
                VirtualKey: 0x2D, TypeDelayMilliseconds: 22));
            Assert.True(panel.TryReadSettings([], out var settings, out var error), error);
            Assert.Equal("Strg+Einfg", settings.Hotkey);
            Assert.Equal(22, settings.TypeDelayMilliseconds);
        }
        finally { window.Close(); }
    });
}
