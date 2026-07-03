import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';

import {
  AlertConfig,
  AlertEmailSettings,
  AlertModule,
  AlertTemplate,
} from '../../common/types/contracts';
import { EMAIL_TEMPLATE_VARIABLES } from '../constants/email-template-variables';

const TEMPLATE_VARIABLES = [
  '{{codigo_alerta}}',
  '{{tipo_alerta}}',
  '{{cliente}}',
  '{{pedido}}',
  '{{nivel_riesgo}}',
  '{{probabilidad}}',
  '{{modulo}}',
  '{{modelo}}',
  '{{estado_envio}}',
  '{{estado_operacion}}',
  '{{fecha_estimada}}',
  '{{dias_retraso}}',
  '{{factor_principal}}',
  '{{recomendacion}}',
];

@Injectable()
export class AlertsService implements OnModuleInit {
  private readonly storagePath = join(
    process.cwd(),
    'data',
    'alert-configs.json',
  );
  private readonly emailSettingsPath = join(
    process.cwd(),
    'data',
    'alert-email-settings.json',
  );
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

  saveEmailSettings(
    patch: Pick<AlertEmailSettings, 'subject' | 'body'>,
  ): AlertEmailSettings {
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
        const parsed = JSON.parse(
          readFileSync(this.storagePath, 'utf-8'),
        ) as AlertConfig[];
        if (
          Array.isArray(parsed) &&
          parsed.length > 0 &&
          parsed.every(
            (item) =>
              typeof item?.id === 'string' &&
              typeof item?.sourceModule === 'string',
          )
        ) {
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
        const parsed = JSON.parse(
          readFileSync(this.emailSettingsPath, 'utf-8'),
        ) as AlertEmailSettings;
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

  private persistEmailSettings(
    settings: AlertEmailSettings = this.emailSettings,
  ) {
    mkdirSync(dirname(this.emailSettingsPath), { recursive: true });
    writeFileSync(
      this.emailSettingsPath,
      JSON.stringify(settings, null, 2),
      'utf-8',
    );
  }

  private createDefaultEmailSettings(): AlertEmailSettings {
    const now = new Date().toISOString();
    return {
      subject: 'SILOC | {{modulo}} | {{tipo_alerta}} | Riesgo {{nivel_riesgo}}',
      body: 'SILOC ha generado la alerta {{codigo_alerta}} para revision. Modulo: {{modulo}}. Cliente: {{cliente}}. Pedido: {{pedido}}. Riesgo: {{nivel_riesgo}}. Probabilidad: {{probabilidad}}%. Modelo: {{modelo}}. Factor principal: {{factor_principal}}. Estado de envio: {{estado_envio}}. Estado operativo: {{estado_operacion}}. Accion sugerida: {{recomendacion}}.',
      variables: [...EMAIL_TEMPLATE_VARIABLES],
      updatedAt: now,
    };
  }

  private seedConfigs(): AlertConfig[] {
    return [
      this.createConfig(
        'M2-001',
        'lateDelivery',
        'Pedido con riesgo alto de entrega tardia',
        'Activa una alerta operativa cuando un pedido presenta riesgo alto de incumplimiento.',
        'high',
      ),
      this.createConfig(
        'M2-002',
        'lateDelivery',
        'Pedido con riesgo critico de entrega tardia',
        'Prioriza pedidos con riesgo muy alto y desfase operativo relevante.',
        'critical',
      ),
      this.createConfig(
        'M2-003',
        'lateDelivery',
        'Acumulacion de retrasos por pedido o zona',
        'Escala pedidos con retrasos acumulados o diferencia alta frente a lo programado.',
        'high',
      ),
      this.createConfig(
        'M3-001',
        'financialImpact',
        'Pedido con alto impacto financiero',
        'Advierte sobre perdidas potenciales elevadas en pedidos con exposicion financiera alta.',
        'high',
      ),
      this.createConfig(
        'M3-002',
        'financialImpact',
        'Pedido critico por impacto financiero y riesgo operativo',
        'Combina impacto financiero alto con riesgo operativo para elevar la prioridad.',
        'critical',
      ),
      this.createConfig(
        'M3-003',
        'financialImpact',
        'Rentabilidad baja con perdida potencial relevante',
        'Identifica pedidos con margen reducido y perdida potencial significativa.',
        'medium',
      ),
      this.createConfig(
        'M4-001',
        'customerDeterioration',
        'Cliente en deterioro',
        'Detecta clientes en deterioro con alta probabilidad de afectacion comercial.',
        'critical',
      ),
      this.createConfig(
        'M4-002',
        'customerDeterioration',
        'Cliente con recurrencia de incidencias',
        'Escala clientes con retrasos acumulados o incidencias repetidas.',
        'high',
      ),
      this.createConfig(
        'M4-003',
        'customerDeterioration',
        'Cliente con caida de frecuencia y riesgo comercial',
        'Monitorea clientes con menor frecuencia de compra y senales tempranas de deterioro.',
        'medium',
      ),
    ];
  }

  private createConfig(
    id: string,
    sourceModule: AlertModule,
    alertType: string,
    description: string,
    riskThreshold: AlertConfig['riskThreshold'],
  ): AlertConfig {
    const now = new Date().toISOString();
    return {
      id,
      sourceModule,
      alertType,
      description,
      active: true,
      channel: 'both',
      riskThreshold,
      frequency: 'inmediata',
      template: {
        id: `template-${id}`,
        body: 'SILOC registro la alerta {{tipo_alerta}} para revision. Cliente: {{cliente}}. Pedido: {{pedido}}. Riesgo: {{nivel_riesgo}}. Probabilidad: {{probabilidad}}%. Factor principal: {{factor_principal}}. Accion sugerida: {{recomendacion}}.',
        variables: TEMPLATE_VARIABLES,
        updatedAt: now,
      },
      updatedAt: now,
    };
  }
}
