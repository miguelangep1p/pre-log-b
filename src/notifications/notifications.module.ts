import { Module } from '@nestjs/common';

import { AppConfigModule } from '../config/app-config.module';
import { AlertDispatchService } from './services/alert-dispatch.service';
import { ResendEmailService } from './services/resend-email.service';
import { TemplateRendererService } from './services/template-renderer.service';
import { WhatsAppService } from './services/whatsapp.service';

@Module({
  imports: [AppConfigModule],
  providers: [
    TemplateRendererService,
    ResendEmailService,
    WhatsAppService,
    AlertDispatchService,
  ],
  exports: [
    TemplateRendererService,
    ResendEmailService,
    WhatsAppService,
    AlertDispatchService,
  ],
})
export class NotificationsModule {}
