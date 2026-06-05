export const REQUIRED_COLUMNS = [
  'Order Id',
  'Customer Id',
  'Order Date',
  'Shipping Date',
  'Days for shipping (real)',
  'Days for shipment (scheduled)',
  'Shipping Mode',
  'Order Region',
  'Market',
  'Category Name',
  'Sales',
  'Benefit per order',
  'Order Profit Per Order',
  'Late_delivery_risk',
  'Customer Segment',
] as const;

export const MODULE_FIELDS = {
  lateDelivery: [
    'orderId',
    'daysShippingReal',
    'daysShipmentScheduled',
    'shippingMode',
    'orderRegion',
    'lateDeliveryRisk',
  ],
  financialImpact: [
    'orderId',
    'sales',
    'benefitPerOrder',
    'orderProfitPerOrder',
    'lateDeliveryRisk',
    'daysShippingReal',
    'daysShipmentScheduled',
    'shippingMode',
  ],
  customerDeterioration: ['orderId', 'customerId', 'customerSegment', 'lateDeliveryRisk'],
} as const;
