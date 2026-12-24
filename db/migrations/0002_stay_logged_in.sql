-- People stay logged in for days, not minutes.
UPDATE "admin_settings" SET
  "setting_key" = 'login_days',
  "label" = 'Stay logged in (days)',
  "description" = 'How long people stay logged in after their last visit. Each visit starts the count again.',
  "setting_value" = '30',
  "min_value" = 1,
  "max_value" = 365
WHERE "setting_key" = 'idle_minutes';
