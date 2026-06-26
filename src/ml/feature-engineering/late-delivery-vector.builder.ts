import { CanonicalOrderRecord } from '../../common/types/contracts';
import { FeatureVectorPayload } from '../types/feature-vector.type';

export function buildLateDeliveryVector(order: CanonicalOrderRecord): FeatureVectorPayload {
  return {
    entityType: 'order',
    entityId: order.orderId,
    features: {
      'Days for shipment (scheduled)': order.daysShipmentScheduled!,
      'Order Region': order.orderRegion!,
      Market: order.market!,
      'Shipping Mode': order.shippingMode!,
    },
  };
}
