import { Injectable } from '@nestjs/common';

import { CanonicalOrderRecord } from '../../common/types/contracts';
import { getOrderAvailability } from '../../common/utils/coverage';
import { buildBenefitImpactVector } from '../feature-engineering/benefit-impact-vector.builder';
import { buildCustomerProfiles } from '../feature-engineering/customer-profile.builder';
import { buildCustomerDeteriorationVector } from '../feature-engineering/customer-deterioration-vector.builder';
import { buildLateDeliveryVector } from '../feature-engineering/late-delivery-vector.builder';
import { CustomerProfile } from '../types/customer-profile.type';
import { FeatureVectorPayload } from '../types/feature-vector.type';

export interface OrderFeatureVector {
  order: CanonicalOrderRecord;
  vector: FeatureVectorPayload;
}

export interface CustomerFeatureVector {
  profile: CustomerProfile;
  vector: FeatureVectorPayload;
}

@Injectable()
export class FeatureEngineeringService {
  buildCustomerProfiles(orders: CanonicalOrderRecord[]): CustomerProfile[] {
    return buildCustomerProfiles(orders);
  }

  buildLateDeliveryVectors(orders: CanonicalOrderRecord[]): OrderFeatureVector[] {
    return orders
      .filter((order) => getOrderAvailability(order).lateDelivery)
      .map((order) => ({
        order,
        vector: buildLateDeliveryVector(order),
      }));
  }

  buildBenefitImpactVectors(orders: CanonicalOrderRecord[]): OrderFeatureVector[] {
    return orders
      .filter((order) => getOrderAvailability(order).financialImpact)
      .map((order) => ({
        order,
        vector: buildBenefitImpactVector(order),
      }));
  }

  buildCustomerDeteriorationVectors(orders: CanonicalOrderRecord[]): CustomerFeatureVector[] {
    return this.buildCustomerProfiles(orders).map((profile) => ({
      profile,
      vector: buildCustomerDeteriorationVector(profile),
    }));
  }
}
