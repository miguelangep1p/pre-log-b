export interface FeatureVectorPayload {
  entityType: 'client' | 'order' | 'region';
  entityId: string;
  features: Record<string, number>;
}
