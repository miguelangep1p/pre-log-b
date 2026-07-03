import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

import { AppConfigService } from '../../config/app-config.service';

export interface ChannelDispatchResult {
  ok: boolean;
  error?: string;
  messageId?: string;
}

@Injectable()
export class ResendEmailService {
  constructor(private readonly appConfig: AppConfigService) {}

  async sendAlert(
    subject: string,
    body: string,
    html?: string,
  ): Promise<ChannelDispatchResult> {
    if (!this.appConfig.isEmailDispatchConfigured()) {
      return {
        ok: false,
        error:
          'Correo no configurado. Define MAIL_PASS, MAIL_FROM y ALERT_TEST_EMAIL.',
      };
    }

    const transporter = nodemailer.createTransport({
      host: this.appConfig.mailHost,
      port: this.appConfig.mailPort,
      secure: this.appConfig.mailPort === 465,
      auth: {
        user: this.appConfig.mailUser,
        pass: this.appConfig.mailPass!,
      },
    });

    try {
      const info = await transporter.sendMail({
        from: this.appConfig.mailFrom!,
        to: this.appConfig.alertTestEmail!,
        subject,
        text: body,
        html,
      });

      return { ok: true, messageId: info.messageId };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Error al enviar correo SMTP';
      return { ok: false, error: message };
    }
  }
}
