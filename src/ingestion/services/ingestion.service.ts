import { BadRequestException, Inject, Injectable, InternalServerErrorException } from '@nestjs/common';
import { parse as parseCsv } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';

import { REQUIRED_COLUMNS } from '../../common/constants/data-schema';
import {
  AuthenticatedUser,
  CanonicalOrderRecord,
  DatasetValidationResult,
  OrderPreview,
  UploadManifestEntry,
} from '../../common/types/contracts';
import { buildDatasetCoverage, getOrderAvailability, getOrderCompleteness } from '../../common/utils/coverage';
import { parseDatasetFilename } from '../../common/utils/filename';
import { OrdersRepository } from '../../database/repositories/orders.repository';
import { UploadsRepository } from '../../database/repositories/uploads.repository';
import { STORAGE_PORT } from '../../storage/storage.port';
import type { StoragePort } from '../../storage/storage.port';
import { buildUploadStorageKey } from '../../storage/utils/storage-key';

type RawRow = Record<string, unknown>;

const OPTIONAL_COLUMN_ALIASES = {
  customerName: ['Customer Name', 'Client Name', 'Cliente', 'Customer'],
  customerPhone: ['Customer Phone', 'Customer WhatsApp', 'Client Phone', 'Phone', 'WhatsApp', 'Whatsapp', 'Telefono', 'Teléfono', 'Celular'],
  shipName: ['Ship Name', 'Ship', 'Vessel', 'Vessel Name', 'Shipment Name'],
  shipLatitude: ['Ship Latitude', 'Ship Lat', 'Vessel Latitude', 'Latitude', 'Lat', 'Order Latitude'],
  shipLongitude: ['Ship Longitude', 'Ship Long', 'Vessel Longitude', 'Longitude', 'Lon', 'Lng', 'Order Longitude'],
} as const;

@Injectable()
export class IngestionService {
  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly uploadsRepository: UploadsRepository,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  async ingestFile(
    file: Express.Multer.File,
    user: AuthenticatedUser,
  ): Promise<DatasetValidationResult> {
    const filenameInfo = parseDatasetFilename(file.originalname);
    const rows = await this.parseRows(file);

    if (rows.length === 0) {
      throw new BadRequestException('The uploaded file does not contain rows');
    }

    const fileColumns = Object.keys(rows[0]);
    const requiredColumns = REQUIRED_COLUMNS.map((column) => ({
      column,
      present: fileColumns.includes(column),
    }));

    const missingColumns = requiredColumns.filter((item) => !item.present).map((item) => item.column);
    if (missingColumns.length > 0) {
      throw new BadRequestException(`Missing required columns: ${missingColumns.join(', ')}`);
    }

    const acceptedRecords: CanonicalOrderRecord[] = [];
    const warnings: string[] = [];
    const errors: string[] = [];
    const uploadId = crypto.randomUUID();

    rows.forEach((row, index) => {
      const record = this.normalizeRow(row);
      if (!record.orderId) {
        errors.push(`Row ${index + 2}: missing Order Id`);
        return;
      }
      acceptedRecords.push(record);
    });

    if (acceptedRecords.length === 0) {
      throw new BadRequestException('The uploaded file does not contain valid Order Id values');
    }

    if (!filenameInfo.isValid) {
      warnings.push(
        'Filename does not match the required pattern: dataset_YYYY.csv or dataset_YYYY-MM.xlsx',
      );
    }

    const storageKey = buildUploadStorageKey(uploadId, file.originalname);
    const contentType = this.resolveContentType(file.originalname);

    try {
      await this.storage.putObject({
        key: storageKey,
        body: file.buffer,
        contentType,
      });
    } catch (storageError) {
      const message =
        storageError instanceof Error ? storageError.message : 'Failed to store file in R2';
      throw new InternalServerErrorException(`R2 storage failed: ${message}`);
    }

    const upsertSummary = await this.ordersRepository.upsertMany(acceptedRecords, uploadId);
    const mergedRecords = await this.ordersRepository.findAll();
    const coverage = buildDatasetCoverage(mergedRecords);

    const result: DatasetValidationResult = {
      uploadId,
      filename: file.originalname,
      detectedPeriod: filenameInfo.detectedPeriod,
      filenameValid: filenameInfo.isValid,
      totalRows: rows.length,
      acceptedRows: acceptedRecords.length,
      rejectedRows: rows.length - acceptedRecords.length,
      insertedRows: upsertSummary.insertedRows,
      updatedRows: upsertSummary.updatedRows,
      duplicateRows: upsertSummary.duplicateRows,
      requiredColumns,
      warnings,
      errors,
      coverage,
      previewRows: acceptedRecords.slice(0, 5).map((record) => this.toPreview(record)),
      storageKey,
      contentType,
      fileSizeBytes: file.size,
      storageStatus: 'stored',
    };

    const manifestEntry: UploadManifestEntry = {
      id: uploadId,
      filename: file.originalname,
      detectedPeriod: filenameInfo.detectedPeriod,
      uploadedBy: user.preferredUsername ?? user.email ?? user.sub,
      uploadedAt: new Date().toISOString(),
      totalRows: result.totalRows,
      acceptedRows: result.acceptedRows,
      rejectedRows: result.rejectedRows,
      insertedRows: result.insertedRows,
      updatedRows: result.updatedRows,
      duplicateRows: result.duplicateRows,
      warnings,
      errors,
      coverage,
      storageKey,
      contentType,
      fileSizeBytes: file.size,
      storageStatus: 'stored',
    };

    await this.uploadsRepository.create(manifestEntry);

    return result;
  }

