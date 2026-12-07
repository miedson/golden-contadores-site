import "dotenv/config";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { getPrismaClient } from "../../database/prisma";
import { createContactRequest } from "./contact-request";

const adminUrl = process.env.TEST_DATABASE_ADMIN_URL;
if (!adminUrl) {
  throw new Error("TEST_DATABASE_ADMIN_URL é necessária para os testes locais de persistência.");
}

const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl }) });
const createdIds: string[] = [];

after(async () => {
  if (createdIds.length) {
    await admin.contactRequest.deleteMany({ where: { id: { in: createdIds } } });
  }
  await Promise.all([admin.$disconnect(), getPrismaClient().$disconnect()]);
});

test("persists only normalized fields and reconnects after disconnect", async () => {
  const input = {
    name: "João de Teste",
    whatsapp: "(98) 98123-4567",
    email: "  JOAO@example.test  ",
    reasonId: "service:tax-analysis",
    serviceId: "tax-analysis",
    notes: "  Mensagem sintética de teste.  ",
    origin: "solution"
  };

  const first = await createContactRequest(input);
  createdIds.push(first.id);
  assert.match(first.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.deepEqual(Object.keys(first), ["id"]);

  const stored = await admin.contactRequest.findUnique({ where: { id: first.id } });
  assert.ok(stored);
  assert.equal(stored.name, "João de Teste");
  assert.equal(stored.whatsapp, "+5598981234567");
  assert.equal(stored.email, "joao@example.test");
  assert.equal(stored.subject, "Análise Fiscal");
  assert.equal(stored.message, "Mensagem sintética de teste.");
  assert.equal(stored.service, "tax-analysis");
  assert.equal(stored.status, "NEW");
  assert.ok(stored.createdAt instanceof Date);
  assert.ok(stored.updatedAt instanceof Date);

  await getPrismaClient().$disconnect();
  const second = await createContactRequest({
    ...input,
    name: "Maria de Teste",
    email: "",
    reasonId: "topic:other",
    serviceId: undefined,
    notes: "",
    origin: "header"
  });
  createdIds.push(second.id);

  const afterReconnect = await admin.contactRequest.findUnique({ where: { id: second.id } });
  assert.ok(afterReconnect);
  assert.equal(afterReconnect.email, null);
  assert.equal(afterReconnect.message, null);
  assert.equal(afterReconnect.service, null);
  assert.equal(afterReconnect.subject, "Outros assuntos");
});

test("PostgreSQL enforces contact constraints independently of Zod", async () => {
  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('A', '+5598981234567', NULL, 'Assunto', NULL, 'header', NULL)
  `);

  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('Contato Sintetico', '+5508981234567', NULL, 'Assunto', NULL, 'header', NULL)
  `);

  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('Contato Sintetico', '+5598981234567', '', 'Assunto', NULL, 'header', NULL)
  `);

  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('Contato Sintetico', '+5598981234567', NULL, '', NULL, 'header', NULL)
  `);

  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('Contato Sintetico', '+5598981234567', NULL, 'Assunto', '', 'header', NULL)
  `);
});
