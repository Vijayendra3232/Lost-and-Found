import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export interface StorageFileLike {
  save(
    data: Buffer,
    options?: { contentType?: string; resumable?: boolean },
  ): Promise<unknown>;
  download(): Promise<[Buffer]>;
}

export interface StorageBucketLike {
  name: string;
  file(objectPath: string): StorageFileLike;
}

export interface StoredImageResult {
  ref: string;
  mimeType: string;
}

export class StorageService {
  constructor(
    private readonly localUploadsDir: string,
    private readonly firebaseBucket: StorageBucketLike | null = null,
  ) {}

  async saveImage(buffer: Buffer, mimeType: string, reportId: string): Promise<StoredImageResult> {
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const objectName = `${reportId}-${randomUUID().slice(0, 8)}.${ext}`;

    if (this.firebaseBucket) {
      const file = this.firebaseBucket.file(`reports/${objectName}`);
      await file.save(buffer, {
        contentType: mimeType,
        resumable: false,
      });
      return {
        ref: `gs://${this.firebaseBucket.name}/reports/${objectName}`,
        mimeType,
      };
    }

    await fs.mkdir(this.localUploadsDir, { recursive: true });
    const safeFilename = path.basename(objectName);
    await fs.writeFile(path.join(this.localUploadsDir, safeFilename), buffer);
    return {
      ref: `local://${safeFilename}`,
      mimeType,
    };
  }

  async readImage(ref: string): Promise<Buffer | null> {
    if (ref.startsWith('local://')) {
      const filename = path.basename(ref.slice('local://'.length));
      try {
        return await fs.readFile(path.join(this.localUploadsDir, filename));
      } catch {
        return null;
      }
    }

    if (ref.startsWith('gs://') && this.firebaseBucket) {
      const withoutScheme = ref.slice('gs://'.length);
      const slashIdx = withoutScheme.indexOf('/');
      if (slashIdx === -1) return null;
      const objectPath = withoutScheme.slice(slashIdx + 1);
      const [data] = await this.firebaseBucket.file(objectPath).download();
      return data;
    }

    return null;
  }
}
