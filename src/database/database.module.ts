import { Module } from '@nestjs/common';

import { AppConfigModule } from '../config/app-config.module';
import { DatabaseService } from './database.service';
import { OrdersRepository } from './orders.repository';
import { UploadsRepository } from './uploads.repository';

@Module({
  imports: [AppConfigModule],
  providers: [DatabaseService, OrdersRepository, UploadsRepository],
  exports: [DatabaseService, OrdersRepository, UploadsRepository],
})
export class DatabaseModule {}
