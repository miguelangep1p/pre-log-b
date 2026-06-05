import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import request from 'supertest';

import { AppModule } from '../src/app.module';

describe('SILOC API (e2e)', () => {
  let app: INestApplication;
  let tempDir: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'siloc-e2e-'));
    process.env.SQLITE_PATH = path.join(tempDir, 'siloc.sqlite');
    process.env.AUTH_TEST_MODE = 'true';
    process.env.AUTH_DISABLED = 'false';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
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
      'Order Id,Customer Id,Order Date,Shipping Date,Days for shipping (real),Days for shipment (scheduled),Shipping Mode,Order Region,Market,Category Name,Sales,Benefit per order,Order Profit Per Order,Late_delivery_risk,Customer Segment',
      'ORD-1,CUST-1,2025-01-01,2025-01-05,5,2,Standard Class,LATAM,LATAM,Technology,100,20,10,1,Consumer',
      'ORD-2,CUST-2,2025-01-02,2025-01-04,2,2,Same Day,Europe,Europe,Furniture,200,30,15,0,Corporate',
    ].join('\n');

    const firstUpload = await request(app.getHttpServer())
      .post('/datasets/uploads')
      .set('x-test-user', analystHeader)
      .attach('file', Buffer.from(csvOne), 'orders_2025.csv')
      .expect(201);

    expect(firstUpload.body.acceptedRows).toBe(2);
    expect(firstUpload.body.insertedRows).toBe(2);

    const csvTwo = [
      'Order Id,Customer Id,Order Date,Shipping Date,Days for shipping (real),Days for shipment (scheduled),Shipping Mode,Order Region,Market,Category Name,Sales,Benefit per order,Order Profit Per Order,Late_delivery_risk,Customer Segment',
      'ORD-1,CUST-1,2025-01-01,2025-01-07,6,2,Standard Class,LATAM,LATAM,Technology,150,,25,1,Consumer',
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
