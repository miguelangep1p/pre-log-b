import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AppConfigModule } from '../config/app-config.module';
import { AppConfigService } from '../config/app-config.service';
import { DatabaseService } from './database.service';
import { OrderEntity } from './entities/order.entity';
import { UploadEntity } from './entities/upload.entity';
import { OrdersRepository } from './repositories/orders.repository';
import { UploadsRepository } from './repositories/uploads.repository';

@Module({
  imports: [
    AppConfigModule,
    TypeOrmModule.forRootAsync({
      imports: [AppConfigModule],
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        type: 'postgres',
        url: config.databaseUrl,
        entities: [OrderEntity, UploadEntity],
        synchronize: true,
      }),
    }),
    TypeOrmModule.forFeature([OrderEntity, UploadEntity]),
  ],
  providers: [DatabaseService, OrdersRepository, UploadsRepository],
  exports: [DatabaseService, OrdersRepository, UploadsRepository, TypeOrmModule],
})
export class DatabaseModule {}
