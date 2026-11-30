using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace MyChannelDeploy.Core;

/// <summary>Prüft nur die eigene Freigabe; ein Dateiereignis allein erlaubt keinen Upload.</summary>
public sealed class ReadyReleaseMonitor : IAsyncDisposable
{
    private readonly CancellationTokenSource _stop = new();
    private readonly Task _loop;
    public ReadyReleaseMonitor(DeploymentDefinition deployment, Func<FtpProfile> profile,
        Action<string> status, Func<FtpProfile, IRemoteTreeReader>? reader = null,
        Func<FtpProfile, IRemoteDeploymentWriter>? writer = null, string? receiptPath = null,
        string? stagingRoot = null, TimeSpan? interval = null,
        Action<IReadOnlyList<PlannedAction>, bool>? completed = null, bool forceServerCheck = false)
    {
        _loop = Task.Run(async () =>
        {
            using var timer = new PeriodicTimer(interval ?? TimeSpan.FromSeconds(3));
            string? handled = null;
            string? handledApproval = null;
            var failures = 0;
            var nextAttempt = DateTimeOffset.MinValue;
            do
            {
                if (DateTimeOffset.UtcNow < nextAttempt) continue;
                IReadOnlyList<PlannedAction>? attempted = null;
                try
                {
                    ImportStore.VerifySource(deployment);
                    var account = profile();
                    ReadyRelease.RejectLinks(deployment.ReadyFile!);
                    string approvalHash;
                    using (var approval = File.OpenRead(deployment.ReadyFile!))
                    {
                        if (approval.Length > 16 * 1024 * 1024) throw new InvalidDataException("Die Freigabe ist zu groß.");
                        approvalHash = Convert.ToHexString(SHA256.HashData(approval));
                    }
                    var approvalKey = approvalHash + ":" + account.Server + ":" + account.Port + ":" + account.User;
                    if (handledApproval == approvalKey) continue;
                    using var release = ReadyRelease.Capture(deployment.UploadDirectory!, deployment.ReadyFile!, deployment.AppName!, stagingRoot);
                    var binding = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{deployment.Project}\n{deployment.UploadDirectory}\n{deployment.ReadyFile}\n{account.Server}\n{account.Port}\n{account.User}\n{deployment.Root}")));
                    var receiptFile = receiptPath ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MyChannel Deploy", "receipts", binding + ".v1");
                    var key = binding + ":" + release.ContentId;
                    if (!forceServerCheck && (handled == key || DpapiJsonFile.Read(receiptFile, () => "", 1) == key)) { handledApproval = approvalKey; status("Freigabe bereits bereitgestellt"); continue; }
                    using var accountLease = await AccountTransferGate.EnterAsync(account, _stop.Token);
                    var ftp = new FtpWebRequestRemoteTreeReader(account, deployment.Root);
                    var server = await new ServerStateScanner().ScanAsync(reader?.Invoke(account) ?? ftp, release.Snapshot.Files, cancellationToken: _stop.Token);
                    ImportStore.VerifySource(deployment);
                    var plan = release.Snapshot.MakeSyncPlan(release.Directory, server)
                        .OrderBy(a => a.Operation == PlannedOperation.Upload && a.RelativePath == "app.config" ? 1 : 0).ToList();
                    status("Geprüfte Freigabe wird bereitgestellt …");
                    attempted = plan;
                    await new DeploymentExecutor().ExecuteAsync(plan, release.Snapshot.Files, server, writer?.Invoke(account) ?? ftp, cancellationToken: _stop.Token);
                    DpapiJsonFile.Write(receiptFile, key, 1);
                    handled = key;
                    handledApproval = approvalKey;
                    forceServerCheck = false;
                    failures = 0;
                    if (plan.Count > 0) completed?.Invoke(plan, true);
                    status("Freigabe erfolgreich bereitgestellt");
                }
                catch (OperationCanceledException) when (_stop.IsCancellationRequested) { break; }
                catch (Exception error) when (error is IOException or InvalidDataException or UnauthorizedAccessException or ArgumentException or InvalidOperationException or NotSupportedException or System.Net.WebException or CryptographicException or System.Text.Json.JsonException or DeploymentOperationException)
                {
                    if (attempted is not null) completed?.Invoke(attempted, false);
                    failures++;
                    nextAttempt = DateTimeOffset.UtcNow + (interval.HasValue ? interval.Value : TimeSpan.FromSeconds(failures < 2 ? 3 : failures < 4 ? 15 : 60));
                    status("Freigabe blockiert: " + FtpErrorMessage.ForUser(error));
                }
            } while (await timer.WaitForNextTickAsync(_stop.Token));
        });
    }

    public async ValueTask DisposeAsync()
    {
        _stop.Cancel();
        try { await _loop.ConfigureAwait(false); } catch (OperationCanceledException) { }
        finally { _stop.Dispose(); }
    }
}
