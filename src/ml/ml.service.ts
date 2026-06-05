import { Injectable } from '@nestjs/common';

export interface MlAnalysisPort {
  analyzeDataset(): Promise<{ status: 'not_implemented' }>;
}

@Injectable()
export class MlService implements MlAnalysisPort {
  async analyzeDataset(): Promise<{ status: 'not_implemented' }> {
    return { status: 'not_implemented' };
  }
}
