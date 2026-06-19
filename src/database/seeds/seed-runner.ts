import { DataSource } from 'typeorm';

import { seedAlertDefaults } from './seed-alert-defaults';

export async function runSeeds(dataSource: DataSource) {
  await seedAlertDefaults({ dataSource });
}
