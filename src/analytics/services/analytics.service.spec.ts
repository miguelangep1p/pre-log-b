import { AnalyticsService } from './analytics.service';
import { CanonicalOrderRecord } from '../../common/types/contracts';
import { FeatureEngineeringService } from '../../ml/services/feature-engineering.service';

const orders: CanonicalOrderRecord[] = [
  {
    orderId: 'ORD-1',
    customerId: 'C-1',
    orderDate: '2025-01-01',
    shippingDate: '2025-01-04',
    daysShippingReal: 5,
    daysShipmentScheduled: 1,
    shippingMode: 'Standard',
    orderRegion: 'LATAM',
    market: 'LATAM',
    categoryName: 'Technology',
    sales: 500,
    productPrice: 120,
    orderItemDiscount: 10,
    benefitPerOrder: 150,
    orderProfitPerOrder: 110,
    lateDeliveryRisk: 1,
    customerSegment: 'Consumer',
  },
  {
    orderId: 'ORD-2',
    customerId: 'C-1',
    orderDate: '2025-01-02',
    shippingDate: '2025-01-05',
    daysShippingReal: 2,
    daysShipmentScheduled: 2,
    shippingMode: 'Same Day',
    orderRegion: 'Europe',
    market: 'Europe',
    categoryName: 'Furniture',
    sales: 400,
    productPrice: 90,
    orderItemDiscount: 8,
    benefitPerOrder: 40,
    orderProfitPerOrder: 20,
    lateDeliveryRisk: 0,
    customerSegment: 'Consumer',
  },
  {
    orderId: 'ORD-3',
    customerId: 'C-2',
    orderDate: '2025-01-03',
    shippingDate: '2025-01-06',
    daysShippingReal: 4,
    daysShipmentScheduled: 3,
    shippingMode: 'Standard',
    orderRegion: 'LATAM',
    market: 'LATAM',
    categoryName: 'Office Supplies',
    sales: 200,
    productPrice: 45,
    orderItemDiscount: 4,
    benefitPerOrder: 30,
    orderProfitPerOrder: 10,
    lateDeliveryRisk: 1,
    customerSegment: 'Corporate',
  },
  {
    orderId: 'ORD-4',
    customerId: 'C-3',
    orderDate: '2025-01-04',
    shippingDate: '2025-01-08',
    daysShippingReal: 3,
    daysShipmentScheduled: 3,
    shippingMode: 'Standard',
    orderRegion: 'USCA',
    market: 'USCA',
    categoryName: 'Furniture',
    sales: 150,
    productPrice: 40,
    orderItemDiscount: 3,
    benefitPerOrder: 15,
    orderProfitPerOrder: 5,
    lateDeliveryRisk: 0,
    customerSegment: 'Home Office',
  },
  {
    orderId: 'ORD-5',
    customerId: 'C-4',
    orderDate: '2025-01-05',
    shippingDate: '2025-01-09',
    daysShippingReal: 4,
    daysShipmentScheduled: 4,
    shippingMode: 'Second Class',
    orderRegion: 'Africa',
    market: 'Africa',
    categoryName: 'Office Supplies',
    sales: 180,
    productPrice: 35,
    orderItemDiscount: 2,
    benefitPerOrder: 18,
    orderProfitPerOrder: 8,
    lateDeliveryRisk: 0,
    customerSegment: 'Consumer',
  },
];

describe('AnalyticsService', () => {
  const ordersRepository = {
    findAll: async () => orders,
    lastUpdatedAt: async () => '2025-01-01T00:00:00.000Z',
    count: async () => orders.length,
  };

  const service = new AnalyticsService(
    ordersRepository as never,
    {
    predictBatch: async (_vectors: unknown[], modelName?: string) => {
      if (modelName === 'benefit-impact-rf') {
        return [
          { predictedValue: -220, modelName, target: 'benefitImpact', mainFactor: 'Sales', recommendation: '' },
          { predictedValue: -70, modelName, target: 'benefitImpact', mainFactor: 'Sales', recommendation: '' },
          { predictedValue: -110, modelName, target: 'benefitImpact', mainFactor: 'Sales', recommendation: '' },
          { predictedValue: -20, modelName, target: 'benefitImpact', mainFactor: 'Sales', recommendation: '' },
          { predictedValue: -15, modelName, target: 'benefitImpact', mainFactor: 'Sales', recommendation: '' },
        ];
      }

      if (modelName === 'customer-deterioration-rf') {
        return [
          { probability: 0.78, riskLevel: 'high', mainFactor: 'retrasos_acumulados_cliente', recommendation: '' },
          { probability: 0.56, riskLevel: 'medium', mainFactor: 'retrasos_acumulados_cliente', recommendation: '' },
          { probability: 0.12, riskLevel: 'low', mainFactor: 'frecuencia_compra', recommendation: '' },
          { probability: 0.83, riskLevel: 'critical', mainFactor: 'retrasos_acumulados_cliente', recommendation: '' },
        ];
      }

      return [
        { probability: 0.91, riskLevel: 'critical', mainFactor: 'Market', recommendation: '' },
        { probability: 0.44, riskLevel: 'medium', mainFactor: 'Market', recommendation: '' },
        { probability: 0.72, riskLevel: 'high', mainFactor: 'Market', recommendation: '' },
        { probability: 0.16, riskLevel: 'low', mainFactor: 'Market', recommendation: '' },
        { probability: 0.11, riskLevel: 'low', mainFactor: 'Market', recommendation: '' },
      ];
    },
  } as never,
    new FeatureEngineeringService(),
  );

  it('computes late delivery summary', async () => {
    const result = await service.getLateDelivery({});
    expect(result.summary.total).toBe(5);
    expect(result.summary.high).toBe(1);
    expect(result.summary.medium).toBe(1);
    expect(result.summary.low).toBe(3);
  });

  it('computes financial critical orders', async () => {
    const result = await service.getFinancialImpact({});
    expect(result.summary.critical).toBe(2);
    expect(result.rows[0].potentialLoss).toBeGreaterThanOrEqual(result.rows[1].potentialLoss);
  });

  it('computes customer deterioration buckets', async () => {
    const result = await service.getCustomerDeterioration({});
    expect(result.summary.total).toBe(4);
    expect(result.summary.enDeterioro).toBe(2);
    expect(result.summary.enRiesgo).toBe(1);
    expect(result.summary.estable).toBe(1);
  });
});
