import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Req,
  UseGuards,
} from '@nestjs/common';
import { deleteAccountInput } from '@companion/shared';
import {
  AccountDeletionGuard,
  type DeletionRequest,
} from './account-deletion.guard';
import {
  SupabaseAuthGuard,
  type AuthenticatedRequest,
} from '../auth/auth.guard';
import { UsersService } from './users.service';
@Controller('me')
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}
  @Get('deletion')
  @UseGuards(SupabaseAuthGuard)
  deletionPreview(@Req() request: AuthenticatedRequest) {
    return this.users.deletionPreview(request.authUserId);
  }
  @Get()
  @UseGuards(SupabaseAuthGuard)
  current(@Req() request: AuthenticatedRequest) {
    return this.users.current(request.authUserId);
  }
  @Delete()
  @UseGuards(AccountDeletionGuard)
  async deleteAccount(@Req() request: DeletionRequest, @Body() body: unknown) {
    if (!deleteAccountInput.safeParse(body).success)
      throw new BadRequestException('Explicit deletion confirmation required');
    if (request.accountAlreadyDeleted) return { deleted: true as const };
    return this.users.deleteAccount(request.authUserId);
  }
}
