import { Module } from '@nestjs/common';

import { AppConfigModule } from '../config/app-config.module';
import { R2StorageAdapter } from './r2-storage.adapter';
import { STORAGE_PORT } from './storage.port';

@Module({
  imports: [AppConfigModule],
  providers: [
    R2StorageAdapter,
    {
      provide: STORAGE_PORT,
      useExisting: R2StorageAdapter,
    },
  ],
  exports: [STORAGE_PORT, R2StorageAdapter],
})
export class StorageModule {}
