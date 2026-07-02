import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import {
  AutomationConfig,
  AutomationExecution,
} from '../../common/types/contracts';
import { OrdersRepository } from '../../database/repositories/orders.repository';

const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  active: false,
  frequency: 'diaria',
  scheduledTime: '02:00',
  keepManualUpload: true,
  lastRunStatus: 'pendiente',
  lastRunAt: null,
  processedRecords: 0,
};

@Injectable()
export class AutomationService implements OnModuleInit {
  private readonly logger = new Logger(AutomationService.name);
  private readonly configPath = join(
    process.cwd(),
    'data',
    'automation-config.json',
  );
  private config: AutomationConfig = { ...DEFAULT_AUTOMATION_CONFIG };

  private history: AutomationExecution[] = [];

  constructor(private readonly ordersRepository: OrdersRepository) {}

  async onModuleInit(): Promise<void> {
    await this.loadConfig();
  }

  async getConfig(): Promise<AutomationConfig> {
    return {
      ...this.config,
      processedRecords: await this.ordersRepository.count(),
    };
  }

  async updateConfig(
    nextConfig: Partial<AutomationConfig>,
  ): Promise<AutomationConfig> {
    this.config = {
      ...this.config,
      ...nextConfig,
    };
    await this.saveConfig();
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
      filename:
        processedRecords > 0 ? 'dataset-consolidado.csv' : 'sin-dataset.csv',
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
    await this.saveConfig();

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

  private async loadConfig(): Promise<void> {
    try {
      const content = await readFile(this.configPath, 'utf8');
      const persistedConfig = JSON.parse(content) as Partial<AutomationConfig>;
      this.config = {
        ...DEFAULT_AUTOMATION_CONFIG,
        ...persistedConfig,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.logger.warn(
          `Invalid automation config file, using defaults: ${(error as Error).message}`,
        );
      }
      this.config = { ...DEFAULT_AUTOMATION_CONFIG };
      await this.saveConfig();
    }
  }

  private async saveConfig(): Promise<void> {
    await mkdir(dirname(this.configPath), { recursive: true });
    await writeFile(
      this.configPath,
      `${JSON.stringify(this.config, null, 2)}\n`,
      'utf8',
    );
  }
}
