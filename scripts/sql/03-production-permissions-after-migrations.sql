-- Execute conectado ao banco golden_website como website_migrator, após
-- prisma migrate deploy concluir. website_migrator é owner dos objetos criados.

REVOKE ALL ON TABLE public.contact_requests
  FROM PUBLIC, website_web, website_worker;
REVOKE SELECT (id, name, whatsapp, email, subject, message, source, service, status, created_at, updated_at),
       INSERT (name, whatsapp, email, subject, message, source, service, status, created_at, updated_at),
       UPDATE (id, name, whatsapp, email, subject, message, source, service, status, created_at, updated_at)
  ON TABLE public.contact_requests
  FROM PUBLIC, website_web, website_worker;

GRANT INSERT (name, whatsapp, email, subject, message, source, service)
  ON TABLE public.contact_requests TO website_web;
GRANT SELECT (id)
  ON TABLE public.contact_requests TO website_web;

REVOKE ALL ON TABLE public._prisma_migrations
  FROM PUBLIC, website_web, website_worker;
