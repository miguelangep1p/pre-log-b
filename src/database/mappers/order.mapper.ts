import { CanonicalOrderRecord } from '../../common/types/contracts';
import { OrderEntity } from '../entities/order.entity';

export function mapOrderEntityToRecord(entity: OrderEntity): CanonicalOrderRecord {
  return {
    orderId: entity.orderId,
    customerId: entity.customerId,
    customerName: entity.customerName,
    customerPhone: entity.customerPhone,
    orderDate: entity.orderDate,
    shippingDate: entity.shippingDate,
    daysShippingReal: entity.daysShippingReal,
    daysShipmentScheduled: entity.daysShipmentScheduled,
    shippingMode: entity.shippingMode,
    orderRegion: entity.orderRegion,
    market: entity.market,
    categoryName: entity.categoryName,
    sales: entity.sales,
    productPrice: entity.productPrice,
    orderItemDiscount: entity.orderItemDiscount,
    benefitPerOrder: entity.benefitPerOrder,
    orderProfitPerOrder: entity.orderProfitPerOrder,
    lateDeliveryRisk: entity.lateDeliveryRisk,
    customerSegment: entity.customerSegment,
    shipName: entity.shipName,
    shipLatitude: entity.shipLatitude,
    shipLongitude: entity.shipLongitude,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
    lastUploadId: entity.lastUploadId,
  };
}

export function mapRecordToOrderEntity(
  record: CanonicalOrderRecord,
  uploadId: string,
  now: string,
  existing?: OrderEntity | null,
): OrderEntity {
  const entity = new OrderEntity();
  entity.orderId = record.orderId;
  entity.customerId = record.customerId ?? existing?.customerId ?? null;
  entity.customerName = record.customerName ?? existing?.customerName ?? null;
  entity.customerPhone = record.customerPhone ?? existing?.customerPhone ?? null;
  entity.orderDate = record.orderDate ?? existing?.orderDate ?? null;
  entity.shippingDate = record.shippingDate ?? existing?.shippingDate ?? null;
  entity.daysShippingReal = record.daysShippingReal ?? existing?.daysShippingReal ?? null;
  entity.daysShipmentScheduled = record.daysShipmentScheduled ?? existing?.daysShipmentScheduled ?? null;
  entity.shippingMode = record.shippingMode ?? existing?.shippingMode ?? null;
  entity.orderRegion = record.orderRegion ?? existing?.orderRegion ?? null;
  entity.market = record.market ?? existing?.market ?? null;
  entity.categoryName = record.categoryName ?? existing?.categoryName ?? null;
  entity.sales = record.sales ?? existing?.sales ?? null;
  entity.productPrice = record.productPrice ?? existing?.productPrice ?? null;
  entity.orderItemDiscount = record.orderItemDiscount ?? existing?.orderItemDiscount ?? null;
  entity.benefitPerOrder = record.benefitPerOrder ?? existing?.benefitPerOrder ?? null;
  entity.orderProfitPerOrder = record.orderProfitPerOrder ?? existing?.orderProfitPerOrder ?? null;
  entity.lateDeliveryRisk = record.lateDeliveryRisk ?? existing?.lateDeliveryRisk ?? null;
  entity.customerSegment = record.customerSegment ?? existing?.customerSegment ?? null;
  entity.shipName = record.shipName ?? existing?.shipName ?? null;
  entity.shipLatitude = record.shipLatitude ?? existing?.shipLatitude ?? null;
  entity.shipLongitude = record.shipLongitude ?? existing?.shipLongitude ?? null;
  entity.createdAt = existing?.createdAt ?? now;
  entity.updatedAt = now;
  entity.lastUploadId = uploadId;
  return entity;
}
