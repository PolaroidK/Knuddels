using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class PreviewCaptureTests
{
    [TestMethod]
    public void RealViewRendersSyntheticDefaultsWithoutDesktopIntegration()
    {
        Exception? failure = null;
        var thread = new Thread(() =>
        {
            var app = new App();
            try
            {
                app.InitializeComponent();
                var image = PreviewCapture.Render();
                CollectionAssert.AreEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }, image[..8]);
                Assert.IsTrue(image.Length > 10000);
                Assert.AreEqual(1200, System.Buffers.Binary.BinaryPrimitives.ReadInt32BigEndian(image.AsSpan(16, 4)));
                Assert.AreEqual(900, System.Buffers.Binary.BinaryPrimitives.ReadInt32BigEndian(image.AsSpan(20, 4)));
                var typingImage = PreviewCapture.Render(clipboardTyping: true);
                Assert.IsTrue(typingImage.Length > 10000);
                var window = MainWindow.CreatePreview();
                try
                {
                    Assert.IsFalse(window.HasDesktopIntegration);
                    var panel = (ClipboardTypingView)window.FindName("ClipboardTypingPanel");
                    panel.LoadSettings(new Core.ClipboardTypingSettings(Modifiers: Core.HotkeyNotation.Control,
                        VirtualKey: 0x2D, TypeDelayMilliseconds: 22));
                    Assert.IsTrue(panel.TryReadSettings([], out var settings, out var error), error);
                    Assert.AreEqual("Strg+Einfg", settings.Hotkey);
                    Assert.AreEqual(22, settings.TypeDelayMilliseconds);
                }
                finally { window.Close(); }
            }
            catch (Exception error) { failure = error; }
            finally { app.Shutdown(); }
        });
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        Assert.IsTrue(thread.Join(TimeSpan.FromSeconds(20)), "Die passive Aufnahme muss kontrolliert enden.");
        if (failure is not null) throw new AssertFailedException("Passive WPF-Aufnahme fehlgeschlagen.", failure);
    }
}
