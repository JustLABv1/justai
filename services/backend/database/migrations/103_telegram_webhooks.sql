-- Telegram bots as a notification target: the address is the bot's
-- sendMessage URL with the chat as ?chat_id=, stored encrypted like the rest.
ALTER TABLE notification_webhooks DROP CONSTRAINT IF EXISTS notification_webhooks_format_check;
ALTER TABLE notification_webhooks ADD CONSTRAINT notification_webhooks_format_check
    CHECK (format IN ('json', 'slack', 'mattermost', 'teams', 'discord', 'telegram'));
