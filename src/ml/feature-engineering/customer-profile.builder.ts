import { CanonicalOrderRecord } from '../../common/types/contracts';
import { CustomerProfile } from '../types/customer-profile.type';

export function buildCustomerProfiles(orders: CanonicalOrderRecord[]): CustomerProfile[] {
  const grouped = new Map<string, CanonicalOrderRecord[]>();

  for (const order of orders) {
    if (
      !order.customerId ||
      !order.customerSegment ||
      !order.orderDate ||
      order.lateDeliveryRisk === null
    ) {
      continue;
    }

    const current = grouped.get(order.customerId);
    if (current) {
      current.push(order);
    } else {
      grouped.set(order.customerId, [order]);
    }
  }

  return [...grouped.entries()]
    .map(([customerId, customerOrders]) => {
      const sortedOrders = [...customerOrders].sort((a, b) =>
        (a.orderDate ?? '').localeCompare(b.orderDate ?? ''),
      );
      const accumulatedDelays = sortedOrders.reduce(
        (sum, order) => sum + (order.lateDeliveryRisk ?? 0),
        0,
      );
      const segment = sortedOrders[sortedOrders.length - 1]?.customerSegment;

      if (!segment) {
        return null;
      }

      return {
        customerId,
        segment,
        totalOrders: sortedOrders.length,
        accumulatedDelays,
        daysBetweenOrders: calculateAverageDaysBetweenOrders(sortedOrders),
        purchaseFrequency: sortedOrders.length,
      };
    })
    .filter((profile): profile is CustomerProfile => profile !== null);
}

export function calculateAverageDaysBetweenOrders(orders: CanonicalOrderRecord[]): number {
  if (orders.length < 2) {
    return 0;
  }

  const gaps: number[] = [];
  for (let index = 1; index < orders.length; index += 1) {
    const previousDate = orders[index - 1].orderDate;
    const currentDate = orders[index].orderDate;
    if (!previousDate || !currentDate) {
      continue;
    }

    const previous = Date.parse(previousDate);
    const current = Date.parse(currentDate);
    if (Number.isNaN(previous) || Number.isNaN(current)) {
      continue;
    }

    gaps.push(Math.max((current - previous) / 86400000, 0));
  }

  if (gaps.length === 0) {
    return 0;
  }

  const average = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  return Number(average.toFixed(2));
}
