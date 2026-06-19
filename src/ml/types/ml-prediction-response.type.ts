export interface MlPredictionResponse {
  probability: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  mainFactor: string;
  recommendation: string;
}
