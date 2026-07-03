import { Injectable } from '@nestjs/common';

import {
  AlertConfig,
  AlertEmailRenderContext,
  PredictionResult,
} from '../../common/types/contracts';

const MODULE_LABELS = {
  lateDelivery: 'Riesgo de entrega',
  financialImpact: 'Impacto financiero',
  customerDeterioration: 'Deterioro del cliente',
} as const;

@Injectable()
export class TemplateRendererService {
  render(config: AlertConfig, prediction: PredictionResult): string {
    return this.renderTemplate(config.template.body, {
      ...this.fromPrediction(prediction),
      alertCode: prediction.id,
      sourceModule: config.sourceModule,
      alertType: config.alertType,
      modelName: prediction.modelName,
      dispatchStatus: 'pendiente',
      operationalStatus: 'nueva',
      generatedAt: prediction.createdAt,
    });
  }

  renderEmail(
    subjectTemplate: string,
    bodyTemplate: string,
    context: AlertEmailRenderContext,
  ) {
    const subject = this.renderTemplate(subjectTemplate, context);
    const body = this.renderTemplate(bodyTemplate, context);
    return {
      subject,
      body,
      html: this.renderEmailHtml(subject, body, context),
    };
  }

  private fromPrediction(
    prediction: PredictionResult,
  ): Omit<AlertEmailRenderContext, 'alertType' | 'sourceModule'> {
    return {
      alertCode: prediction.id,
      clientName: prediction.clientName,
      orderId: prediction.orderId ?? prediction.targetId,
      riskLevel: prediction.riskLevel,
      probability: prediction.probability,
      modelName: prediction.modelName,
      dispatchStatus: 'pendiente',
      operationalStatus: 'nueva',
      mainFactor: prediction.mainFactor,
      recommendation: prediction.recommendation,
      generatedAt: prediction.createdAt,
    };
  }

  private renderTemplate(
    template: string,
    context: AlertEmailRenderContext,
  ): string {
    return template
      .replaceAll('{{codigo_alerta}}', context.alertCode)
      .replaceAll('{{tipo_alerta}}', context.alertType)
      .replaceAll('{{modulo}}', this.labelModule(context.sourceModule))
      .replaceAll('{{cliente}}', context.clientName)
      .replaceAll('{{pedido}}', context.orderId ?? '-')
      .replaceAll('{{nivel_riesgo}}', context.riskLevel)
      .replaceAll(
        '{{probabilidad}}',
        String(Math.round(context.probability * 100)),
      )
      .replaceAll('{{modelo}}', context.modelName)
      .replaceAll(
        '{{estado_envio}}',
        this.labelDispatchStatus(context.dispatchStatus),
      )
      .replaceAll(
        '{{estado_operacion}}',
        this.labelOperationalStatus(context.operationalStatus),
      )
      .replaceAll('{{fecha_estimada}}', new Date().toISOString().slice(0, 10))
      .replaceAll(
        '{{dias_retraso}}',
        context.riskLevel === 'critical' ? '5' : '2',
      )
      .replaceAll('{{factor_principal}}', context.mainFactor)
      .replaceAll('{{recomendacion}}', context.recommendation);
  }

