import {
  Inject,
  Injectable,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { currentUserSchema, type CurrentUser } from '@companion/shared';
@Injectable()
export class UsersService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}
  async deletionPreview(authUserId: string) {
    const conversationIds: string[] = [];
    let after: string | undefined;
    for (;;) {
      let query = this.database.client
        .from('companion_conversations')
        .select('id')
        .eq('user_id', authUserId)
        .order('id')
        .limit(1000);
      if (after) query = query.gt('id', after);
      const result = await query;
      if (result.error)
        throw new ServiceUnavailableException('Account data unavailable');
      conversationIds.push(...result.data.map((row) => row.id));
      if (result.data.length < 1000) return { conversationIds };
      after = result.data.at(-1)!.id;
    }
  }
  async deleteAccount(authUserId: string) {
    // Never erase Auth alone if the matching application-data trigger is absent.
    try {
      await this.database.checkReadiness();
    } catch {
      throw new ServiceUnavailableException('Account deletion unavailable');
    }
    const { data, error } =
      await this.database.client.auth.admin.getUserById(authUserId);
    if (error || !data.user)
      throw new ServiceUnavailableException(
        'Unable to delete account. Please try again.',
      );
    // Administrator identities and their shared catalog uploads are not product guests.
    if (data.user.app_metadata?.companion_admin_role)
      throw new ForbiddenException(
        'Use an administrator account management process.',
      );
    // Official Auth API. The database deletion trigger erases app data in this
    // same transaction, so failure preserves the complete account for a retry.
    const removed = await this.database.client.auth.admin.deleteUser(
      authUserId,
      false,
    );
    if (removed.error)
      throw new ServiceUnavailableException(
        'Unable to delete account. Please try again.',
      );
    return { deleted: true as const };
  }
  async current(authUserId: string): Promise<CurrentUser> {
    const { error } = await this.database.client
      .from('companion_users')
      .upsert({ id: authUserId }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw new ServiceUnavailableException('User data unavailable');
    const result = await this.database.client
      .from('companion_users')
      .select('id,created_at')
      .eq('id', authUserId)
      .single();
    const parsed = currentUserSchema.safeParse(
      result.data && { id: result.data.id, createdAt: result.data.created_at },
    );
    if (result.error || !parsed.success)
      throw new ServiceUnavailableException('User data unavailable');
    return parsed.data;
  }
}
