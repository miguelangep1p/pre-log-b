import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { UploadManifestEntry } from '../../common/types/contracts';
import { UploadEntity } from '../entities/upload.entity';
import { mapManifestToUploadEntity, mapUploadEntityToManifest } from '../mappers/upload.mapper';

@Injectable()
export class UploadsRepository {
  constructor(
    @InjectRepository(UploadEntity)
    private readonly uploads: Repository<UploadEntity>,
  ) {}

  async create(entry: UploadManifestEntry) {
    await this.uploads.save(mapManifestToUploadEntity(entry));
  }

  async list(): Promise<UploadManifestEntry[]> {
    const entities = await this.uploads.find({
      order: {
        uploadedAt: 'DESC',
      },
    });

    return entities.map((entity) => mapUploadEntityToManifest(entity));
  }

  count(): Promise<number> {
    return this.uploads.count();
  }
}
