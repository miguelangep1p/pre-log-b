import { Column, Entity, PrimaryColumn } from 'typeorm';

import type { DatasetCoverage } from '../../common/types/contracts';

@Entity({ name: 'uploads' })
export class UploadEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text' })
  filename!: string;

  @Column({ name: 'detected_period', type: 'text', nullable: true })
  detectedPeriod!: string | null;

  @Column({ name: 'uploaded_by', type: 'text' })
  uploadedBy!: string;

  @Column({ name: 'uploaded_at', type: 'text' })
  uploadedAt!: string;

  @Column({ name: 'total_rows', type: 'integer' })
  totalRows!: number;

  @Column({ name: 'accepted_rows', type: 'integer' })
  acceptedRows!: number;

  @Column({ name: 'rejected_rows', type: 'integer' })
  rejectedRows!: number;

  @Column({ name: 'inserted_rows', type: 'integer' })
  insertedRows!: number;

  @Column({ name: 'updated_rows', type: 'integer' })
  updatedRows!: number;

  @Column({ name: 'duplicate_rows', type: 'integer' })
  duplicateRows!: number;

  @Column({ name: 'warnings_json', type: 'jsonb' })
  warnings!: string[];

  @Column({ name: 'errors_json', type: 'jsonb' })
  errors!: string[];

  @Column({ name: 'coverage_json', type: 'jsonb' })
  coverage!: DatasetCoverage;

  @Column({ name: 'storage_key', type: 'text', nullable: true })
  storageKey!: string | null;

  @Column({ name: 'content_type', type: 'text', nullable: true })
  contentType!: string | null;

  @Column({ name: 'file_size_bytes', type: 'integer', nullable: true })
  fileSizeBytes!: number | null;

  @Column({ name: 'storage_status', type: 'text', nullable: true })
  storageStatus!: string | null;
}
