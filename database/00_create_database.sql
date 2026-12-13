-- Run once as the MySQL root user:  mysql -u root -p < database/00_create_database.sql
-- Change the password, then put the same values in app/.env (MYSQL_USER / MYSQL_PASSWORD / MYSQL_DATABASE).
CREATE DATABASE IF NOT EXISTS abm_agent CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'abm_user'@'localhost' IDENTIFIED BY 'change-me';
CREATE USER IF NOT EXISTS 'abm_user'@'%'         IDENTIFIED BY 'change-me';
GRANT ALL PRIVILEGES ON abm_agent.* TO 'abm_user'@'localhost';
GRANT ALL PRIVILEGES ON abm_agent.* TO 'abm_user'@'%';
FLUSH PRIVILEGES;
