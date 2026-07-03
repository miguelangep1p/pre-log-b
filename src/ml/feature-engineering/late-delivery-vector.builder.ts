import { CanonicalOrderRecord } from '../../common/types/contracts';
import { FeatureVectorPayload } from '../types/feature-vector.type';
import {
  normalizeLateDeliveryMarket,
  normalizeLateDeliveryOrderRegion,
  normalizeLateDeliveryShippingMode,
} from './late-delivery-feature-normalizer';

export function buildLateDeliveryVector(
  order: CanonicalOrderRecord,
): FeatureVectorPayload {
  return {
    entityType: 'order',
    entityId: order.orderId,
    features: {
      'Days for shipment (scheduled)': order.daysShipmentScheduled!,
      'Order Region': normalizeLateDeliveryOrderRegion(
        order.orderRegion!,
        order.market,
      ),
      Market: normalizeLateDeliveryMarket(order.market!),
      'Shipping Mode': normalizeLateDeliveryShippingMode(order.shippingMode!),
    },
  };
}
