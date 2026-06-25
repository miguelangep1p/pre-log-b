export interface MlClassificationPredictionResponse {
  probability: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  mainFactor: string;
  recommendation: string;
}

export interface MlRegressionPredictionResponse {
  predictedValue: number;
  modelName: string;
  target: string;
  mainFactor: string;
  recommendation: string;
}

export type MlPredictionResponse =
  | MlClassificationPredictionResponse
  | MlRegressionPredictionResponse;
