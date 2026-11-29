import { expect, it, jest } from '@jest/globals';
import { processPhotoBatch, type PhotoBatchEntry } from './photo-batch';
it('continues after partial errors and retries metadata with the original ID and object without uploading again', async () => {
  const entries: PhotoBatchEntry[] = ['first', 'bad', 'last'].map((id) => ({
    id,
    kind: 'diamond',
    name: id,
    file: new File(['fixture'], id + '.jpg', { type: 'image/jpeg' }),
    status: 'waiting',
  }));
  const paths = new Map<string, string>();
  const states = new Map<string, Partial<PhotoBatchEntry>>();
  const upload = jest.fn(async (file: File) => {
    if (file.name === 'bad.jpg') throw new Error('bad image');
    return { path: 'admin/' + file.name, file };
  });
  let fail = true;
  const append = jest.fn(async (input: { id: string }) => {
    if (input.id === 'first' && fail) {
      fail = false;
      throw new Error('connection lost after save');
    }
  });
  const update = (id: string, patch: Partial<PhotoBatchEntry>) => {
    states.set(id, patch);
  };
  expect(
    await processPhotoBatch(entries, paths, {
      characterId: 'owner',
      upload,
      append,
      update,
    }),
  ).toEqual(['first', 'bad']);
  expect(states.get('last')?.status).toBe('done');
  expect(upload).toHaveBeenCalledTimes(3);
  expect(
    await processPhotoBatch([entries[0]!], paths, {
      characterId: 'owner',
      upload,
      append,
      update,
    }),
  ).toEqual([]);
  expect(upload).toHaveBeenCalledTimes(3);
  expect(append.mock.calls[0]?.[0]).toEqual(append.mock.calls[2]?.[0]);
  expect(states.get('first')?.status).toBe('done');
});
