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
}
