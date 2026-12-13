-- mFilterIt ABM Agent: MySQL schema (MySQL 8 / MariaDB 10.6+)
--
-- You do NOT have to run this: the app creates every table itself on first start
-- (CREATE TABLE IF NOT EXISTS, see app/src/server/mysqlStore.ts, jobQueue.ts, activityLog.ts).
-- It is here so a DBA can create the tables up front or review the layout.
--   mysql -u abm_user -p abm_agent < database/01_schema.sql
--
-- Layout: one table per app entity, named abm_*. Each entity table stores the full record as JSON
-- in `data`, with `campaign_id` pulled out and indexed. New entity tables (abm_<collection>) are
-- created automatically the first time the app saves that kind of record, and are listed in
-- abm_collections. Nothing is ever dropped or truncated by the app.

-- Migration log
CREATE TABLE IF NOT EXISTS `abm_schema_migrations` (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(191) NOT NULL,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Which table holds which app collection
CREATE TABLE IF NOT EXISTS `abm_collections` (
  collection VARCHAR(191) NOT NULL PRIMARY KEY,
  table_name VARCHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_table (table_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO `abm_schema_migrations` (name) VALUES ('001_registry_and_migrations');

-- Background job queue (claimed with SELECT ... FOR UPDATE SKIP LOCKED)
CREATE TABLE IF NOT EXISTS `abm_jobs` (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  kind VARCHAR(64) NOT NULL,
  ref_id VARCHAR(191) NOT NULL,
  payload LONGTEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'queued',
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3,
  run_after DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  locked_at DATETIME(3) NULL,
  locked_by VARCHAR(40) NULL,
  last_error TEXT NULL,
  idempotency_key VARCHAR(191) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_idempotency (idempotency_key),
  KEY idx_due (status, run_after),
  KEY idx_ref (ref_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT IGNORE INTO abm_schema_migrations (name) VALUES ('create_table_abm_jobs');

-- Team activity log (who did what, when)
CREATE TABLE IF NOT EXISTS `abm_activity_log` (
  id BIGINT NOT NULL AUTO_INCREMENT,
  at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  user_email VARCHAR(255) NULL,
  role VARCHAR(32) NULL,
  action VARCHAR(255) NOT NULL,
  method VARCHAR(10) NULL,
  path VARCHAR(500) NULL,
  status INT NULL,
  ok TINYINT(1) NOT NULL DEFAULT 1,
  ip VARCHAR(64) NULL,
  details TEXT NULL,
  PRIMARY KEY (id),
  KEY idx_at (at),
  KEY idx_user (user_email, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Core entity tables (same shape as every other abm_<collection> table the app creates)
-- campaigns -> abm_campaigns
CREATE TABLE IF NOT EXISTS `abm_campaigns` (
  id VARCHAR(700) NOT NULL,
  data LONGTEXT NOT NULL,
  wrapped TINYINT(1) NOT NULL DEFAULT 0,
  campaign_id VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) = 'null' THEN NULL ELSE JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) END) STORED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id), KEY idx_campaign (campaign_id), CHECK (JSON_VALID(data))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- target_accounts -> abm_target_accounts
CREATE TABLE IF NOT EXISTS `abm_target_accounts` (
  id VARCHAR(700) NOT NULL,
  data LONGTEXT NOT NULL,
  wrapped TINYINT(1) NOT NULL DEFAULT 0,
  campaign_id VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) = 'null' THEN NULL ELSE JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) END) STORED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id), KEY idx_campaign (campaign_id), CHECK (JSON_VALID(data))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- abm_users -> abm_users (login accounts; passwords are stored hashed)
CREATE TABLE IF NOT EXISTS `abm_users` (
  id VARCHAR(700) NOT NULL,
  data LONGTEXT NOT NULL,
  wrapped TINYINT(1) NOT NULL DEFAULT 0,
  campaign_id VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) = 'null' THEN NULL ELSE JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) END) STORED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id), KEY idx_campaign (campaign_id), CHECK (JSON_VALID(data))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- _abm_meta -> abm_meta (settings and version documents, incl. encrypted integration secrets)
CREATE TABLE IF NOT EXISTS `abm_meta` (
  id VARCHAR(700) NOT NULL,
  data LONGTEXT NOT NULL,
  wrapped TINYINT(1) NOT NULL DEFAULT 0,
  campaign_id VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) = 'null' THEN NULL ELSE JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) END) STORED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id), KEY idx_campaign (campaign_id), CHECK (JSON_VALID(data))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

INSERT IGNORE INTO `abm_collections` (collection, table_name) VALUES
  ('campaigns', 'abm_campaigns'),
  ('target_accounts', 'abm_target_accounts'),
  ('abm_users', 'abm_users'),
  ('_abm_meta', 'abm_meta');
INSERT IGNORE INTO `abm_schema_migrations` (name) VALUES
  ('create_table_abm_campaigns'), ('create_table_abm_target_accounts'),
  ('create_table_abm_users'), ('create_table_abm_meta');
