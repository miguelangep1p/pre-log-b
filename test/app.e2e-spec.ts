import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';

describe('SILOC API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgresql://siloc:siloc@localhost:5432/siloc_test';
    process.env.AUTH_TEST_MODE = 'true';
    process.env.AUTH_DISABLED = 'false';
    await ensureTestDatabase();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    await app.get(DatabaseService).query('TRUNCATE TABLE uploads, orders');
  });

  afterAll(async () => {
    await app.get(DatabaseService).query('TRUNCATE TABLE uploads, orders');
    await app.close();
  });

  it('exposes a public health endpoint', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
  });

  it('rejects viewer uploads and allows analytics reads', async () => {
    const viewerHeader = JSON.stringify({
      sub: 'viewer-1',
      roles: ['viewer'],
    });

    await request(app.getHttpServer())
      .get('/datasets/current')
      .set('x-test-user', viewerHeader)
      .expect(200);

    await request(app.getHttpServer())
      .post('/datasets/uploads')
      .set('x-test-user', viewerHeader)
      .attach('file', Buffer.from('Order Id\nORD-1\n'), 'orders_2025.csv')
      .expect(403);
  });

  it('uploads csv files, merges by order id, and exposes current dataset metadata', async () => {
    const analystHeader = JSON.stringify({
      sub: 'analyst-1',
      roles: ['analyst'],
    });

    const csvOne = [
      'Order Id,Customer Id,Order Date,Shipping Date,Days for shipping (real),Days for shipment (scheduled),Shipping Mode,Order Region,Market,Category Name,Sales,Product Price,Order Item Discount,Benefit per order,Order Profit Per Order,Late_delivery_risk,Customer Segment',
      'ORD-1,CUST-1,2025-01-01,2025-01-05,5,2,Standard Class,LATAM,LATAM,Technology,100,50,5,20,10,1,Consumer',
      'ORD-2,CUST-2,2025-01-02,2025-01-04,2,2,Same Day,Europe,Europe,Furniture,200,80,10,30,15,0,Corporate',
    ].join('\n');

    const firstUpload = await request(app.getHttpServer())
      .post('/datasets/uploads')
      .set('x-test-user', analystHeader)
      .attach('file', Buffer.from(csvOne), 'orders_2025.csv')
      .expect(201);

    expect(firstUpload.body.acceptedRows).toBe(2);
    expect(firstUpload.body.insertedRows).toBe(2);

    const csvTwo = [
      'Order Id,Customer Id,Order Date,Shipping Date,Days for shipping (real),Days for shipment (scheduled),Shipping Mode,Order Region,Market,Category Name,Sales,Product Price,Order Item Discount,Benefit per order,Order Profit Per Order,Late_delivery_risk,Customer Segment',
      'ORD-1,CUST-1,2025-01-01,2025-01-07,6,2,Standard Class,LATAM,LATAM,Technology,150,50,5,,25,1,Consumer',
    ].join('\n');

    const secondUpload = await request(app.getHttpServer())
      .post('/datasets/uploads')
      .set('x-test-user', analystHeader)
      .attach('file', Buffer.from(csvTwo), 'orders_2025-02.csv')
      .expect(201);

    expect(secondUpload.body.updatedRows).toBe(1);
    expect(secondUpload.body.duplicateRows).toBe(1);

    const metadata = await request(app.getHttpServer())
      .get('/datasets/current')
      .set('x-test-user', analystHeader)
      .expect(200);

    expect(metadata.body.rowCount).toBe(2);

    const financial = await request(app.getHttpServer())
      .get('/analytics/financial-impact')
      .set('x-test-user', analystHeader)
      .expect(200);

    const updatedOrder = financial.body.rows.find((row: { orderId: string }) => row.orderId === 'ORD-1');
    expect(updatedOrder.sales).toBe(150);
    expect(updatedOrder.benefit).toBe(20);
  });
});

async function ensureTestDatabase() {
  const databaseUrl = new URL(process.env.DATABASE_URL ?? 'postgresql://siloc:siloc@localhost:5432/siloc_test');
  const databaseName = databaseUrl.pathname.replace(/^\//, '');
  databaseUrl.pathname = '/postgres';

  const client = new Client({ connectionString: databaseUrl.toString() });
  await client.connect();
  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [databaseName]);
    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE ${databaseName}`);
    }
  } finally {
    await client.end();
  }
}
