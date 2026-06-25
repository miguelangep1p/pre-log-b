export type FeatureValue = string | number;

export interface FeatureVectorPayload {
  entityType: 'client' | 'order' | 'region';
  entityId: string;
  features: Record<string, FeatureValue>;
}
