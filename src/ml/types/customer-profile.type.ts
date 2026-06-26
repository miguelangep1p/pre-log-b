export interface CustomerProfile {
  customerId: string;
  segment: string;
  totalOrders: number;
  accumulatedDelays: number;
  daysBetweenOrders: number;
  purchaseFrequency: number;
}
