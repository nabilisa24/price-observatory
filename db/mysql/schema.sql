-- The Price Observatory — MySQL/MariaDB schema
-- Target: MySQL 8.0+ or MariaDB 10.4+ (tested on MariaDB 10.4.32)
--
-- Two layers live in `retail_price_intelligence`:
--   1. the PRD system-of-record tables (products, outlets, price_records,
--      price_predictions, price_anomalies, data_sources)
--   2. the read-optimised analytical tables used by FastAPI (items, premises,
--      obs_*, meta, ingested_months). They are materialised by
--      `db/mysql/load.py` and kept in sync with the SQLite store.
--
-- Apply with:  mysql -u root < db/mysql/schema.sql

CREATE DATABASE IF NOT EXISTS retail_price_intelligence
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE retail_price_intelligence;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version    VARCHAR(20) PRIMARY KEY,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------------
-- System of record (PRD s.9)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS data_sources (
  source_id    INT PRIMARY KEY,
  source_name  VARCHAR(255) NOT NULL,
  dataset_name VARCHAR(255) NOT NULL,
  source_url   VARCHAR(512) NOT NULL,
  last_updated DATE NULL,
  attribution  TEXT NOT NULL,
  license      VARCHAR(120) NULL,
  coverage     VARCHAR(120) NULL,
  description  TEXT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS products (
  product_id   INT PRIMARY KEY,
  product_code INT NOT NULL UNIQUE,
  product_name VARCHAR(255) NOT NULL,
  category     VARCHAR(120) NULL,
  unit         VARCHAR(64) NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS outlets (
  outlet_id    INT PRIMARY KEY,
  outlet_code  INT NOT NULL UNIQUE,
  outlet_name  VARCHAR(255) NULL,
  state        VARCHAR(64) NULL,
  district     VARCHAR(120) NULL,
  address      VARCHAR(512) NULL,
  premise_type VARCHAR(80) NULL,
  latitude     DECIMAL(9, 6) NULL,
  longitude    DECIMAL(9, 6) NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_outlets_state (state)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS price_records (
  record_id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  product_id       INT NOT NULL,
  outlet_id        INT NOT NULL,
  observation_date DATE NOT NULL,
  price            DECIMAL(10, 2) NOT NULL,
  source_id        INT NOT NULL DEFAULT 1,
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_price_observation (product_id, outlet_id, observation_date, price),
  KEY idx_price_product_date (product_id, observation_date),
  KEY idx_price_date (observation_date),
  CONSTRAINT fk_price_product FOREIGN KEY (product_id) REFERENCES products (product_id),
  CONSTRAINT fk_price_outlet FOREIGN KEY (outlet_id) REFERENCES outlets (outlet_id),
  CONSTRAINT fk_price_source FOREIGN KEY (source_id) REFERENCES data_sources (source_id),
  CONSTRAINT chk_price_positive CHECK (price > 0)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS price_predictions (
  prediction_id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  product_id      INT NOT NULL,
  location        VARCHAR(64) NOT NULL,
  predicted_date  DATE NOT NULL,
  predicted_price DECIMAL(10, 4) NOT NULL,
  lower_interval  DECIMAL(10, 4) NULL,
  upper_interval  DECIMAL(10, 4) NULL,
  model_name      VARCHAR(80) NOT NULL,
  model_version   VARCHAR(32) NOT NULL,
  generated_at    DATETIME NOT NULL,
  CONSTRAINT fk_prediction_product FOREIGN KEY (product_id) REFERENCES products (product_id),
  KEY idx_prediction_product_date (product_id, predicted_date)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS price_anomalies (
  anomaly_id       BIGINT AUTO_INCREMENT PRIMARY KEY,
  record_id        BIGINT NOT NULL,
  anomaly_score    DOUBLE NOT NULL,
  detection_method VARCHAR(40) NOT NULL,
  status           VARCHAR(24) NOT NULL DEFAULT 'potential',
  detected_at      DATETIME NOT NULL,
  CONSTRAINT fk_anomaly_record FOREIGN KEY (record_id) REFERENCES price_records (record_id),
  KEY idx_anomaly_score (anomaly_score),
  KEY idx_anomaly_method (detection_method)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------------
-- Read model used by FastAPI (same columns as the SQLite store)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS items (
  item_code     INT PRIMARY KEY,
  item          VARCHAR(255) NOT NULL,
  unit          VARCHAR(64) NULL,
  item_group    VARCHAR(120) NULL,
  item_category VARCHAR(120) NULL,
  CONSTRAINT fk_items_product FOREIGN KEY (item_code) REFERENCES products (product_id)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS premises (
  premise_code INT PRIMARY KEY,
  premise      VARCHAR(255) NULL,
  address      VARCHAR(512) NULL,
  premise_type VARCHAR(80) NULL,
  state        VARCHAR(64) NULL,
  district     VARCHAR(120) NULL,
  CONSTRAINT fk_premises_outlet FOREIGN KEY (premise_code) REFERENCES outlets (outlet_id)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS obs_monthly (
  item_code  INT NOT NULL,
  state      VARCHAR(64) NOT NULL,
  month      CHAR(7) NOT NULL,
  avg_price  DOUBLE NOT NULL,
  min_price  DOUBLE NOT NULL,
  max_price  DOUBLE NOT NULL,
  n_obs      INT NOT NULL,
  n_premises INT NOT NULL,
  PRIMARY KEY (item_code, state, month),
  KEY idx_monthly_state_month (state, month),
  CONSTRAINT fk_monthly_item FOREIGN KEY (item_code) REFERENCES items (item_code)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS obs_monthly_national (
  item_code  INT NOT NULL,
  month      CHAR(7) NOT NULL,
  avg_price  DOUBLE NOT NULL,
  min_price  DOUBLE NOT NULL,
  max_price  DOUBLE NOT NULL,
  n_obs      INT NOT NULL,
  n_premises INT NOT NULL,
  PRIMARY KEY (item_code, month),
  KEY idx_national_month (month),
  CONSTRAINT fk_national_item FOREIGN KEY (item_code) REFERENCES items (item_code)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS obs_daily (
  item_code INT NOT NULL,
  date      VARCHAR(10) NOT NULL,
  avg_price DOUBLE NOT NULL,
  n_obs     INT NOT NULL,
  PRIMARY KEY (item_code, date),
  CONSTRAINT fk_daily_item FOREIGN KEY (item_code) REFERENCES items (item_code)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS obs_recent (
  date         VARCHAR(10) NOT NULL,
  premise_code INT NOT NULL,
  item_code    INT NOT NULL,
  price        DOUBLE NOT NULL,
  UNIQUE KEY uq_recent (date, premise_code, item_code),
  KEY idx_recent_item_date (item_code, date),
  KEY idx_recent_date (date),
  CONSTRAINT fk_recent_item FOREIGN KEY (item_code) REFERENCES items (item_code),
  CONSTRAINT fk_recent_premise FOREIGN KEY (premise_code) REFERENCES premises (premise_code),
  CONSTRAINT chk_recent_price CHECK (price > 0)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS `meta` (
  `key` VARCHAR(64) PRIMARY KEY,
  `value` TEXT NULL
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS ingested_months (
  month        CHAR(7) PRIMARY KEY,
  row_count    INT NULL,
  duplicates   INT NULL,
  processed_at VARCHAR(32) NULL
) ENGINE = InnoDB;

INSERT IGNORE INTO schema_migrations (version) VALUES ('001_init');
