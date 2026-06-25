export const STORAGE_PORT = Symbol('STORAGE_PORT');

export interface PutObjectInput {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface StoragePort {
  putObject(input: PutObjectInput): Promise<{ key: string }>;
  getObject(key: string): Promise<Buffer>;
}
