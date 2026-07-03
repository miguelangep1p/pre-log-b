import { Injectable, Logger } from '@nestjs/common';

import { AppConfigService } from '../../config/app-config.service';
import { ChannelDispatchResult } from './resend-email.service';

export interface WhatsAppTemplateDispatchResult extends ChannelDispatchResult {
  templateName?: string;
  templatePreview?: string;
}

interface WhatsAppTemplatePayload {
  name: string;
  language: { code: string };
  components?: Array<{
    type: 'body';
    parameters: Array<{ type: 'text'; text: string }>;
  }>;
}

const RECORDATORIO_BODY_PREVIEW =
  'Hola {{1}} 😊\nTe escribimos para confirmar tu cita, ¿Nos indicas si se mantiene el horario programado? 📝';

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(private readonly appConfig: AppConfigService) {}

  async sendTemplate(recipientName: string, destinationPhone?: string): Promise<WhatsAppTemplateDispatchResult> {
    const templateName = this.appConfig.whatsappTemplateName;
    const templateLanguage = this.appConfig.whatsappTemplateLanguage;
    const parameterValue = this.normalizeParameter(recipientName);
    const templatePreview = this.buildPreview(parameterValue);

    if (!this.appConfig.isWhatsAppDispatchConfigured()) {
      return {
        ok: false,
        error:
          'WhatsApp no configurado. Define WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, ALERT_TEST_PHONE y WHATSAPP_TEMPLATE_NAME.',
        templateName,
        templatePreview,
      };
    }

    const phone = this.normalizePhone(destinationPhone ?? this.appConfig.alertTestPhone!);
    this.logger.log(
      `Enviando plantilla WhatsApp "${templateName}" (${templateLanguage}) a ${phone} con parametro "${parameterValue}"`,
    );

    const response = await fetch(
      `https://graph.facebook.com/v21.0/${this.appConfig.whatsappPhoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.appConfig.whatsappAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone,
          type: 'template',
          template: this.buildTemplatePayload(
            templateName,
            templateLanguage,
            parameterValue,
          ),
        }),
      },
    );

    const payload = (await response.json()) as {
      messages?: Array<{ id: string }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      const error = payload.error?.message ?? `WhatsApp API error ${response.status}`;
      this.logger.warn(`Error plantilla WhatsApp "${templateName}": ${error}`);
      return { ok: false, error, templateName, templatePreview };
    }

    const messageId = payload.messages?.[0]?.id;
    this.logger.log(`Plantilla WhatsApp enviada (messageId=${messageId ?? 'n/a'})`);
    return { ok: true, messageId, templateName, templatePreview };
  }

  buildPreview(recipientName: string): string {
    return RECORDATORIO_BODY_PREVIEW.replace('{{1}}', this.normalizeParameter(recipientName));
  }

  private buildTemplatePayload(
    name: string,
    language: string,
    parameterValue: string,
  ): WhatsAppTemplatePayload {
    const template: WhatsAppTemplatePayload = {
      name,
      language: { code: language },
    };

    if (name === 'hello_world') {
      return template;
    }

    return {
      ...template,
      components: [
        {
          type: 'body',
          parameters: [{ type: 'text', text: parameterValue }],
        },
      ],
    };
  }

  private normalizeParameter(value: string): string {
    const trimmed = value.trim();
    return trimmed || 'Cliente';
  }

  private normalizePhone(value: string): string {
    return value.replace(/\D/g, '');
  }
}