  private renderEmailHtml(
    subject: string,
    body: string,
    context: AlertEmailRenderContext,
  ): string {
    const riskColor =
      context.riskLevel === 'critical'
        ? '#dc2626'
        : context.riskLevel === 'high'
          ? '#ea580c'
          : context.riskLevel === 'medium'
            ? '#d97706'
            : '#16a34a';

    const details = [
      ['Codigo', context.alertCode],
      ['Modulo', this.labelModule(context.sourceModule)],
      ['Tipo', context.alertType],
      ['Cliente', context.clientName],
      ['Pedido', context.orderId ?? '-'],
      ['Riesgo', this.labelRisk(context.riskLevel)],
      ['Probabilidad', `${Math.round(context.probability * 100)}%`],
      ['Modelo', context.modelName],
      ['Envio', this.labelDispatchStatus(context.dispatchStatus)],
      ['Operacion', this.labelOperationalStatus(context.operationalStatus)],
      ['Fecha', new Date(context.generatedAt).toLocaleString()],
      ['Factor principal', context.mainFactor],
    ]
      .map(
        ([label, value]) => `
          <div style="padding:14px 16px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;">
            <div style="font-size:12px;font-weight:700;color:#64748b;margin-bottom:6px;">${this.escapeHtml(label)}</div>
            <div style="font-size:15px;font-weight:700;color:#0f172a;line-height:1.4;">${this.escapeHtml(value)}</div>
          </div>`,
      )
      .join('');

    return `
      <html>
        <body style="margin:0;padding:24px;background:#eef2ff;font-family:Segoe UI,Arial,sans-serif;color:#0f172a;">
          <div style="max-width:860px;margin:0 auto;background:#ffffff;border-radius:28px;overflow:hidden;border:1px solid #dbeafe;">
            <div style="padding:28px 32px;background:linear-gradient(135deg,#0f172a 0%,#1d4ed8 55%,#38bdf8 100%);color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:0.8;">SILOC</div>
              <h1 style="margin:10px 0 8px;font-size:28px;line-height:1.15;">${this.escapeHtml(subject)}</h1>
              <div style="display:inline-block;padding:8px 14px;border-radius:999px;background:${riskColor};font-size:13px;font-weight:800;">
                Riesgo ${this.escapeHtml(this.labelRisk(context.riskLevel))}
              </div>
            </div>

            <div style="padding:28px 32px 8px;background:#ffffff;">
              <p style="margin:0 0 18px;font-size:15px;line-height:1.7;color:#334155;">
                ${this.escapeHtml(body)}
              </p>
              <div style="padding:18px 20px;border-radius:20px;background:#eff6ff;border:1px solid #bfdbfe;">
                <div style="font-size:13px;font-weight:800;color:#1d4ed8;margin-bottom:8px;">Accion sugerida</div>
                <div style="font-size:16px;line-height:1.6;color:#0f172a;font-weight:700;">${this.escapeHtml(
                  context.recommendation,
                )}</div>
              </div>
            </div>

            <div style="padding:24px 32px 8px;">
              <h2 style="margin:0 0 14px;font-size:18px;color:#0f172a;">Detalle operativo</h2>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;">
                ${details}
              </div>
            </div>

            <div style="padding:24px 32px 32px;">
              <div style="padding:18px 20px;border-radius:20px;background:#f8fafc;border:1px solid #e2e8f0;">
                <div style="font-size:13px;font-weight:800;color:#475569;margin-bottom:8px;">Recomendacion</div>
                <div style="font-size:15px;line-height:1.7;color:#0f172a;">${this.escapeHtml(
                  context.recommendation,
                )}</div>
              </div>
            </div>
          </div>
        </body>
      </html>`;
  }

  private labelModule(value: AlertEmailRenderContext['sourceModule']): string {
    return MODULE_LABELS[value] ?? value;
  }

  private labelRisk(value: AlertEmailRenderContext['riskLevel']): string {
    return {
      critical: 'Critico',
      high: 'Alto',
      medium: 'Medio',
      low: 'Bajo',
    }[value];
  }

  private labelDispatchStatus(
    value: AlertEmailRenderContext['dispatchStatus'],
  ): string {
    return {
      pendiente: 'Pendiente',
      enviado: 'Enviado',
      fallido: 'Fallido',
      leido: 'Leido',
    }[value];
  }

  private labelOperationalStatus(
    value: AlertEmailRenderContext['operationalStatus'],
  ): string {
    return {
      nueva: 'Nueva',
      en_revision: 'En revision',
      resuelta: 'Resuelta',
      cerrada: 'Cerrada',
      descartada: 'Descartada',
    }[value];
  }

  private escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }
}
