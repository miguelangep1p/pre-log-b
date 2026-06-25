import { UploadManifestEntry } from '../../common/types/contracts';
import { UploadEntity } from '../entities/upload.entity';

export function mapUploadEntityToManifest(entity: UploadEntity): UploadManifestEntry {
  return {
    id: entity.id,
    filename: entity.filename,
    detectedPeriod: entity.detectedPeriod,
    uploadedBy: entity.uploadedBy,
    uploadedAt: entity.uploadedAt,
    totalRows: entity.totalRows,
    acceptedRows: entity.acceptedRows,
    rejectedRows: entity.rejectedRows,
    insertedRows: entity.insertedRows,
    updatedRows: entity.updatedRows,
    duplicateRows: entity.duplicateRows,
    warnings: entity.warnings,
    errors: entity.errors,
    coverage: entity.coverage,
    storageKey: entity.storageKey,
    contentType: entity.contentType,
    fileSizeBytes: entity.fileSizeBytes,
    storageStatus: entity.storageStatus as UploadManifestEntry['storageStatus'],
  };
}

export function mapManifestToUploadEntity(entry: UploadManifestEntry): UploadEntity {
  const entity = new UploadEntity();
  entity.id = entry.id;
  entity.filename = entry.filename;
  entity.detectedPeriod = entry.detectedPeriod;
  entity.uploadedBy = entry.uploadedBy;
  entity.uploadedAt = entry.uploadedAt;
  entity.totalRows = entry.totalRows;
  entity.acceptedRows = entry.acceptedRows;
  entity.rejectedRows = entry.rejectedRows;
  entity.insertedRows = entry.insertedRows;
  entity.updatedRows = entry.updatedRows;
  entity.duplicateRows = entry.duplicateRows;
  entity.warnings = entry.warnings;
  entity.errors = entry.errors;
  entity.coverage = entry.coverage;
  entity.storageKey = entry.storageKey;
  entity.contentType = entry.contentType;
  entity.fileSizeBytes = entry.fileSizeBytes;
  entity.storageStatus = entry.storageStatus;
  return entity;
}
