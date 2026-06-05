export type UserRole = 'admin' | 'analyst' | 'viewer';

export interface AuthenticatedUser {
  sub: string;
  email?: string;
  name?: string;
  preferredUsername?: string;
  roles: UserRole[];
}

export interface CanonicalOrderRecord {
  orderId: string;
  customerId: string | null;
  orderDate: string | null;
  shippingDate: string | null;
  daysShippingReal: number | null;
  daysShipmentScheduled: number | null;
  shippingMode: string | null;
  orderRegion: string | null;
  market: string | null;
  categoryName: string | null;
  sales: number | null;
  benefitPerOrder: number | null;
  orderProfitPerOrder: number | null;
  lateDeliveryRisk: number | null;
  customerSegment: string | null;
  createdAt?: string;
  updatedAt?: string;
  lastUploadId?: string;
}

export interface ModuleCoverageEntry {
  eligible: number;
  total: number;
  percentage: number;
}

export interface DatasetCoverage {
  lateDelivery: ModuleCoverageEntry;
  financialImpact: ModuleCoverageEntry;
  customerDeterioration: ModuleCoverageEntry;
}

export interface RequiredColumnStatus {
  column: string;
  present: boolean;
}

export interface OrderAvailability {
  lateDelivery: boolean;
  financialImpact: boolean;
  customerDeterioration: boolean;
}

export interface OrderPreview extends CanonicalOrderRecord {
  completeness: number;
  availability: OrderAvailability;
}

export interface DatasetValidationResult {
  uploadId: string;
  filename: string;
  detectedPeriod: string | null;
  filenameValid: boolean;
  totalRows: number;
  acceptedRows: number;
  rejectedRows: number;
  insertedRows: number;
  updatedRows: number;
  duplicateRows: number;
  requiredColumns: RequiredColumnStatus[];
  warnings: string[];
  errors: string[];
  coverage: DatasetCoverage;
  previewRows: OrderPreview[];
}

export interface UploadManifestEntry {
  id: string;
  filename: string;
  detectedPeriod: string | null;
  uploadedBy: string;
  uploadedAt: string;
  totalRows: number;
  acceptedRows: number;
  rejectedRows: number;
  insertedRows: number;
  updatedRows: number;
  duplicateRows: number;
  warnings: string[];
  errors: string[];
  coverage: DatasetCoverage;
}

export interface DatasetMetadata {
  rowCount: number;
  uploadCount: number;
  lastUpdatedAt: string | null;
  coverage: DatasetCoverage;
}
