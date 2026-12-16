export { economyPolicy } from './economy';
import { z } from 'zod';
export const membershipStatusSchema = z.object({
  active: z.boolean(),
  sandboxPurchasesReady: z.boolean().optional(),
});

export const healthResponseSchema = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const currentUserSchema = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type CurrentUser = z.infer<typeof currentUserSchema>;
export const deleteAccountInput = z
  .object({ confirmation: z.literal('DELETE') })
  .strict();
export const deleteAccountResult = z.object({ deleted: z.literal(true) });
export const accountDeletionPreviewResult = z.object({
  conversationIds: z.array(z.uuid()),
});
export const characterSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(64),
  archetype: z.string().min(1).max(64),
  bio: z.string().max(2000),
  tags: z.array(z.string()),
  coverUrl: z.string().url().optional(),
  avatarFocusY: z.number().min(0).max(1).optional(),
});
export const characterListSchema = z.object({
  characters: z.array(characterSchema),
});
export type CharacterList = z.infer<typeof characterListSchema>;

export const openConversationSchema = z
  .object({ characterId: z.uuid() })
  .strict();
export const sendMessageSchema = z
  .object({ requestKey: z.uuid(), text: z.string().trim().min(1).max(4000) })
  .strict();
export const historyActionInput = z
  .object({
    requestKey: z.uuid(),
    action: z.enum(['clear', 'delete']),
  })
  .strict();
export const historyActionResult = z.object({
  action: z.enum(['clear', 'delete']),
  conversationId: z.uuid().nullable(),
});
export type HistoryActionInput = z.infer<typeof historyActionInput>;
export type HistoryActionResult = z.infer<typeof historyActionResult>;
export const messagePageQuerySchema = z
  .object({
    before: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(25),
  })
  .strict();
export const conversationSchema = z.object({
  id: z.uuid(),
  characterId: z.uuid(),
  createdAt: z.iso.datetime({ offset: true }),
  greetingMessage: z.string().max(4000).optional(),
});
export const messageSchema = z.object({
  id: z.uuid(),
  turnId: z.uuid(),
  requestKey: z.uuid(),
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(12000),
  sequence: z.number().int().positive(),
  createdAt: z.iso.datetime({ offset: true }),
  state: z.enum(['pending', 'completed', 'failed', 'rejected']),
  leaseExpiresAt: z.iso.datetime({ offset: true }).nullable(),
});
export const messagePageSchema = z.object({
  messages: z.array(messageSchema),
  nextBefore: z.number().int().positive().nullable(),
});
export const chatReplySchema = z.object({
  turnId: z.uuid(),
  state: z.literal('completed'),
  messages: z.array(messageSchema).length(2),
});
export type Message = z.infer<typeof messageSchema>;
export type Conversation = z.infer<typeof conversationSchema>;

export const conversationDetailSchema = conversationSchema.extend({
  character: characterSchema,
});
export const conversationSummarySchema = conversationSchema.extend({
  character: characterSchema,
  lastMessage: z
    .object({
      role: z.enum(['user', 'assistant']),
      content: z.string().max(12000),
      createdAt: z.iso.datetime({ offset: true }),
    })
    .nullable(),
});
export const conversationListSchema = z.object({
  conversations: z.array(conversationSummarySchema),
});
export type Character = z.infer<typeof characterSchema>;
export type ChatReply = z.infer<typeof chatReplySchema>;
export type ConversationDetail = z.infer<typeof conversationDetailSchema>;
export type ConversationSummary = z.infer<typeof conversationSummarySchema>;
export const chatStatusSchema = z.enum(['checking', 'generating', 'saving']);
export type ChatStatus = z.infer<typeof chatStatusSchema>;
export const chatStreamEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('status'), status: chatStatusSchema }).strict(),
  z.object({ type: z.literal('completed'), reply: chatReplySchema }).strict(),
  z
    .object({
      type: z.literal('error'),
      status: z.union([
        z.literal(400),
        z.literal(401),
        z.literal(402),
        z.literal(404),
        z.literal(409),
        z.literal(422),
        z.literal(429),
        z.literal(503),
      ]),
    })
    .strict(),
]);
export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>;

export const characterProgressSchema = z.object({
  level: z.number().int().min(1).max(1000),
  effectiveChatCount: z.number().int().nonnegative(),
  // Optional during rolling API/mobile deployment and when reading older local history.
  currentLevelRequiredCount: z.number().int().nonnegative().optional(),
  nextLevel: z
    .object({
      level: z.number().int().min(2).max(1000),
      requiredCount: z.number().int().positive(),
    })
    .nullable(),
});
export const levelPhotoSchema = z.object({
  id: z.uuid(),
  kind: z.literal('level'),
  title: z.string().min(1).max(64),
  requiredLevel: z.number().int().min(1).max(1000),
  unlocked: z.boolean(),
  available: z.boolean(),
});
export const photoTimelineEntrySchema = z.object({
  kind: z.literal('photo'),
  id: z.uuid(),
  role: z.literal('assistant'),
  sequence: z.number().int().positive(),
  createdAt: z.iso.datetime({ offset: true }),
  photo: levelPhotoSchema,
});
export const timelineEntrySchema = z.discriminatedUnion('kind', [
  messageSchema.extend({ kind: z.literal('text') }),
  photoTimelineEntrySchema,
]);
export const timelinePageSchema = z.object({
  entries: z.array(timelineEntrySchema),
  nextBefore: z.number().int().positive().nullable(),
  progress: characterProgressSchema,
});
export const levelGallerySchema = z.object({
  photos: z.array(levelPhotoSchema),
  progress: characterProgressSchema,
});
export const photoAccessSchema = z.object({
  url: z.url().refine((value) => new URL(value).protocol === 'https:'),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type CharacterProgress = z.infer<typeof characterProgressSchema>;
export type LevelPhoto = z.infer<typeof levelPhotoSchema>;
export type TimelineEntry = z.infer<typeof timelineEntrySchema>;
export type PhotoAccess = z.infer<typeof photoAccessSchema>;

export const walletSchema = z.object({
  availableDiamonds: z.number().int().min(0).max(9000000000000),
  pendingRecovery: z.number().int().min(0).max(9000000000000),
});
export type Wallet = z.infer<typeof walletSchema>;
export const diamondPhotoSchema = z.object({
  id: z.uuid(),
  kind: z.literal('diamond'),
  title: z.string().min(1).max(64),
  requiredLevel: z.null(),
  diamonds: z.number().int().min(1).max(1000000000).nullable(),
  unlocked: z.boolean(),
  available: z.boolean(),
});
export const galleryPhotoSchema = z.discriminatedUnion('kind', [
  levelPhotoSchema,
  diamondPhotoSchema,
]);
export type GalleryPhoto = z.infer<typeof galleryPhotoSchema>;
export const gallerySchema = z.object({
  photos: z.array(galleryPhotoSchema),
  progress: characterProgressSchema,
});
export const unlockDiamondPhotoSchema = z
  .object({
    requestKey: z.uuid(),
    expectedPrice: z.number().int().min(1).max(1000000000),
  })
  .strict();
export const photoUnlockResponseSchema = z.object({
  photoId: z.uuid(),
  chargedDiamonds: z.number().int().min(0).max(1000000000),
  wallet: walletSchema,
});

export * from './admin';
