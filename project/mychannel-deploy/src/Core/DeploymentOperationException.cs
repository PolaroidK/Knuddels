using System.IO;
using RelativePathValidator = MyChannelDeploy.Core.RelativePath;

namespace MyChannelDeploy.Core;

/// <summary>
/// Identifies the individual FTP operation that failed without including a
/// server URL, credentials, or an absolute local path in the user-facing text.
/// </summary>
public sealed class DeploymentOperationException : IOException
{
    public DeploymentOperationException(PlannedOperation operation, string relativePath, Exception innerException)
        : base($"{Describe(operation)} fehlgeschlagen bei „{RelativePathValidator.Validate(relativePath)}“: {innerException.Message}", innerException)
    {
        Operation = operation;
        RelativePath = RelativePathValidator.Validate(relativePath);
    }

    public PlannedOperation Operation { get; }

    public string RelativePath { get; }

    private static string Describe(PlannedOperation operation) => operation switch
    {
        PlannedOperation.Upload => "Hochladen",
        PlannedOperation.CreateDirectory => "Ordner anlegen",
        PlannedOperation.DeleteFile => "Datei löschen",
        PlannedOperation.DeleteDirectory => "Ordner löschen",
        _ => "FTP-Vorgang",
    };
}
