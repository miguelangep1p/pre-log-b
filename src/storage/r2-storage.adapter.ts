import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable, OnModuleInit } from '@nestjs/common';

import { AppConfigService } from '../config/app-config.service';
import { PutObjectInput, StoragePort } from './storage.port';

@Injectable()
export class R2StorageAdapter implements StoragePort, OnModuleInit {
  private client!: S3Client;

  constructor(private readonly config: AppConfigService) {}

  onModuleInit(): void {
    this.config.assertR2Configured();
    this.client = new S3Client({
      region: 'auto',
      endpoint: this.config.r2Endpoint,
      credentials: {
        accessKeyId: this.config.r2AccessKeyId,
        secretAccessKey: this.config.r2SecretAccessKey,
      },
    });
  }

  async putObject(input: PutObjectInput): Promise<{ key: string }> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.r2BucketName,
        Key: input.key,
        Body: input.body,
        ContentType: input.contentType,
      }),
    );

    return { key: input.key };
  }

  async getObject(key: string): Promise<Buffer> {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.config.r2BucketName,
        Key: key,
      }),
    );

    const body = response.Body;
    if (!body) {
      throw new Error(`Object ${key} returned an empty body`);
    }

    return Buffer.from(await body.transformToByteArray());
  }
}
