import { Injectable } from '@nestjs/common';

import { AppConfigService } from '../../config/app-config.service';
import { FeatureVectorPayload } from '../types/feature-vector.type';
import { MlPredictionResponse } from '../types/ml-prediction-response.type';

@Injectable()
export class FastApiMlClient {
  constructor(private readonly config: AppConfigService) {}

  async health(): Promise<{ status: string }> {
    return this.getJson('/health');
  }

  async predictBatch(
    vectors: FeatureVectorPayload[],
    modelName?: string,
  ): Promise<MlPredictionResponse[]> {
    return this.postJson('/predict/batch', { vectors, modelName });
  }

  private async getJson<T>(path: string): Promise<T> {
    const response = await fetch(this.buildUrl(path));
    return this.parseResponse<T>(response);
  }

  private async postJson<T>(path: string, body: unknown): Promise<T> {
    const response = await fetch(this.buildUrl(path), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return this.parseResponse<T>(response);
  }

  private buildUrl(path: string) {
    return `${this.config.fastApiMlUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
  }

  private async parseResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || `FastAPI ML request failed with ${response.status}`);
    }
    return (await response.json()) as T;
  }
}
