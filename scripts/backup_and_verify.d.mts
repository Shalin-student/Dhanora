export interface BackupVerificationManifest {
  ok: boolean;
  createdAt: string;
  backupFile: string;
  backupPath: string;
  manifestPath: string;
  sizeBytes: number;
  sha256: string;
  schemaVersion: number;
  householdsVerified: number;
  transactionsVerified: number;
  sqliteIntegrityCheck: string;
  paiseDrift: number;
  paiseParityExact: boolean;
}

export function runBackupAndRestoreVerification(options?: {
  sourceSqlitePath?: string | null;
  d1SqlDumpPath?: string | null;
  outputDir?: string | null;
  selfTest?: boolean;
}): BackupVerificationManifest;
