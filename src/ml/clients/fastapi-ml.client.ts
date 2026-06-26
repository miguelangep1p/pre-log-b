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
    // #region agent log
    const payload = body as { modelName?: string; vectors?: Array<{ features?: Record<string, unknown> }> };
    const sampleFeatures = payload.vectors?.[0]?.features ?? {};
    fetch('http://127.0.0.1:7538/ingest/94b4c513-c875-4468-996b-97f7e71ec987',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'c6e5cc'},body:JSON.stringify({sessionId:'c6e5cc',location:'fastapi-ml.client.ts:postJson',message:'ML batch request',data:{path,modelName:payload.modelName,vectorCount:payload.vectors?.length??0,sampleFeatureTypes:Object.fromEntries(Object.entries(sampleFeatures).map(([k,v])=>[k,typeof v]))},timestamp:Date.now(),hypothesisId:'B-D',runId:'pre-fix'})}).catch(()=>{});
    // #endregion
    const response = await fetch(this.buildUrl(path), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    // #region agent log
    if (!response.ok) {
      const errText = await response.clone().text();
      fetch('http://127.0.0.1:7538/ingest/94b4c513-c875-4468-996b-97f7e71ec987',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'c6e5cc'},body:JSON.stringify({sessionId:'c6e5cc',location:'fastapi-ml.client.ts:postJson',message:'ML batch error',data:{status:response.status,errorPreview:errText.slice(0,300)},timestamp:Date.now(),hypothesisId:'A-C',runId:'pre-fix'})}).catch(()=>{});
    }
    // #endregion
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
