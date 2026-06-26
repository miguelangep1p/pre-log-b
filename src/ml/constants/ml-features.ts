export const ML_MODEL_NAMES = {
  lateDelivery: 'late-delivery-rf',
  benefitImpact: 'benefit-impact-rf',
  customerDeterioration: 'customer-deterioration-rf',
} as const;

export const LATE_DELIVERY_FEATURES = [
  'Days for shipment (scheduled)',
  'Order Region',
  'Market',
  'Shipping Mode',
] as const;

export const BENEFIT_IMPACT_FEATURES = ['Sales', 'Product Price', 'Order Item Discount'] as const;

export const CUSTOMER_DETERIORATION_FEATURES = [
  'retrasos_acumulados_cliente',
  'dias_entre_compras',
  'frecuencia_compra',
  'Customer Segment',
] as const;
