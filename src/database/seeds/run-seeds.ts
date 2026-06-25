import '../../config/load-env';
import 'reflect-metadata';
import { DataSource } from 'typeorm';

import { OrderEntity } from '../entities/order.entity';
import { UploadEntity } from '../entities/upload.entity';
import { runSeeds } from './seed-runner';

async function main() {
  const dataSource = new DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL ?? 'postgresql://siloc:siloc@localhost:5432/siloc',
    entities: [OrderEntity, UploadEntity],
    synchronize: false,
  });

  await dataSource.initialize();
  try {
    await runSeeds(dataSource);
  } finally {
    await dataSource.destroy();
  }
}

void main();
