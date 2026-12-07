#!/bin/sh
set -eu

: "${LOCAL_WEBSITE_MIGRATOR_PASSWORD:?Set a local-only migrator password}"
: "${LOCAL_WEBSITE_WEB_PASSWORD:?Set a local-only web password}"
: "${LOCAL_WEBSITE_WORKER_PASSWORD:?Set a local-only worker password}"

psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv migrator_password LOCAL_WEBSITE_MIGRATOR_PASSWORD
\getenv web_password LOCAL_WEBSITE_WEB_PASSWORD
\getenv worker_password LOCAL_WEBSITE_WORKER_PASSWORD

CREATE ROLE website_migrator LOGIN PASSWORD :'migrator_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE website_web LOGIN PASSWORD :'web_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE website_worker LOGIN PASSWORD :'worker_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;

CREATE DATABASE golden_website_shadow OWNER website_migrator;

REVOKE ALL ON DATABASE golden_website_local FROM PUBLIC;
GRANT CONNECT ON DATABASE golden_website_local TO website_migrator, website_web;
REVOKE ALL ON DATABASE golden_website_local FROM website_worker;

REVOKE ALL ON SCHEMA public FROM PUBLIC, website_web, website_worker;
GRANT USAGE ON SCHEMA public TO website_web, website_migrator;
GRANT CREATE ON SCHEMA public TO website_migrator;
SQL

psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'SQL'
REVOKE ALL ON DATABASE golden_website_shadow FROM PUBLIC;
GRANT CONNECT ON DATABASE golden_website_shadow TO website_migrator;
SQL

psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname golden_website_shadow <<'SQL'
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO website_migrator;
SQL
