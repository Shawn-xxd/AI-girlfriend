# Discover browsing experiment

The user approved a browsing alternative for a small character catalog on 2026-11-29, with the current swipe page retained. This is a mobile-only experiment on `feat/discover-browse-catalog`, based on the tested `feat/clear-delete-chat` commit `7d7401dad3d82462bb75c276fb905b03560826fe`. `backup/discover-swipe-2026-11-29` preserves that exact baseline. Do not merge main, deploy Railway or publish to the shared Preview channel as part of this branch-only review.

## Behavior

- Discover keeps the full-cover cards. Horizontal paging and previous/next controls browse every role without dismissing any; arrow controls wrap at both ends. A one-role catalog disables the arrows.
- View all switches to a two-column, 4:5 cover grid. Cards returns to the current role. Known active chats remain browsable and are labelled; pending clear/delete actions are excluded from those chat shortcuts.
- The last browsed character ID is stored in existing AsyncStorage, scoped to the verified owner and API environment. Position survives a restart. Deleted/unpublished IDs fall back to the first available role; reordering preserves the same role. Storage failure falls back to normal browsing and does not block identity/session restoration.
- Tapping a role opens its profile. A known chat uses the existing conversation-owned profile. A new role uses `/companion/[id]`, where id is a catalog character ID, never a fabricated conversation ID. Viewing a profile does not create a chat or call AI. START CHAT resumes pending history actions, then uses the existing idempotent open API and preloader. The new-role profile omits Gallery until a conversation exists; its chat header then exposes the existing gallery and full conversation-owned profile.
- Coverless live roles use a neutral placeholder. Bundled portraits are used only in explicit design preview. No synthetic chat status, balance, premium access or online state is added.

## Implementation and preservation

The old `DiscoverScreen.tsx`, `styles.ts`, gesture helpers and Match route remain byte-for-byte unchanged. On this feature branch the tab selects `BrowseDiscoverScreen` by default; the explicit tab URL `/(tabs)?layout=swipe` renders the preserved swipe page for comparison. The backup branch can independently reproduce the old implementation. No feature is published automatically by pushing this branch.

The browser uses React Native's `FlatList` with `pagingEnabled`, `getItemLayout`, a stable viewability callback, and `numColumns={2}` for the grid. No custom pan responder or pager library is added. Existing Expo Image 58.0.18 supplies `memory-disk` caching, recycling keys and neighboring-cover prefetching; AsyncStorage 2.2.0 stores only the public character ID. The existing profile component gains an optional Gallery callback and configurable chat label; existing conversation profiles retain their default buttons. This experiment supersedes ADR 0010's Match transition only in the new Discover path; the preserved swipe path still uses Match.

References: [React Native FlatList](https://reactnative.dev/docs/flatlist), [pagingEnabled](https://reactnative.dev/docs/scrollview#pagingenabled), [Expo Image](https://docs.expo.dev/versions/latest/sdk/image/).

## Validation

Run `pnpm check` and a web export. Model/storage tests cover wraparound, catalog changes, pending history actions, identity/environment separation, rapid writes and corrupt/failed storage. Browser QA should cover 320/390/430 widths, both layouts, empty/single catalogs, profile navigation, back/position restoration and loading/error states. Browser rendering and export do not establish native iPhone gesture or image-cache behavior. Leave this as a draft branch/PR until reviewed; a phone build/update needs a deliberate later release choice.
