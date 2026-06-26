import { CanonicalOrderRecord } from '../../common/types/contracts';
import { FeatureVectorPayload } from '../types/feature-vector.type';

export function buildBenefitImpactVector(order: CanonicalOrderRecord): FeatureVectorPayload {
  return {
    entityType: 'order',
    entityId: order.orderId,
    features: {
      Sales: order.sales!,
      'Product Price': order.productPrice!,
      'Order Item Discount': order.orderItemDiscount!,
    },
  };
}
