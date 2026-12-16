import { AdminModule } from './admin/admin.module';
import { WalletModule } from './wallet/wallet.module';
import { AuthModule } from './auth/auth.module';
import { AppleNotificationsController } from './billing/apple-notifications.controller';
import { MembershipController } from './billing/membership.controller';
import { RevenueCatWebhookController } from './billing/revenuecat-webhook.controller';
import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { DatabaseModule } from './database.module';
import { UsersModule } from './users/users.module';
import { ConversationsModule } from './conversations/conversations.module';
import { CharactersModule } from './characters/characters.module';
@Module({
  imports: [
    AdminModule,
    AuthModule,
    WalletModule,
    DatabaseModule,
    UsersModule,
    CharactersModule,
    ConversationsModule,
  ],
  controllers: [
    HealthController,
    MembershipController,
    AppleNotificationsController,
    RevenueCatWebhookController,
  ],
})
export class AppModule {}
