-- Settings every database needs, including production. Admins can change the values.
INSERT INTO "admin_settings" ("setting_key", "label", "description", "value_type", "setting_value", "min_value", "max_value", "sort_order") VALUES
('allow_signups', 'Allow new sign ups', 'Turn off to close registration. People who already have an account can still log in.', 'switch', '1', NULL, NULL, 10),
('require_email_confirmation', 'Require email confirmation', 'When on, people must open the link in their confirmation email before they can get tickets, create events or apply for a club. Turn off for demos.', 'switch', '1', NULL, NULL, 15),
('service_fee_cents', 'Service fee per paid ticket (cents)', 'Added to the price of every paid ticket. 200 means $2.00. Free tickets never have a fee.', 'number', '200', 0, 5000, 20),
('tickets_per_user', 'Tickets per person for one event', 'The most tickets one person can hold or buy for the same event.', 'number', '6', 1, 20, 30),
('hold_minutes', 'Seat hold time (minutes)', 'How long chosen seats are kept for a buyer before they go back on sale.', 'number', '10', 1, 60, 40),
('cancel_hours', 'Cancel until (hours before the event)', 'Tickets can be cancelled by their owner until this long before the event starts.', 'number', '24', 0, 720, 50),
('idle_minutes', 'Log out after (minutes of inactivity)', 'A logged in person who does nothing for this long must log in again.', 'number', '60', 5, 1440, 60),
('login_attempts', 'Wrong passwords before a pause', 'After this many wrong passwords for one account, logins for it are paused.', 'number', '5', 3, 20, 70),
('lockout_minutes', 'Login pause length (minutes)', 'How long logins stay paused after too many wrong passwords.', 'number', '15', 1, 240, 80),
('password_min', 'Shortest allowed password', 'The minimum number of characters for new passwords.', 'number', '10', 8, 64, 90);
