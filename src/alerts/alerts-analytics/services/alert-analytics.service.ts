import { Injectable } from '@nestjs/common';

import { AlertAnalyticsSummary, AlertDetail, RiskLevel } from '../../../common/types/contracts';
import { AlertLogService } from '../../alerts-log/services/alert-log.service';

@Injectable()
export class AlertAnalyticsService {
  constructor(private readonly alertLogService: AlertLogService) {}

  async getAnalytics(): Promise<AlertAnalyticsSummary> {
    const logs = await this.alertLogService.getAllDetails();
    const today = new Date().toISOString().slice(0, 10);

    return {
      sentToday: logs.filter((log) => log.dispatchStatus === 'enviado' && log.notifiedAt?.startsWith(today)).length,
      failed: logs.filter((log) => log.dispatchStatus === 'fallido').length,
      read: logs.filter((log) => log.dispatchStatus === 'leido').length,
      criticalClients: new Set(logs.filter((log) => log.riskLevel === 'critical').map((log) => log.clientName)).size,
      alertsByModule: this.countBy(logs, (log) => log.sourceModule),
      alertsByType: this.countBy(logs, (log) => log.alertType),
      alertsByDispatchStatus: this.countBy(logs, (log) => log.dispatchStatus),
      alertsByOperationalStatus: this.countBy(logs, (log) => log.operationalStatus),
      alertsLast7Days: this.last7Days(logs),
      topClients: this.topClients(logs),
    };
  }

  private countBy(logs: AlertDetail[], readKey: (log: AlertDetail) => string) {
    const counts = new Map<string, number>();
    logs.forEach((log) => counts.set(readKey(log), (counts.get(readKey(log)) ?? 0) + 1));
    return [...counts.entries()].map(([label, value]) => ({ label, value }));
  }

  private last7Days(logs: AlertDetail[]) {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - index));
      const label = date.toISOString().slice(0, 10);
      return {
        label,
        value: logs.filter((log) => log.createdAt.startsWith(label)).length,
      };
    });
  }

  private topClients(logs: AlertDetail[]) {
    const grouped = new Map<
      string,
      { alertCount: number; lastAlertAt: string; currentRisk: RiskLevel; recommendedAction: string }
    >();

    logs.forEach((log) => {
      const current = grouped.get(log.clientName);
      if (!current) {
        grouped.set(log.clientName, {
          alertCount: 1,
          lastAlertAt: log.updatedAt,
          currentRisk: log.riskLevel,
          recommendedAction: log.recommendation,
        });
        return;
      }

      current.alertCount += 1;
      if (Date.parse(log.updatedAt) > Date.parse(current.lastAlertAt)) {
        current.lastAlertAt = log.updatedAt;
        current.currentRisk = log.riskLevel;
        current.recommendedAction = log.recommendation;
      }
    });

    return [...grouped.entries()]
      .map(([clientName, value]) => ({ clientName, ...value }))
      .sort((a, b) => b.alertCount - a.alertCount)
      .slice(0, 8);
  }
}
