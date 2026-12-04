namespace MyChannelDeploy.Core;

/// <summary>Write boundary for one already-reviewed FTP deployment plan.</summary>
public interface IRemoteDeploymentWriter
{
    Task EnsureDirectoryAsync(string relativePath, CancellationToken cancellationToken);

    Task UploadFileAsync(string relativePath, string localFile, CancellationToken cancellationToken);

    /// <summary>Completes successfully when the target is already absent.</summary>
    Task DeleteFileAsync(string relativePath, CancellationToken cancellationToken);

    /// <summary>Completes successfully when the target is already absent.</summary>
    Task DeleteDirectoryAsync(string relativePath, CancellationToken cancellationToken);
}
