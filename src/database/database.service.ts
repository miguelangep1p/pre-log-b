import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Database from 'better-sqlite3';
import * as fs from 'node:fs';
import * as path from 'node:path';

import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly db: Database.Database;

  constructor(private readonly config: AppConfigService) {
    const databasePath = this.config.sqlitePath;
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });

    this.db = new Database(databasePath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.initializeSchema();
  }

  get connection(): Database.Database {
    return this.db;
  }

  runInTransaction<T>(work: (db: Database.Database) => T): T {
    const transaction = this.db.transaction(() => work(this.db));
    return transaction();
  }

  onModuleDestroy() {
    this.db.close();
  }

  private initializeSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS uploads (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        detected_period TEXT,
        uploaded_by TEXT NOT NULL,
        uploaded_at TEXT NOT NULL,
        total_rows INTEGER NOT NULL,
        accepted_rows INTEGER NOT NULL,
        rejected_rows INTEGER NOT NULL,
        inserted_rows INTEGER NOT NULL,
        updated_rows INTEGER NOT NULL,
        duplicate_rows INTEGER NOT NULL,
        warnings_json TEXT NOT NULL,
        errors_json TEXT NOT NULL,
        coverage_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS orders (
        order_id TEXT PRIMARY KEY,
        customer_id TEXT,
        order_date TEXT,
        shipping_date TEXT,
        days_shipping_real INTEGER,
        days_shipment_scheduled INTEGER,
        shipping_mode TEXT,
        order_region TEXT,
        market TEXT,
        category_name TEXT,
        sales REAL,
        benefit_per_order REAL,
        order_profit_per_order REAL,
        late_delivery_risk INTEGER,
        customer_segment TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_upload_id TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id);
      CREATE INDEX IF NOT EXISTS idx_orders_market ON orders(market);
      CREATE INDEX IF NOT EXISTS idx_orders_order_region ON orders(order_region);
      CREATE INDEX IF NOT EXISTS idx_orders_shipping_mode ON orders(shipping_mode);
      CREATE INDEX IF NOT EXISTS idx_orders_updated_at ON orders(updated_at);
    `);
  }
}
