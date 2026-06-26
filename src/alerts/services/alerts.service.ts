import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';

import { AlertConfig, AlertEmailSettings, AlertTemplate } from '../../common/types/contracts';
import { EMAIL_TEMPLATE_VARIABLES } from '../constants/email-template-variables';

const TEMPLATE_VARIABLES = [
  '{{cliente}}',
  '{{pedido}}',
  '{{nivel_riesgo}}',
  '{{probabilidad}}',
  '{{fecha_estimada}}',
  '{{dias_retraso}}',
  '{{factor_principal}}',
  '{{recomendacion}}',
];

@Injectable()
export class AlertsService implements OnModuleInit {
  private readonly storagePath = join(process.cwd(), 'data', 'alert-configs.json');
  private readonly emailSettingsPath = join(process.cwd(), 'data', 'alert-email-settings.json');
  private configs: AlertConfig[] = [];
  private emailSettings: AlertEmailSettings = this.createDefaultEmailSettings();

  onModuleInit() {
    this.configs = this.loadConfigs();
    this.emailSettings = this.loadEmailSettings();
  }

  getConfigs(): AlertConfig[] {
    return this.configs;
  }

  updateConfig(id: string, patch: Partial<AlertConfig>): AlertConfig {
    const index = this.findIndex(id);
    this.configs[index] = {
      ...this.configs[index],
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    this.persistConfigs();
    return this.configs[index];
  }

  toggleConfig(id: string): AlertConfig {
    const config = this.getById(id);
    return this.updateConfig(id, { active: !config.active });
  }

  saveTemplate(id: string, body: string): AlertTemplate {
    const config = this.getById(id);
    const template = {
      ...config.template,
      body,
      updatedAt: new Date().toISOString(),
    };
    this.updateConfig(id, { template });
    return template;
  }

  getEmailSettings(): AlertEmailSettings {
    return this.emailSettings;
  }

  saveEmailSettings(patch: Pick<AlertEmailSettings, 'subject' | 'body'>): AlertEmailSettings {
    this.emailSettings = {
      ...this.emailSettings,
      subject: patch.subject,
      body: patch.body,
      updatedAt: new Date().toISOString(),
    };
    this.persistEmailSettings();
    return this.emailSettings;
  }

  getById(id: string): AlertConfig {
    const config = this.configs.find((item) => item.id === id);
    if (!config) {
      throw new NotFoundException(`Alert config ${id} not found`);
    }
    return config;
  }

  private findIndex(id: string): number {
    const index = this.configs.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new NotFoundException(`Alert config ${id} not found`);
    }
    return index;
  }

  private loadConfigs(): AlertConfig[] {
    if (existsSync(this.storagePath)) {
      try {
        const parsed = JSON.parse(readFileSync(this.storagePath, 'utf-8')) as AlertConfig[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch {
        // Usar seed si el archivo está corrupto.
      }
    }

    const seed = this.seedConfigs();
    this.persistConfigs(seed);
    return seed;
  }

  private persistConfigs(configs: AlertConfig[] = this.configs) {
    mkdirSync(dirname(this.storagePath), { recursive: true });
    writeFileSync(this.storagePath, JSON.stringify(configs, null, 2), 'utf-8');
  }

  private loadEmailSettings(): AlertEmailSettings {
    if (existsSync(this.emailSettingsPath)) {
      try {
        const parsed = JSON.parse(readFileSync(this.emailSettingsPath, 'utf-8')) as AlertEmailSettings;
        if (parsed.subject && parsed.body) {
          return {
            ...this.createDefaultEmailSettings(),
            ...parsed,
            variables: [...EMAIL_TEMPLATE_VARIABLES],
          };
        }
      } catch {
        // Usar seed si el archivo está corrupto.
      }
    }

    const seed = this.createDefaultEmailSettings();
    this.persistEmailSettings(seed);
    return seed;
  }

  private persistEmailSettings(settings: AlertEmailSettings = this.emailSettings) {
    mkdirSync(dirname(this.emailSettingsPath), { recursive: true });
    writeFileSync(this.emailSettingsPath, JSON.stringify(settings, null, 2), 'utf-8');
  }

  private createDefaultEmailSettings(): AlertEmailSettings {
    const now = new Date().toISOString();
    return {
      subject: 'Alerta SILOC - {{tipo_alerta}}',
      body:
        'Hola {{cliente}}, detectamos un riesgo {{nivel_riesgo}} asociado al pedido {{pedido}}. Probabilidad: {{probabilidad}}%. Factor principal: {{factor_principal}}. Recomendacion: {{recomendacion}}.',
      variables: [...EMAIL_TEMPLATE_VARIABLES],
      updatedAt: now,
    };
  }

  private seedConfigs(): AlertConfig[] {
    return [
      this.createConfig(
        'late-delivery',
        'Riesgo de entrega tardia',
        'Detecta pedidos con alta probabilidad de incumplir la fecha estimada.',
        'critical',
      ),
      this.createConfig(
        'customer-deterioration',
        'Deterioro del cliente',
        'Identifica clientes con patron recurrente de incidencias o menor frecuencia.',
        'high',
      ),
      this.createConfig(
        'delay-accumulation',
        'Acumulacion de retrasos',
        'Agrupa pedidos con retrasos repetidos para intervencion operativa.',
        'high',
      ),
      this.createConfig(
        'critical-client',
        'Cliente critico por frecuencia de incidencias',
        'Prioriza clientes con incidencias frecuentes y riesgo comercial alto.',
        'medium',
      ),
    ];
  }

  private createConfig(
    id: string,
    alertType: string,
    description: string,
    riskThreshold: AlertConfig['riskThreshold'],
  ): AlertConfig {
    const now = new Date().toISOString();
    return {
      id,
      alertType,
      description,
      active: true,
      channel: 'both',
      riskThreshold,
      frequency: 'inmediata',
      template: {
        id: `template-${id}`,
        body:
          'Hola {{cliente}}, detectamos un riesgo {{nivel_riesgo}} asociado al pedido {{pedido}}. Probabilidad: {{probabilidad}}%. Factor principal: {{factor_principal}}. Recomendacion: {{recomendacion}}.',
        variables: TEMPLATE_VARIABLES,
        updatedAt: now,
      },
      updatedAt: now,
    };
  }
}
