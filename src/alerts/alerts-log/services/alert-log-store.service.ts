import { Injectable, OnModuleInit } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';

import { AlertDetail } from '../../../common/types/contracts';

export interface StoredAlertLogEntry extends AlertDetail {
  sourceActive: boolean;
}

@Injectable()
export class AlertLogStoreService implements OnModuleInit {
  private readonly storagePath = join(process.cwd(), 'data', 'alert-log.json');
  private entries: StoredAlertLogEntry[] = [];

  onModuleInit() {
    this.entries = this.load();
  }

  getAll(): StoredAlertLogEntry[] {
    return this.entries.map((entry) => ({ ...entry, timeline: [...entry.timeline] }));
  }

  getById(id: string): StoredAlertLogEntry | undefined {
    const entry = this.entries.find((item) => item.id === id);
    return entry ? { ...entry, timeline: [...entry.timeline] } : undefined;
  }

  replaceAll(entries: StoredAlertLogEntry[]): void {
    this.entries = entries;
    this.persist();
  }

  save(entry: StoredAlertLogEntry): void {
    const index = this.entries.findIndex((item) => item.id === entry.id);
    if (index === -1) {
      this.entries.push(entry);
    } else {
      this.entries[index] = entry;
    }
    this.persist();
  }

  private load(): StoredAlertLogEntry[] {
    if (!existsSync(this.storagePath)) {
      return [];
    }

    try {
      const parsed = JSON.parse(readFileSync(this.storagePath, 'utf-8')) as StoredAlertLogEntry[];
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed.filter(
        (entry) =>
          typeof entry?.id === 'string' &&
          typeof entry?.alertCode === 'string' &&
          typeof entry?.sourceModule === 'string' &&
          Array.isArray(entry?.timeline),
      );
    } catch {
      return [];
    }
  }

  private persist(): void {
    mkdirSync(dirname(this.storagePath), { recursive: true });
    writeFileSync(this.storagePath, JSON.stringify(this.entries, null, 2), 'utf-8');
  }
}
