import { Injectable } from '@nestjs/common';

import { FastApiMlClient } from '../clients/fastapi-ml.client';
import { FeatureVectorPayload } from '../types/feature-vector.type';
import { MlPredictionResponse } from '../types/ml-prediction-response.type';

export interface MlAnalysisPort {
  analyzeDataset(): Promise<{ status: string }>;
  predictBatch(
    vectors: FeatureVectorPayload[],
    modelName?: string,
  ): Promise<MlPredictionResponse[]>;
}

@Injectable()
export class MlService implements MlAnalysisPort {
  constructor(private readonly fastApiMlClient: FastApiMlClient) {}

  analyzeDataset(): Promise<{ status: string }> {
    return this.fastApiMlClient.health();
  }

  predictBatch(
    vectors: FeatureVectorPayload[],
    modelName?: string,
  ): Promise<MlPredictionResponse[]> {
    return this.fastApiMlClient.predictBatch(vectors, modelName);
  }
}
