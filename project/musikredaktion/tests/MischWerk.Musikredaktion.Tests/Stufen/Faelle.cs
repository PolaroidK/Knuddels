using System.IO;
using MischWerk.MusikSchnitt;

// Zugang der xUnit-Tests zu den Prüfungen des Prüfprogramms (deren Methoden sind privat in Program).
internal static partial class Program
{
    /// <summary>Quelltitel der Schnittansicht im Fensterlauf; im früheren Gesamtlauf entstand er durch die vorangehende Schnittprüfung.</summary>
    static Task SchnittSourceAsync() => SelfTest.Run(new AudioEngine(SchnittWorkspace.AssetDirectory), SchnittWorkspace.AssetDirectory,
        Path.Combine(_root, "Musikschnitt", "Engine"), null, null);

    internal static class Faelle
    {
        // Grundlagen
        internal static void ClientConfiguration() => ClientConfigurationAudit();
        internal static Task Session() => SessionAsync();
        internal static Task FullService() => FullServiceAuditAsync();
        internal static void Startup() => StartupAudit();
        internal static void IdentityMigration() => IdentityMigrationAudit();
        internal static Task ProcessingPersistence() => ProcessingPersistenceAuditAsync();
        internal static Task StandardsStorage() => StandardsStorageAuditAsync();
        // Grundtest
        internal static Task Workspace() => WorkspaceAuditAsync(AudioFixture, Path.Combine(_root, "Aufbereitungsprüfung"));
        internal static Task PreparationRecovery() => PreparationRecoveryAuditAsync();
        // Download
        internal static Task DownloadEngine() => DownloadEngineAuditAsync();
        // Aufbereitung
        internal static Task BulkPreparationFailure() => BulkPreparationFailureAuditAsync();
        internal static Task ManualMetadata() => ManualMetadataAuditAsync();
        internal static void MetadataAudioEnvelope() => MetadataAudioEnvelopeAudit();
        internal static Task PreparationConfirmation() => PreparationConfirmationAuditAsync();
        internal static Task CleanMetadata() => CleanMetadataAuditAsync(AudioFixture, Path.Combine(_root, "Korrekturstatus"));
        internal static void AudioCandidates() => AudioCandidateAudit();
        internal static Task MetadataUnification() => MetadataUnificationAuditAsync();
        internal static Task FingerprintLookup() => FingerprintLookupAuditAsync();
        internal static Task Metadata() => MetadataAsync();
        internal static Task ActiveMetadata() => ActiveMetadataAuditAsync();
        internal static Task LibraryReview() => LibraryReviewAuditAsync();
        // Ramp
        internal static Task RampQueue() => RampQueueAuditAsync();
        internal static void RampPolicy() => RampPolicyAudit();
        internal static void RampContract() => RampContractAudit();
        internal static Task RampDecoder() => RampDecoderAuditAsync();
        // Schnitt
        internal static Task Schnitt() => SchnittAuditAsync();
        // Gemeinsame Musik
        internal static Task SharedMp3Protocol() => SharedMp3ProtocolAuditAsync();
        internal static Task MusicFileCommit() => MusicFileCommitAuditAsync();
        internal static Task SharedMusic() => SharedMusicAuditAsync();
        internal static Task IncrementalSync() => IncrementalSyncAuditAsync();
        internal static Task CatalogCost() => CatalogCostAuditAsync();
        internal static Task CatalogMemory() => CatalogMemoryAuditAsync();
        internal static Task AudioIdentityTransition() => AudioIdentityTransitionAuditAsync();
        internal static Task MusicRebuild() => MusicRebuildAuditAsync();
        internal static Task MusicDuplicates() => MusicDuplicateAuditAsync();
        internal static Task MusicTransfers() => MusicTransferAuditAsync();
        internal static Task SharedQuality() => SharedQualityAuditAsync();
        internal static Task RealtimeReplica() => RealtimeReplicaAuditAsync();
        internal static Task SharedAccess() => SharedAccessAuditAsync();
        internal static Task SharedRampTransfer() => SharedRampTransferAuditAsync();
        internal static Task SharedRightsTransfer() => SharedRightsTransferAuditAsync();
        internal static Task SharedTags() => SharedTagsAuditAsync();
        internal static Task ExistingLibraryRefresh() => ExistingLibraryRefreshAuditAsync();
        internal static Task SharedRestore() => SharedRestoreAuditAsync();
        internal static Task SharedRemoval() => SharedRemovalAuditAsync();
        internal static Task SharedSyncImprovements() => SharedSyncImprovementsAuditAsync();
    }
}
