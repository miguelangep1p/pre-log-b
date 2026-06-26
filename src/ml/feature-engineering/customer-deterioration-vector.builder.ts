import { FeatureVectorPayload } from '../types/feature-vector.type';
import { CustomerProfile } from '../types/customer-profile.type';

export function buildCustomerDeteriorationVector(profile: CustomerProfile): FeatureVectorPayload {
  return {
    entityType: 'client',
    entityId: profile.customerId,
    features: {
      retrasos_acumulados_cliente: profile.accumulatedDelays,
      dias_entre_compras: profile.daysBetweenOrders,
      frecuencia_compra: profile.purchaseFrequency,
      'Customer Segment': profile.segment,
    },
  };
}
