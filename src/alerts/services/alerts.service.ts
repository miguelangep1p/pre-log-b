import { Injectable, NotFoundException } from '@nestjs/common';

import { AlertConfig, AlertTemplate } from '../../common/types/contracts';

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
export class AlertsService {
  private configs: AlertConfig[] = [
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
