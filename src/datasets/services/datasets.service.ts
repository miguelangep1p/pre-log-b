import { Injectable } from '@nestjs/common';

import { OrdersRepository } from '../../database/repositories/orders.repository';
import { UploadsRepository } from '../../database/repositories/uploads.repository';

@Injectable()
export class DatasetsService {
  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly uploadsRepository: UploadsRepository,
  ) {}

  async getCurrentDataset() {
    return {
      rowCount: await this.ordersRepository.count(),
      uploadCount: await this.uploadsRepository.count(),
      lastUpdatedAt: await this.ordersRepository.lastUpdatedAt(),
      coverage: await this.ordersRepository.getCoverage(),
    };
  }

  listUploads() {
    return this.uploadsRepository.list();
  }
}
