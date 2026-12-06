# Chat diamond economy

Approved 2026-12-06. All users, including members, spend **2 diamonds per successfully saved AI reply**. Each account receives **50 starter diamonds once**, without a daily refill. Failed, interrupted and rejected attempts do not charge; retrying an already completed request returns its existing reply without another debit.

| Subscription | Price     | Diamonds per verified paid period |
| ------------ | --------- | --------------------------------- |
| Monthly      | USD 12.99 | 4,000 upfront                     |
| Yearly       | USD 49.99 | 48,000 upfront                    |

No unlimited-chat promise, 150-diamond membership welcome gift or doubled rewards. Private photos retain their individually configured diamond prices. Actual purchasing, restore and subscription grants remain unavailable until App Store/RevenueCat setup and receipt/webhook verification exist. The current paywall displays the policy; selecting a plan grants nothing.

## Transaction boundary

Migration `20261206081708_chat_diamond_economy.sql` introduces service-only paid RPC wrappers and `companion_chat_reservations`. API actor IDs come only from the verified Supabase session. Clients cannot mutate a wallet or grant starter diamonds directly.

A paid wallet snapshot idempotently posts one credit under `credit/starter-v1/<user UUID>`. This is lazy on first wallet use, including existing test accounts, rather than a bulk edit of all users. Restarts, renewals, history deletion and subsequent snapshots do not repeat the gift. Existing balances are preserved.

Beginning a round locks the conversation then wallet and reserves 2 diamonds for the generation lease. A photo purchase or another character's chat sees these holds. Completion commits the immutable `chat_spend` entry, saved reply and level event in one transaction. Its unique source key is `chat/<turn UUID>`. Matching completion retries never debit twice. Failure releases the matching attempt's hold; expired leases cease reducing available funds. Stale attempts cannot cancel newer reservations. The existing refund/debt policy remains: reverse the whole original credit, retain photos, settle debt from later credits.

Legacy service-only RPCs are retained for compatibility and isolated schema probes. The public API uses only paid wrappers. Wallet snapshots subtract live reservations, so available funds may temporarily decrease before generation finishes; the actual financial debit happens only with the saved reply.

## Mobile behavior

The chat header omits the remaining balance; Me and Gallery retain their wallet controls. Chat no longer starts a balance query just to render its header. The send control displays an arrow without a diamond cost label. The server still charges 2 diamonds per saved reply. HTTP/SSE 402 opens a funding sheet with diamond and membership entries, preserves the draft, and does not generate a fake reply or retry automatically. Wallet queries are cancelled/refetched after a send so an older balance response cannot overwrite the post-send state. The membership screen switches between 4,000 and 48,000 diamonds without a delivery footnote. Purchasing remains visibly unavailable.

## Verification and rollout

Run `pnpm check`, `pnpm test:schema`, apply the migration to designated development project `dxpiqttvtxjhmlvxstbb`, then run `pnpm test:integration`. SQL probes include concurrent starter grants, cross-character holds, concurrent photo spending, repeated completion, rejected/failed attempts, stale leases, cleared history and revoked anonymous access. Real anonymous API integration uses temporary identities and an AI substitute, including 402 over HTTP and SSE. Cleanup deletes only registered fixtures.

Deploy database first, then API, verify the active Railway service and guest flow, then publish the compatible iOS update. A JavaScript export is not an iPhone acceptance test. Do not publish the abandoned Discover grid experiment with this work.
