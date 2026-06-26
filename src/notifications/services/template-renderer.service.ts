import { Injectable } from '@nestjs/common';

import { AlertConfig, AlertEmailRenderContext, PredictionResult } from '../../common/types/contracts';

@Injectable()
export class TemplateRendererService {
  render(config: AlertConfig, prediction: PredictionResult): string {
    return this.renderTemplate(config.template.body, {
      ...this.fromPrediction(prediction),
      alertType: config.alertType,
    });
  }

  renderEmail(subjectTemplate: string, bodyTemplate: string, context: AlertEmailRenderContext) {
    return {
      subject: this.renderTemplate(subjectTemplate, context),
      body: this.renderTemplate(bodyTemplate, context),
    };
  }

  private fromPrediction(prediction: PredictionResult): Omit<AlertEmailRenderContext, 'alertType'> {
    return {
      clientName: prediction.clientName,
      orderId: prediction.orderId ?? prediction.targetId,
      riskLevel: prediction.riskLevel,
      probability: prediction.probability,
      mainFactor: prediction.mainFactor,
      recommendation: prediction.recommendation,
    };
  }

  private renderTemplate(template: string, context: AlertEmailRenderContext): string {
    return template
      .replaceAll('{{tipo_alerta}}', context.alertType)
      .replaceAll('{{cliente}}', context.clientName)
      .replaceAll('{{pedido}}', context.orderId ?? '-')
      .replaceAll('{{nivel_riesgo}}', context.riskLevel)
      .replaceAll('{{probabilidad}}', String(Math.round(context.probability * 100)))
      .replaceAll('{{fecha_estimada}}', new Date().toISOString().slice(0, 10))
      .replaceAll('{{dias_retraso}}', context.riskLevel === 'critical' ? '5' : '2')
      .replaceAll('{{factor_principal}}', context.mainFactor)
      .replaceAll('{{recomendacion}}', context.recommendation);
  }
}
