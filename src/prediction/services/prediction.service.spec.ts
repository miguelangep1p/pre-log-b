import { NotFoundException } from '@nestjs/common';

import { CanonicalOrderRecord } from '../../common/types/contracts';
import { FeatureEngineeringService } from '../../ml/services/feature-engineering.service';
import { PredictionService } from './prediction.service';

const orders: CanonicalOrderRecord[] = [
  {
    orderId: 'ORD-100',
    customerId: 'C-100',
    customerName: 'Cliente Uno',
    orderDate: '2026-06-20',
    shippingDate: '2026-06-24',
    daysShippingReal: 5,
    daysShipmentScheduled: 2,
    shippingMode: 'Standard',
    orderRegion: 'LATAM',
    market: 'LATAM',
    categoryName: 'Technology',
    sales: 400,
    productPrice: 120,
    orderItemDiscount: 10,
    benefitPerOrder: 80,
    orderProfitPerOrder: 40,
    lateDeliveryRisk: 1,
    customerSegment: 'Consumer',
    updatedAt: '2026-06-24T10:00:00.000Z',
  },
  {
    orderId: 'ORD-101',
    customerId: 'C-100',
    customerName: 'Cliente Uno',
    orderDate: '2026-06-27',
    shippingDate: '2026-06-29',
    daysShippingReal: 4,
    daysShipmentScheduled: 2,
    shippingMode: 'Second Class',
    orderRegion: 'LATAM',
    market: 'LATAM',
    categoryName: 'Office Supplies',
    sales: 220,
    productPrice: 80,
    orderItemDiscount: 5,
    benefitPerOrder: 45,
    orderProfitPerOrder: 22,
    lateDeliveryRisk: 1,
    customerSegment: 'Consumer',
    updatedAt: '2026-06-29T10:00:00.000Z',
  },
];

describe('PredictionService', () => {
  const ordersRepository = {
    findAll: async () => orders,
    findByCustomerId: async (customerId: string) =>
      orders.filter((order) => order.customerId === customerId),
  };

  const mlService = {
    predictBatch: async () => [
      {
        probability: 0.84,
        riskLevel: 'high',
        mainFactor: 'retrasos_acumulados_cliente',
        recommendation: 'Revisar historial de incidencias del cliente.',
      },
    ],
  };

  const deepSeekClient = {
    generateCustomerRetentionRecommendation: async () => ({
      summary:
        'El cliente muestra señales de desgaste por incidencias repetidas.',
      recommendedActions: [
        'Contactar al cliente en menos de 24 horas.',
        'Revisar pedidos recientes con operaciones.',
        'Ofrecer seguimiento proactivo del siguiente pedido.',
      ],
      serviceFocus: ['cumplimiento logistico', 'seguimiento comercial'],
      retentionPriority: 'high' as const,
      rationale:
        'El riesgo aumenta por retrasos consecutivos y recurrencia reciente.',
    }),
  };

  const service = new PredictionService(
    ordersRepository as never,
    mlService as never,
    new FeatureEngineeringService(),
    deepSeekClient as never,
  );

  it('builds a customer recommendation from database and deepseek context', async () => {
    const result = await service.getCustomerRetentionRecommendation('C-100');

    expect(result.customerId).toBe('C-100');
    expect(result.clientName).toBe('Cliente Uno');
    expect(result.riskPrediction.riskLevel).toBe('high');
    expect(result.snapshot.totalOrders).toBe(2);
    expect(result.snapshot.delayedOrders).toBe(2);
    expect(result.recentOrders[0].orderId).toBe('ORD-101');
    expect(result.recommendedActions).toHaveLength(3);
  });

  it('fails when the customer does not exist', async () => {
    await expect(
      service.getCustomerRetentionRecommendation('missing'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