  private resolveContentType(filename: string): string {
    const lowerName = filename.toLowerCase();
    if (lowerName.endsWith('.csv')) {
      return 'text/csv';
    }
    if (lowerName.endsWith('.xlsx')) {
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    }
    return 'application/octet-stream';
  }

  private async parseRows(file: Express.Multer.File): Promise<RawRow[]> {
    const lowerName = file.originalname.toLowerCase();

    if (lowerName.endsWith('.csv')) {
      return parseCsv(file.buffer.toString('utf8'), {
        columns: true,
        skip_empty_lines: true,
        bom: true,
      }) as RawRow[];
    }

    if (lowerName.endsWith('.xlsx')) {
      return this.parseExcelRows(file.buffer);
    }

    throw new BadRequestException('Unsupported file type');
  }

  private async parseExcelRows(buffer: Buffer): Promise<RawRow[]> {
    const sheet = await readSheet(buffer);
    const [headerRow, ...dataRows] = sheet;

    if (!headerRow) {
      return [];
    }

    const headers = headerRow.map((cell) => this.toStringValue(cell) ?? '');

    return dataRows.map((row) =>
      headers.reduce<RawRow>((record, header, index) => {
        if (header) {
          record[header] = row[index] ?? null;
        }
        return record;
      }, {}),
    );
  }

  private normalizeRow(row: RawRow): CanonicalOrderRecord {
    return {
      orderId: this.toStringValue(row['Order Id']) ?? '',
      customerId: this.toStringValue(row['Customer Id']),
      customerName: this.toStringValue(this.getOptionalField(row, OPTIONAL_COLUMN_ALIASES.customerName)),
      customerPhone: this.toPhoneValue(this.getOptionalField(row, OPTIONAL_COLUMN_ALIASES.customerPhone)),
      orderDate: this.toDateValue(row['Order Date']),
      shippingDate: this.toDateValue(row['Shipping Date']),
      daysShippingReal: this.toNumberValue(row['Days for shipping (real)']),
      daysShipmentScheduled: this.toNumberValue(row['Days for shipment (scheduled)']),
      shippingMode: this.toStringValue(row['Shipping Mode']),
      orderRegion: this.toStringValue(row['Order Region']),
      market: this.toStringValue(row['Market']),
      categoryName: this.toStringValue(row['Category Name']),
      sales: this.toNumberValue(row['Sales']),
      productPrice: this.toNumberValue(row['Product Price']),
      orderItemDiscount: this.toNumberValue(row['Order Item Discount']),
      benefitPerOrder: this.toNumberValue(row['Benefit per order']),
      orderProfitPerOrder: this.toNumberValue(row['Order Profit Per Order']),
      lateDeliveryRisk: this.toNumberValue(row['Late_delivery_risk']),
      customerSegment: this.toStringValue(row['Customer Segment']),
      shipName: this.toStringValue(this.getOptionalField(row, OPTIONAL_COLUMN_ALIASES.shipName)),
      shipLatitude: this.toNumberValue(this.getOptionalField(row, OPTIONAL_COLUMN_ALIASES.shipLatitude)),
      shipLongitude: this.toNumberValue(this.getOptionalField(row, OPTIONAL_COLUMN_ALIASES.shipLongitude)),
    };
  }

  private toPreview(record: CanonicalOrderRecord): OrderPreview {
    return {
      ...record,
      completeness: getOrderCompleteness(record),
      availability: getOrderAvailability(record),
    };
  }

  private toStringValue(value: unknown): string | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    return String(value).trim();
  }

  private toDateValue(value: unknown): string | null {
    const text = this.toStringValue(value);
    if (!text) {
      return null;
    }
    const parsed = new Date(text);
    if (Number.isNaN(parsed.getTime())) {
      return text;
    }
    return parsed.toISOString().slice(0, 10);
  }

  private toNumberValue(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private toPhoneValue(value: unknown): string | null {
    const text = this.toStringValue(value);
    if (!text) {
      return null;
    }

    const normalized = text.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
    return normalized || null;
  }

  private getOptionalField(row: RawRow, aliases: readonly string[]): unknown {
    const entries = Object.entries(row);
    const normalizedAliases = new Set(aliases.map((alias) => this.normalizeColumnName(alias)));

    for (const [key, value] of entries) {
      if (normalizedAliases.has(this.normalizeColumnName(key))) {
        return value;
      }
    }

    return null;
  }

  private normalizeColumnName(value: string) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase();
  }
}
