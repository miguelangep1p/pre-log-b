import { Module } from '@nestjs/common';

import { DatabaseModule } from '../database/database.module';
import { AutomationController } from './controllers/automation.controller';
import { AutomationService } from './services/automation.service';

@Module({
  imports: [DatabaseModule],
  controllers: [AutomationController],
  providers: [AutomationService],
})
export class AutomationModule {}
