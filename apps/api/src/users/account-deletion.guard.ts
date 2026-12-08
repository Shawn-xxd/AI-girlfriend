import {
  ExecutionContext,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  SupabaseAuthGuard,
  type AuthenticatedRequest,
} from '../auth/auth.guard';
import { DatabaseService } from '../database.service';

export interface DeletionRequest extends AuthenticatedRequest {
  accountAlreadyDeleted?: boolean;
}

/** An old, cryptographically verified token may only acknowledge an erased
 * account. Every operation on a live account still requires Auth.getUser. */
@Injectable()
export class AccountDeletionGuard extends SupabaseAuthGuard {
  constructor(
    @Inject(DatabaseService) private readonly deletionDatabase: DatabaseService,
  ) {
    super(deletionDatabase);
  }
  override async canActivate(context: ExecutionContext) {
    try {
      return await super.canActivate(context);
    } catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error;
    }
    const request = context
      .switchToHttp()
      .getRequest<DeletionRequest & { headers: Record<string, unknown> }>();
    const header = request.headers.authorization;
    const token =
      typeof header === 'string'
        ? /^Bearer ([^\s]+)$/i.exec(header)?.[1]
        : undefined;
    if (!token) throw new UnauthorizedException('Authentication required');
    try {
      const verified = await this.deletionDatabase.client.auth.getClaims(
        token,
        { allowExpired: true },
      );
      const id = verified.data?.claims.sub;
      if (verified.error || !id)
        throw new UnauthorizedException('Invalid session');
      const deleted = await this.deletionDatabase.client.rpc(
        'companion_account_deleted_v1',
        { p_actor: id },
      );
      if (deleted.error)
        throw new ServiceUnavailableException('Account status unavailable');
      if (deleted.data !== true)
        throw new UnauthorizedException('Invalid session');
      request.authUserId = id;
      request.accountAlreadyDeleted = true;
      return true;
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof ServiceUnavailableException
      )
        throw error;
      throw new ServiceUnavailableException('Account status unavailable');
    }
  }
}
