-- Execute no banco golden_website.
-- Use uma role administradora autorizada para ajustar atributos das três roles
-- dedicadas e o owner do banco para os GRANT/REVOKE abaixo. Não altera outros bancos.

ALTER ROLE website_migrator
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
ALTER ROLE website_web
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
ALTER ROLE website_worker
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;

REVOKE ALL ON DATABASE golden_website FROM PUBLIC;
REVOKE ALL ON DATABASE golden_website FROM website_migrator, website_web, website_worker;
GRANT CONNECT ON DATABASE golden_website TO website_migrator, website_web, website_worker;

REVOKE ALL ON SCHEMA public FROM PUBLIC, website_web, website_worker;
GRANT USAGE ON SCHEMA public TO website_migrator, website_web, website_worker;
GRANT CREATE ON SCHEMA public TO website_migrator;
