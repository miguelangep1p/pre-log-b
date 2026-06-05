import { Injectable } from '@nestjs/common';

import { OrdersRepository } from '../database/orders.repository';
import { UploadsRepository } from '../database/uploads.repository';

@Injectable()
export class DatasetsService {
  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly uploadsRepository: UploadsRepository,
  ) {}

  getCurrentDataset() {
    return {
      rowCount: this.ordersRepository.count(),
      uploadCount: this.uploadsRepository.count(),
      lastUpdatedAt: this.ordersRepository.lastUpdatedAt(),
      coverage: this.ordersRepository.getCoverage(),
    };
  }

  listUploads() {
    return this.uploadsRepository.list();
  }
}
