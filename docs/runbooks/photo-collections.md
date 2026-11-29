# Bulk photos and album order

2026-11-29: the character editor splits photo management into Level and Private collections. Each accepts multiple files (or a file drop), retains the existing image preparation/compression, shows progress, and retries failed entries independently. Retries retain the photo UUID and uploaded object key. An uncertain append result is reconciled against the server before retrying, preventing a second photo record after a lost response. Existing photos retain replacement controls and stable IDs; deletion is outside this change.

Level photos use positions 1–10 as required levels. Admin uploads become available without extra fields; the ten-photo limit is enforced while holding the character lock. Existing irregular level numbers (including a configured Lv.20 photo in the current ten-level product) remain unchanged during migration. An admin can apply the visible order with Save order or a drag; adding a level photo also normalizes that collection. Previously earned photo IDs remain authorized even when their positions move. The same mechanism retains editor-uploaded drafts until an admin saves the collection. Private photos may be uploaded with no price and remain absent from the client. Enter positive integer diamond prices and save prices once to make those photos available. Existing priced photos cannot be made unpriced. Reordering does not implicitly submit unsaved price edits.

## Data and API

Migration `20261129142810_photo_collections.sql` adds a backfilled `sort_order`, preserving existing content/revisions/permissions and prior album order. New inserts serialize through the character lock. Both album RPCs order by the persisted collection position; the mobile gallery already retains server ordering, so no mobile update or discovery-layout change is required. Historical chat message sequences are not rewritten.

- `POST /v1/admin/photos/append`: `{ id, character_id, kind, object_key }`. The API validates an existing private Storage asset and verifies the live administrator/editor role. A restricted security-invoker RPC assigns the order/level and records an audit entry; repeated identical IDs return the existing collection without another insert.
- `POST /v1/admin/photos/collection`: `{ character_id, kind, photos: [{ id, revision, diamond_price }] }`. Admin-only. The full collection and every revision must match; missing/duplicate/foreign IDs, stale snapshots and invalid prices are rejected atomically. Position, level mapping and applicable pricing/publication update in one transaction with per-photo audit entries.
- `GET /v1/admin/photos?characterId=...&ordered=1` returns ordering metadata for the new editor. The legacy query omits the new column so older strict client forms remain compatible.

Photo entitlements, wallet transactions, chat counts and history remain independent of ordering. The earned-photo guard permits level changes only as part of consistent position changes/legacy normalization while keeping earned IDs, owners and kinds immutable. Photos are still served from the existing private `companion-photos` bucket through authorized short-lived access URLs.

## Implementation and validation

Sorting uses pinned stable dnd-kit Core 6.3.1, Sortable 10.0.0 and Utilities 3.2.2, with pointer and keyboard sensors, a drag handle and grid sorting strategy. No custom gesture framework is introduced. The existing signed upload and compression pipeline is reused.

Run `pnpm check`, `pnpm test:schema` (including the collection rollback assertions and concurrent append/reorder sessions), and `pnpm test:integration` against the designated development database after migration. Cloud mutation assertions use BEGIN/ROLLBACK. HTTP/Auth/Storage boundary tests use temporary identities and an unpublished fixture character; no audit cleanup or operating-data mutation is needed. A no-op snapshot verifies the successful HTTP/RPC serialization path.

The managed Sites browser QA infrastructure is unavailable in this environment; do not substitute a preview server or ad-hoc browser path. Type checks, static builds and database/HTTP behavior are verified separately. Pointer/touch/keyboard drag interaction and responsive layout need browser acceptance on the published website. Sites source is updated and pushed separately, preserving its existing project and audience. API deployment targets only abundant-abundance / production / AI-girlfriend. Discover experiments remain on their isolated branch and are not released as part of this task.

References: [dnd-kit Sortable](https://docs.dndkit.com/presets/sortable), [Supabase functions](https://supabase.com/docs/guides/database/functions).
