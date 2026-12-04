namespace MyChannelDeploy.Core;

/// <summary>Applies a plan and commits only completed operations to ServerState.</summary>
public sealed class DeploymentExecutor
{
    public async Task ExecuteAsync(
        IEnumerable<PlannedAction> actions,
        IReadOnlyDictionary<string, FileState> localFiles,
        ServerState server,
        IRemoteDeploymentWriter remote,
        IProgress<PlannedAction>? completed = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(actions);
        ArgumentNullException.ThrowIfNull(localFiles);
        ArgumentNullException.ThrowIfNull(server);
        ArgumentNullException.ThrowIfNull(remote);

        foreach (var action in actions)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var relative = RelativePath.Validate(action.RelativePath);
            try
            {
                switch (action.Operation)
                {
                    case PlannedOperation.Upload:
                        if (action.LocalFile is null || !localFiles.TryGetValue(relative, out var state))
                        {
                            throw new InvalidOperationException($"Lokaler Upload-Zustand fehlt: {relative}");
                        }

                        await remote.UploadFileAsync(relative, action.LocalFile, cancellationToken);
                        SyncPlanner.UpdateServerAfterUpload(server, relative, state);
                        break;

                    case PlannedOperation.CreateDirectory:
                        await remote.EnsureDirectoryAsync(relative, cancellationToken);
                        server.Directories.Add(relative);
                        break;

                    case PlannedOperation.DeleteFile:
                        await remote.DeleteFileAsync(relative, cancellationToken);
                        server.Files.Remove(relative);
                        break;

                    case PlannedOperation.DeleteDirectory:
                        await remote.DeleteDirectoryAsync(relative, cancellationToken);
                        server.Directories.Remove(relative);
                        break;

                    default:
                        throw new ArgumentOutOfRangeException(nameof(action.Operation), action.Operation, "Unbekannte Bereitstellungsaktion.");
                }
            }
            catch (OperationCanceledException)
            {
                throw;
            }
            catch (DeploymentOperationException)
            {
                throw;
            }
            catch (Exception exception)
            {
                throw new DeploymentOperationException(action.Operation, relative, exception);
            }

            completed?.Report(action);
        }
    }
}
