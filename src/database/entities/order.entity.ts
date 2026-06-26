import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ name: 'orders' })
export class OrderEntity {
  @PrimaryColumn({ name: 'order_id', type: 'text' })
  orderId!: string;

  @Index('idx_orders_customer_id')
  @Column({ name: 'customer_id', type: 'text', nullable: true })
  customerId!: string | null;

  @Column({ name: 'customer_name', type: 'text', nullable: true })
  customerName!: string | null;

  @Column({ name: 'customer_phone', type: 'text', nullable: true })
  customerPhone!: string | null;

  @Column({ name: 'order_date', type: 'text', nullable: true })
  orderDate!: string | null;

  @Column({ name: 'shipping_date', type: 'text', nullable: true })
  shippingDate!: string | null;

  @Column({ name: 'days_shipping_real', type: 'integer', nullable: true })
  daysShippingReal!: number | null;

  @Column({ name: 'days_shipment_scheduled', type: 'integer', nullable: true })
  daysShipmentScheduled!: number | null;

  @Index('idx_orders_shipping_mode')
  @Column({ name: 'shipping_mode', type: 'text', nullable: true })
  shippingMode!: string | null;

  @Index('idx_orders_order_region')
  @Column({ name: 'order_region', type: 'text', nullable: true })
  orderRegion!: string | null;

  @Index('idx_orders_market')
  @Column({ name: 'market', type: 'text', nullable: true })
  market!: string | null;

  @Column({ name: 'category_name', type: 'text', nullable: true })
  categoryName!: string | null;

  @Column({ name: 'sales', type: 'double precision', nullable: true })
  sales!: number | null;

  @Column({ name: 'product_price', type: 'double precision', nullable: true })
  productPrice!: number | null;

  @Column({ name: 'order_item_discount', type: 'double precision', nullable: true })
  orderItemDiscount!: number | null;

  @Column({ name: 'benefit_per_order', type: 'double precision', nullable: true })
  benefitPerOrder!: number | null;

  @Column({ name: 'order_profit_per_order', type: 'double precision', nullable: true })
  orderProfitPerOrder!: number | null;

  @Column({ name: 'late_delivery_risk', type: 'integer', nullable: true })
  lateDeliveryRisk!: number | null;

  @Column({ name: 'customer_segment', type: 'text', nullable: true })
  customerSegment!: string | null;

  @Column({ name: 'ship_name', type: 'text', nullable: true })
  shipName!: string | null;

  @Column({ name: 'ship_latitude', type: 'double precision', nullable: true })
  shipLatitude!: number | null;

  @Column({ name: 'ship_longitude', type: 'double precision', nullable: true })
  shipLongitude!: number | null;

  @Column({ name: 'created_at', type: 'text' })
  createdAt!: string;

  @Index('idx_orders_updated_at')
  @Column({ name: 'updated_at', type: 'text' })
  updatedAt!: string;

  @Column({ name: 'last_upload_id', type: 'text' })
  lastUploadId!: string;
}
