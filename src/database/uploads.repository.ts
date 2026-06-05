import { Injectable } from '@nestjs/common';
import Database from 'better-sqlite3';

import { DatasetCoverage, UploadManifestEntry } from '../common/types/contracts';
import { DatabaseService } from './database.service';

interface UploadRow {
  id: string;
  filename: string;
  detected_period: string | null;
  uploaded_by: string;
  uploaded_at: string;
  total_rows: number;
  accepted_rows: number;
  rejected_rows: number;
  inserted_rows: number;
  updated_rows: number;
  duplicate_rows: number;
  warnings_json: string;
  errors_json: string;
  coverage_json: string;
}

@Injectable()
export class UploadsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  create(entry: UploadManifestEntry, db: Database.Database = this.databaseService.connection) {
    db
      .prepare(
        `
        INSERT INTO uploads (
          id,
          filename,
          detected_period,
          uploaded_by,
          uploaded_at,
          total_rows,
          accepted_rows,
          rejected_rows,
          inserted_rows,
          updated_rows,
          duplicate_rows,
          warnings_json,
          errors_json,
          coverage_json
        ) VALUES (
          @id,
          @filename,
          @detectedPeriod,
          @uploadedBy,
          @uploadedAt,
          @totalRows,
          @acceptedRows,
          @rejectedRows,
          @insertedRows,
          @updatedRows,
          @duplicateRows,
          @warningsJson,
          @errorsJson,
          @coverageJson
        )
      `,
      )
      .run({
        ...entry,
        warningsJson: JSON.stringify(entry.warnings),
        errorsJson: JSON.stringify(entry.errors),
        coverageJson: JSON.stringify(entry.coverage),
      });
  }

  list(): UploadManifestEntry[] {
    const rows = this.databaseService.connection
      .prepare(
        `
        SELECT
          id,
          filename,
          detected_period,
          uploaded_by,
          uploaded_at,
          total_rows,
          accepted_rows,
          rejected_rows,
          inserted_rows,
          updated_rows,
          duplicate_rows,
          warnings_json,
          errors_json,
          coverage_json
        FROM uploads
        ORDER BY uploaded_at DESC
      `,
      )
      .all() as UploadRow[];

    return rows.map((row) => this.mapRow(row));
  }

  count(): number {
    const result = this.databaseService.connection
      .prepare('SELECT COUNT(*) AS total FROM uploads')
      .get() as { total: number };
    return result.total;
  }

  private mapRow(row: UploadRow): UploadManifestEntry {
    return {
      id: row.id,
      filename: row.filename,
      detectedPeriod: row.detected_period,
      uploadedBy: row.uploaded_by,
      uploadedAt: row.uploaded_at,
      totalRows: row.total_rows,
      acceptedRows: row.accepted_rows,
      rejectedRows: row.rejected_rows,
      insertedRows: row.inserted_rows,
      updatedRows: row.updated_rows,
      duplicateRows: row.duplicate_rows,
      warnings: JSON.parse(row.warnings_json) as string[],
      errors: JSON.parse(row.errors_json) as string[],
      coverage: JSON.parse(row.coverage_json) as DatasetCoverage,
    };
  }
}
