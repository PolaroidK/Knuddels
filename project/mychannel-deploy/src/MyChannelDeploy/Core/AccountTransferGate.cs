using System.Collections.Concurrent;

namespace MyChannelDeploy.Core;

/// <summary>Getrennte App-Ziele desselben Kontos teilen keine parallelen FTP-Datenkanäle.</summary>
internal static class AccountTransferGate
{
    private static readonly ConcurrentDictionary<(string Host, int Port, string User), SemaphoreSlim> Gates = new();
    internal static async Task<IDisposable> EnterAsync(FtpProfile profile, CancellationToken token)
    {
        var gate = Gates.GetOrAdd((profile.Server.ToUpperInvariant(), profile.Port, profile.User), _ => new SemaphoreSlim(1));
        await gate.WaitAsync(token);
        return new Lease(gate);
    }
    private sealed class Lease(SemaphoreSlim gate) : IDisposable
    {
        private bool _released;
        public void Dispose() { if (!_released) { _released = true; gate.Release(); } }
    }
}
