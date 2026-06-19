import { Injectable } from '@nestjs/common';

import { AutomationConfig, AutomationExecution } from '../../common/types/contracts';
import { OrdersRepository } from '../../database/repositories/orders.repository';

@Injectable()
export class AutomationService {
  private config: AutomationConfig = {
    active: false,
    frequency: 'diaria',
    scheduledTime: '02:00',
    keepManualUpload: true,
    lastRunStatus: 'pendiente',
    lastRunAt: null,
    processedRecords: 0,
  };

  private history: AutomationExecution[] = [];

  constructor(private readonly ordersRepository: OrdersRepository) {}

  async getConfig(): Promise<AutomationConfig> {
    return {
      ...this.config,
      processedRecords: await this.ordersRepository.count(),
    };
  }

  async updateConfig(nextConfig: Partial<AutomationConfig>): Promise<AutomationConfig> {
    this.config = {
      ...this.config,
      ...nextConfig,
    };
    return this.getConfig();
  }

  async runNow(): Promise<AutomationExecution> {
    const now = new Date();
    const processedRecords = await this.ordersRepository.count();
    const execution: AutomationExecution = {
      id: `run-${now.getTime()}`,
      executedAt: now.toISOString(),
      type: 'manual',
      status: 'exitosa',
      processedRecords,
      filename: processedRecords > 0 ? 'dataset-consolidado.csv' : 'sin-dataset.csv',
      duration: processedRecords > 0 ? '00:00:04' : '00:00:01',
      observation:
        processedRecords > 0
          ? 'Ejecucion simulada sobre dataset consolidado actual.'
          : 'No hay registros cargados; se registro la ejecucion sin procesamiento.',
    };

    this.history = [execution, ...this.history].slice(0, 30);
    this.config = {
      ...this.config,
      lastRunAt: execution.executedAt,
      lastRunStatus: execution.status,
      processedRecords,
    };

    return execution;
  }

  async getHistory(): Promise<AutomationExecution[]> {
    if (this.history.length > 0) {
      return this.history;
    }

    const processedRecords = await this.ordersRepository.count();
    return [
      {
        id: 'run-demo-1',
        executedAt: new Date(Date.now() - 86400000).toISOString(),
        type: 'automatica',
        status: 'pendiente',
        processedRecords,
        filename: 'dataco-scheduled.csv',
        duration: '00:00:00',
        observation: 'Primer ciclo automatico pendiente de activacion.',
      },
    ];
  }
}
