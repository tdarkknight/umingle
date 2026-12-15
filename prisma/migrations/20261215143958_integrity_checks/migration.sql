-- Integrity rules Prisma cannot express. The app enforces these too, but the
-- database is the last line of defence against double spending and bad data.
ALTER TABLE "users" ADD CONSTRAINT "users_coin_balance_non_negative" CHECK ("coin_balance" >= 0);
ALTER TABLE "users" ADD CONSTRAINT "users_xp_non_negative" CHECK ("xp" >= 0);
ALTER TABLE "users" ADD CONSTRAINT "users_level_positive" CHECK ("level" >= 1);
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_amount_non_zero" CHECK ("amount" <> 0);
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_balance_after_non_negative" CHECK ("balance_after" >= 0);
ALTER TABLE "xp_events" ADD CONSTRAINT "xp_events_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "matches" ADD CONSTRAINT "matches_distinct_users" CHECK ("user_one_id" <> "user_two_id");
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_not_self" CHECK ("blocker_id" <> "blocked_id");
ALTER TABLE "reports" ADD CONSTRAINT "reports_not_self" CHECK ("reporter_id" <> "reported_user_id");
ALTER TABLE "cosmetic_items" ADD CONSTRAINT "cosmetic_items_price_non_negative" CHECK ("price" >= 0);
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_rewards_non_negative" CHECK ("reward_coins" >= 0 AND "reward_xp" >= 0 AND "duration_seconds" > 0);
ALTER TABLE "invite_codes" ADD CONSTRAINT "invite_codes_uses_within_limit" CHECK ("uses" >= 0 AND "uses" <= "max_uses");

-- Case-insensitive uniqueness for usernames and emails.
CREATE UNIQUE INDEX "users_username_lower_key" ON "users" (LOWER("username"));
CREATE UNIQUE INDEX "users_email_lower_key" ON "users" (LOWER("email"));
