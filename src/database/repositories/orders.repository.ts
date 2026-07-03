import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';

import {
  CanonicalOrderRecord,
  DatasetCoverage,
} from '../../common/types/contracts';
import { buildDatasetCoverageFromCounts } from '../../common/utils/coverage';
import { OrderEntity } from '../entities/order.entity';
import {
  mapOrderEntityToRecord,
  mapRecordToOrderEntity,
} from '../mappers/order.mapper';

interface UpsertSummary {
  insertedRows: number;
  updatedRows: number;
  duplicateRows: number;
}

@Injectable()
export class OrdersRepository {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orders: Repository<OrderEntity>,
  ) {}

  async findAll(): Promise<CanonicalOrderRecord[]> {
    const entities = await this.orders.find();
    return entities.map((entity) => mapOrderEntityToRecord(entity));
  }

  async findByCustomerId(customerId: string): Promise<CanonicalOrderRecord[]> {
    const entities = await this.orders.find({ where: { customerId } });
    return entities.map((entity) => mapOrderEntityToRecord(entity));
  }

  count(): Promise<number> {
    return this.orders.count();
  }

  async lastUpdatedAt(): Promise<string | null> {
    const result = await this.orders
      .createQueryBuilder('orders')
      .select('MAX(orders.updatedAt)', 'lastUpdatedAt')
      .getRawOne<{ lastUpdatedAt: string | null }>();

    return result?.lastUpdatedAt ?? null;
  }

  async getCoverage(): Promise<DatasetCoverage> {
    const total = await this.orders.count();
    const [
      lateDeliveryEligible,
      financialImpactEligible,
      customerDeteriorationEligible,
    ] = await Promise.all([
      this.orders.count({
        where: {
          orderId: Not(IsNull()),
          daysShippingReal: Not(IsNull()),
          daysShipmentScheduled: Not(IsNull()),
          shippingMode: Not(IsNull()),
          orderRegion: Not(IsNull()),
          lateDeliveryRisk: Not(IsNull()),
        },
      }),
      this.orders.count({
        where: {
          orderId: Not(IsNull()),
          sales: Not(IsNull()),
          productPrice: Not(IsNull()),
          orderItemDiscount: Not(IsNull()),
          benefitPerOrder: Not(IsNull()),
          orderProfitPerOrder: Not(IsNull()),
          daysShipmentScheduled: Not(IsNull()),
          shippingMode: Not(IsNull()),
          orderRegion: Not(IsNull()),
          market: Not(IsNull()),
        },
      }),
      this.orders.count({
        where: {
          orderId: Not(IsNull()),
          customerId: Not(IsNull()),
          orderDate: Not(IsNull()),
          customerSegment: Not(IsNull()),
          lateDeliveryRisk: Not(IsNull()),
        },
      }),
    ]);

    return buildDatasetCoverageFromCounts({
      total,
      lateDeliveryEligible,
      financialImpactEligible,
      customerDeteriorationEligible,
    });
  }

  async upsertMany(
    records: CanonicalOrderRecord[],
    uploadId: string,
  ): Promise<UpsertSummary> {
    const summary: UpsertSummary = {
      insertedRows: 0,
      updatedRows: 0,
      duplicateRows: 0,
    };

    await this.orders.manager.transaction(async (manager) => {
      const repository = manager.getRepository(OrderEntity);
      const now = new Date().toISOString();

      for (const record of records) {
        const existing = await repository.findOne({
          where: { orderId: record.orderId },
        });
        const entity = mapRecordToOrderEntity(record, uploadId, now, existing);
        await repository.save(entity);

        if (existing) {
          summary.updatedRows += 1;
          summary.duplicateRows += 1;
        } else {
          summary.insertedRows += 1;
        }
      }
    });

    return summary;
  }
}
