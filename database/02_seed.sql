-- Seed data. The app needs no seed rows to start:
--  * The admin account is created from ADMIN_EMAIL / ADMIN_PASSWORD in app/.env on first start
--    (or, on a local machine with no admin, the app shows a "Create admin" screen).
--  * Product knowledge, email numbers and live-client lists load from the code (app/src/data)
--    and can be replaced in the app under Knowledge Base.
-- To bring over your EXISTING data (campaigns, contacts, users, Outlook connection), import a dump
-- made with database/export-from-codespace.sh instead:  mysql -u abm_user -p abm_agent < abm_agent_dump.sql
SELECT 'Nothing to seed: the app creates its own starting data.' AS info;
