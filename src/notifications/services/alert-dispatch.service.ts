import { Injectable } from '@nestjs/common';

import { AlertChannel, AlertConfig } from '../../common/types/contracts';
import { AppConfigService } from '../../config/app-config.service';
import {
  ChannelDispatchResult,
  ResendEmailService,
} from './resend-email.service';
import { WhatsAppService } from './whatsapp.service';

export interface AlertDispatchChannelResults {
  email?: ChannelDispatchResult;
  whatsapp?: ChannelDispatchResult;
}

export interface AlertDispatchContext {
  alertType: string;
  clientName: string;
  emailSubject: string;
  emailBody: string;
  emailHtml?: string;
}

export interface AlertDispatchOutcome {
  results: AlertDispatchChannelResults;
  whatsappTemplateName?: string;
  whatsappTemplatePreview?: string;
}

@Injectable()
export class AlertDispatchService {
  constructor(
    private readonly appConfig: AppConfigService,
    private readonly resendEmailService: ResendEmailService,
    private readonly whatsAppService: WhatsAppService,
  ) {}

  async dispatchChannel(
    context: AlertDispatchContext,
    channel: 'email' | 'whatsapp',
    whatsappPhone?: string,
  ): Promise<AlertDispatchOutcome> {
    const results: AlertDispatchChannelResults = {};

    if (channel === 'email') {
      results.email = await this.resendEmailService.sendAlert(
        context.emailSubject,
        context.emailBody,
        context.emailHtml,
      );
      return { results };
    }

    const whatsappResult = await this.whatsAppService.sendTemplate(
      context.clientName,
      whatsappPhone,
    );
    results.whatsapp = whatsappResult;
    return {
      results,
      whatsappTemplateName: whatsappResult.templateName,
      whatsappTemplatePreview: whatsappResult.templatePreview,
    };
  }

  getTestDestinations() {
    return {
      testDestinationEmail: this.appConfig.alertTestEmail,
      testDestinationPhone: this.appConfig.alertTestPhone,
    };
  }

  isChannelConfigured(channel: AlertChannel): boolean {
    if (channel === 'email') {
      return this.appConfig.isEmailDispatchConfigured();
    }
    if (channel === 'whatsapp') {
      return this.appConfig.isWhatsAppDispatchConfigured();
    }
    return (
      this.appConfig.isEmailDispatchConfigured() ||
      this.appConfig.isWhatsAppDispatchConfigured()
    );
  }
}
