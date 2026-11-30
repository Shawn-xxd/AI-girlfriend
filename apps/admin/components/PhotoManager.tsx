'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type {
  AdminPhoto,
  AdminPhotoAppendInput,
  AdminPhotoCollectionInput,
  AdminPhotoDeleteInput,
} from '@companion/shared';
import {
  collectionInput,
  sortPhotos,
  priceInputs,
} from '../lib/photo-collections';

import { processPhotoBatch, type PhotoBatchEntry } from '../lib/photo-batch';

type Kind = AdminPhoto['kind'];
type Upload = (file: File) => Promise<{ path: string; file: File }>;
type Queued = PhotoBatchEntry;
function message(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请重试';
}
export function PhotoManager({
  photos,
  characterId,
  busy,
  editable,
  publisher,
  upload,
  append,
  saveCollection,
  replace,
  remove,
  refresh,
  renderAsset,
  onBusy,
}: {
  photos: AdminPhoto[];
  characterId: string;
  busy: boolean;
  editable: boolean;
  publisher: boolean;
  upload: Upload;
  append(input: AdminPhotoAppendInput): Promise<AdminPhoto[]>;
  saveCollection(input: AdminPhotoCollectionInput): Promise<AdminPhoto[]>;
  replace(photo: AdminPhoto, path: string): Promise<void>;
  remove(input: AdminPhotoDeleteInput): Promise<AdminPhoto[]>;
  refresh(): Promise<AdminPhoto[]>;
  renderAsset(photo: AdminPhoto): ReactNode;
  onBusy(value: boolean): void;
}) {
  const [working, setWorking] = useState(false),
    [error, setError] = useState('');
  const [queue, setQueue] = useState<Queued[]>([]);
  const [optimistic, setOptimistic] = useState<AdminPhoto[] | null>(null);
  const [prices, setPrices] = useState(() => priceInputs(photos));
  const paths = useRef(new Map<string, string>());
  const lock = useRef(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  useEffect(() => {
    setPrices((old) =>
      Object.fromEntries(
        photos
          .filter((p) => p.kind === 'diamond')
          .map((p) => [p.id, old[p.id] ?? String(p.diamond_price ?? '')]),
      ),
    );
  }, [photos]);
  async function run(task: () => Promise<void>) {
    if (lock.current || busy) return;
    lock.current = true;
    setWorking(true);
    onBusy(true);
    setError('');
    try {
      await task();
    } catch (failure) {
      setError(message(failure));
      try {
        const fresh = await refresh();
        setPrices(priceInputs(fresh));
      } catch {
        /* Keep local error and explicit retry. */
      }
    } finally {
      setOptimistic(null);
      lock.current = false;
      setWorking(false);
      onBusy(false);
    }
  }
  function batch(kind: Kind, files: File[]) {
    if (!files.length || lock.current || busy) return;
    const count = photos.filter((p) => p.kind === 'level').length;
    if (kind === 'level' && count + files.length > 10) {
      setError(`等级图最多 10 张，还可添加 ${Math.max(0, 10 - count)} 张`);
      return;
    }
    const entries: Queued[] = files.map((file) => ({
      id: crypto.randomUUID(),
      kind,
      file,
      name: file.name,
      status: 'waiting',
    }));
    setQueue(entries);
    paths.current.clear();
    void run(() => process(entries));
  }
  async function process(entries: Queued[]) {
    const update = (id: string, patch: Partial<Queued>) =>
      setQueue((old) =>
        old.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
    const failed = await processPhotoBatch(entries, paths.current, {
      characterId,
      upload,
      append,
      update,
    });
    if (failed.length) {
      try {
        const fresh = await refresh();
        for (const id of failed)
          if (fresh.some((photo) => photo.id === id))
            update(id, { status: 'done', file: null, error: undefined });
      } catch {
        /* Keep failed files available for a stable-ID retry. */
      }
    }
  }
  async function reorder(kind: Kind, event: DragEndEvent) {
    if (!publisher || !event.over || event.active.id === event.over.id) return;
    const group = sortPhotos(photos.filter((p) => p.kind === kind));
    const from = group.findIndex((p) => p.id === event.active.id),
      to = group.findIndex((p) => p.id === event.over!.id);
    if (from < 0 || to < 0) return;
    const ordered = arrayMove(group, from, to);
    await run(async () => {
      setOptimistic([
        ...photos.filter((p) => p.kind !== kind),
        ...ordered.map((p, i) => ({
          ...p,
          sort_order: i + 1,
          required_level: kind === 'level' ? i + 1 : null,
        })),
      ]);
      await saveCollection(collectionInput(characterId, kind, ordered));
    });
  }
  function savePrices() {
    void run(async () => {
      const result = await saveCollection(
        collectionInput(
          characterId,
          'diamond',
          sortPhotos(photos.filter((p) => p.kind === 'diamond')),
          prices,
        ),
      );
      setPrices(priceInputs(result));
    });
  }
  const disabled = busy || working;
  const failed = queue.filter((item) => item.status === 'failed');
  return (
    <div className="photo-collections" aria-busy={working}>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {(['level', 'diamond'] as const).map((kind) => {
        const rows = sortPhotos(
          (optimistic ?? photos).filter((p) => p.kind === kind),
        );
        const needsPrice = rows.filter((p) => p.diamond_price === null).length;
        const needsLevelSave =
          kind === 'level' &&
          rows.some((p, i) => p.required_level !== i + 1 || !p.published);
        const dirty =
          kind === 'diamond' &&
          rows.some(
            (p) => (prices[p.id] ?? '') !== String(p.diamond_price ?? ''),
          );
        return (
          <section
            key={kind}
            className="photo-collection"
            aria-label={kind === 'level' ? '等级照片' : '私密照片'}
          >
            <div className="collection-heading">
              <h3>
                {kind === 'level' ? '等级照片' : '私密照片'}{' '}
                <span className="count">
                  {kind === 'level' ? `${rows.length} / 10` : rows.length}
                </span>
              </h3>
              {kind === 'level' && publisher && needsLevelSave && (
                <button
                  type="button"
                  className="secondary"
                  disabled={disabled}
                  onClick={() =>
                    void run(async () => {
                      await saveCollection(
                        collectionInput(characterId, 'level', rows),
                      );
                    })
                  }
                >
                  保存顺序
                </button>
              )}
              {kind === 'diamond' && publisher && (
                <button
                  type="button"
                  className="primary"
                  disabled={disabled || !dirty}
                  onClick={savePrices}
                >
                  保存价格
                </button>
              )}
            </div>
            <p className="fine">
              {kind === 'level'
                ? '按顺序对应 Lv.1–10，拖动调整后自动保存。'
                : `拖动调整展示顺序${needsPrice ? ` · ${needsPrice} 张待填价格` : ''}。`}
            </p>
            {editable && (
              <BatchPicker
                kind={kind}
                disabled={disabled || (kind === 'level' && rows.length >= 10)}
                onFiles={(files) => batch(kind, files)}
              />
            )}
            <DndContext
              id={`${characterId}-${kind}`}
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={(event) => void reorder(kind, event)}
              accessibility={{
                screenReaderInstructions: {
                  draggable:
                    '按空格选中照片，使用方向键移动，再按空格确认。按 Escape 取消。',
                },
              }}
            >
              <SortableContext
                items={rows.map((p) => p.id)}
                strategy={rectSortingStrategy}
              >
                <div className="collection-grid">
                  {rows.map((photo) => (
                    <PhotoTile
                      key={photo.id}
                      photo={photo}
                      disabled={disabled}
                      canSort={publisher && rows.length > 1}
                      editable={editable && publisher}
                      publisher={publisher}
                      price={
                        prices[photo.id] ?? String(photo.diamond_price ?? '')
                      }
                      onPrice={(value) =>
                        setPrices((old) => ({ ...old, [photo.id]: value }))
                      }
                      onReplace={(file) =>
                        void run(async () => {
                          const asset = await upload(file);
                          await replace(photo, asset.path);
                        })
                      }
                      onRemove={() => {
                        const note =
                          photo.kind === 'level'
                            ? '后续等级图将自动前移。'
                            : '';
                        if (
                          !window.confirm(
                            `删除这张照片？${note}已发送到聊天中的照片仍会保留。`,
                          )
                        )
                          return;
                        void run(async () => {
                          const result = await remove({
                            ...collectionInput(
                              characterId,
                              kind,
                              sortPhotos(photos.filter((p) => p.kind === kind)),
                            ),
                            id: photo.id,
                          });
                          setPrices(priceInputs(result));
                        });
                      }}
                      renderAsset={renderAsset}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
            {!rows.length && (
              <p className="collection-empty">
                {kind === 'level' ? '暂无等级图' : '暂无私密图'}
              </p>
            )}
          </section>
        );
      })}
      {queue.length > 0 && (
        <div className="collection-progress" aria-live="polite">
          <p>
            {working ? '正在处理' : '本次上传'}：
            {queue.filter((q) => q.status === 'done').length} / {queue.length}
          </p>
          {failed.map((q) => (
            <p key={q.id} className="error">
              {q.name}：{q.error}
            </p>
          ))}
          {failed.length > 0 && (
            <button
              type="button"
              className="secondary"
              disabled={disabled}
              onClick={() => void run(() => process(failed))}
            >
              重试失败文件
            </button>
          )}
        </div>
      )}
    </div>
  );
}
function BatchPicker({
  kind,
  disabled,
  onFiles,
}: {
  kind: Kind;
  disabled: boolean;
  onFiles(files: File[]): void;
}) {
  const id = useId(),
    [dragging, setDragging] = useState(false);
  return (
    <div
      className={`collection-upload ${dragging ? 'dragging' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled) onFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <label htmlFor={id} aria-disabled={disabled}>
        ＋ 批量添加{kind === 'level' ? '等级图' : '私密图'}
      </label>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={disabled}
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <span>选择多张图片，或拖入文件</span>
    </div>
  );
}
function PhotoTile({
  photo,
  disabled,
  canSort,
  editable,
  publisher,
  price,
  onPrice,
  onReplace,
  onRemove,
  renderAsset,
}: {
  photo: AdminPhoto;
  disabled: boolean;
  canSort: boolean;
  editable: boolean;
  publisher: boolean;
  price: string;
  onPrice(value: string): void;
  onReplace(file: File): void;
  onRemove(): void;
  renderAsset(photo: AdminPhoto): ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: photo.id, disabled: disabled || !canSort });
  const replacement = useRef<HTMLInputElement>(null);
  return (
    <article
      ref={setNodeRef}
      className={`collection-card ${isDragging ? 'is-dragging' : ''}`}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
      }}
      data-photo-id={photo.id}
    >
      <div className="collection-photo">
        {renderAsset(photo)}
        <span className="collection-position">
          {photo.kind === 'level'
            ? `Lv.${photo.required_level}`
            : photo.sort_order}
        </span>
      </div>
      {photo.kind === 'diamond' && (
        <label className="collection-price">
          解锁钻石
          <input
            type="number"
            min={1}
            max={1000000000}
            step={1}
            value={price}
            placeholder="待填写"
            disabled={disabled || !publisher}
            aria-label={`第 ${photo.sort_order} 张私密图的解锁钻石`}
            onChange={(event) => onPrice(event.target.value)}
          />
        </label>
      )}
      <div className="collection-card-actions">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          className="collection-handle"
          disabled={disabled || !canSort}
          aria-label={`拖动${photo.kind === 'level' ? '等级图' : '私密图'} ${photo.sort_order}`}
          title="拖动调整顺序"
        >
          ⠿
        </button>
        {editable && (
          <>
            <button
              type="button"
              className="text-button"
              disabled={disabled}
              onClick={() => replacement.current?.click()}
            >
              替换
            </button>
            <button
              type="button"
              className="text-button collection-delete"
              disabled={disabled}
              onClick={onRemove}
              aria-label={`删除${photo.kind === 'level' ? '等级图' : '私密图'} ${photo.sort_order}`}
            >
              删除
            </button>
            <input
              ref={replacement}
              type="file"
              hidden
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onReplace(file);
                event.target.value = '';
              }}
            />
          </>
        )}
      </div>
    </article>
  );
}
