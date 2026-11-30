import type { AdminPhoto, AdminPhotoAppendInput } from '@companion/shared';
export type PhotoBatchEntry = {
  id: string;
  kind: AdminPhoto['kind'];
  file: File | null;
  name: string;
  status: 'waiting' | 'uploading' | 'done' | 'failed';
  error?: string;
};
export async function processPhotoBatch(
  entries: PhotoBatchEntry[],
  paths: Map<string, string>,
  dependencies: {
    characterId: string;
    upload(file: File): Promise<{ path: string; file: File }>;
    append(input: AdminPhotoAppendInput): Promise<unknown>;
    update(id: string, patch: Partial<PhotoBatchEntry>): void;
  },
) {
  const failed: string[] = [];
  for (const entry of entries) {
    if (!entry.file) continue;
    dependencies.update(entry.id, { status: 'uploading', error: undefined });
    try {
      let path = paths.get(entry.id);
      if (!path) {
        path = (await dependencies.upload(entry.file)).path;
        paths.set(entry.id, path);
      }
      await dependencies.append({
        id: entry.id,
        character_id: dependencies.characterId,
        kind: entry.kind,
        object_key: path,
      });
      dependencies.update(entry.id, { status: 'done', file: null });
    } catch (error) {
      failed.push(entry.id);
      dependencies.update(entry.id, {
        status: 'failed',
        error: error instanceof Error ? error.message : '操作失败，请重试',
      });
    }
  }
  return failed;
}
