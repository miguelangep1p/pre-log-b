import { Injectable } from '@nestjs/common';

import {
  AlertDispatchChannelResults,
  AlertEventTimeline,
  AlertStatus,
} from '../../../common/types/contracts';

export interface StoredAlertDispatch {
  status: AlertStatus;
  timeline: AlertEventTimeline[];
  dispatchedAt: string;
  dispatchResults: AlertDispatchChannelResults;
  testDestinationEmail?: string | null;
  testDestinationPhone?: string | null;
  whatsappTemplateName?: string;
  whatsappTemplatePreview?: string;
}

@Injectable()
export class AlertDispatchStoreService {
  private readonly entries = new Map<string, StoredAlertDispatch>();

  get(alertId: string): StoredAlertDispatch | undefined {
    return this.entries.get(alertId);
  }

  set(alertId: string, entry: StoredAlertDispatch): void {
    this.entries.set(alertId, entry);
  }
}
