# Golden Contadores Site

Projeto Next.js institucional da Golden Contadores.

## Arquitetura

- A interface usa Next.js App Router e React, com Server Components por padrão e Client Components apenas para interações de navegador.
- A home é pré-renderizada. A rota dinâmica `/api/reviews` lê o snapshot temporário no PostgreSQL e devolve somente dados públicos com `Cache-Control: private, no-store`; o navegador busca as avaliações quando a seção entra em tela.
- A integração existente continua usando Google Business Profile API para o estabelecimento próprio e a mesma finalidade institucional. O owner decidiu trocar o snapshot JSON por PostgreSQL e mover a sincronização ao worker; essa alteração não representa autorização adicional do Google e a ressalva contratual permanece em [docs/google-reviews.md](docs/google-reviews.md).
- O backend segue um monólito modular: Next.js usa PostgreSQL via Prisma e Zod; um worker Node.js independente consome tarefas PostgreSQL com `LISTEN/NOTIFY` como sinal e polling de segurança.
- `ContactRequest` e a tarefa `CONTACT_NOTIFICATION` são gravados na mesma transação outbox, incluindo `pg_notify`. A fila PostgreSQL é a fonte de verdade; o worker não usa Route Handlers ou runtime Next.js.
- Brevo é o provedor principal de e-mail e Resend o fallback controlado. A entrega é executada exclusivamente pelo worker e as cotas ficam em PostgreSQL.
- O worker também executa a sincronização recorrente das avaliações: uma página, até 24 reviews ordenados por `updateTime desc`, frequência padrão de 24 horas, retries limitados a cinco por ciclo e sem chamadas por visitante. A rotina real fica desabilitada por padrão.
- O formulário está integrado a `POST /api/contact`, com validação server-side, idempotência, Turnstile e rate limit PostgreSQL. A captação pública continua bloqueada por `CONTACT_FORM_ENABLED=false`, `CONTACT_NOTIFICATION_CHANNEL_CONFIGURED=false` e aprovação de privacidade desligada no código. Não adicionar Redis, RabbitMQ, Kafka, BullMQ, Fastify, integração Zappy ou Instagram.
- Mantenha os lockfiles do pnpm. Prefira recursos nativos e dependências mínimas; bibliotecas de script usadas somente localmente ficam em dependências de desenvolvimento.
- A instalação pnpm bloqueia dependências exóticas transitivas, exige um dia de maturidade para novas versões e rejeita queda no nível de confiança de publicação. Builds e cópias limpas usam `pnpm install --frozen-lockfile`.
- Screenshots, métricas, traces e relatórios gerados ficam sob `artifacts/`, ignorado pelo Git.

## Uso

```bash
pnpm install
pnpm dev
```

## Scripts

```bash
pnpm dev
pnpm build
pnpm start
pnpm lint
pnpm typecheck
pnpm typecheck:worker
pnpm db:generate
pnpm db:migrate:dev
pnpm db:migrate:deploy
pnpm db:migrate:status
pnpm test:contacts:validation
pnpm test:contacts:http
pnpm test:contacts:integration
pnpm test:contacts:rate-limit
pnpm test:database:permissions
pnpm test:jobs:unit
pnpm test:google:unit
pnpm test:google:integration
```

Arquitetura, implantação, permissões e operação do worker estão em [docs/worker.md](docs/worker.md). O contrato e a operação do formulário estão em [docs/contact-intake.md](docs/contact-intake.md).

## Node.js

O projeto fixa Node.js `24.23.0` em `.nvmrc` e usa a imagem oficial `node:24.23.0-alpine3.24`. O campo `engines` aceita somente a linha 24 a partir desse patch. O build atualiza os pacotes Alpine disponíveis e instala somente `libc6-compat` e OpenSSL além do necessário à aplicação. Node 22 também funciona com Prisma 7, mas tem menos suporte restante; Node 24 LTS tem suporte previsto até abril de 2028. A versão 26 não foi escolhida para esta implementação porque Next e Prisma já são compatíveis com Node 24 e a linha 24 tem maior tempo de adoção acumulado.

Prisma 8 ainda está em release candidate; esta etapa fixa a linha estável Prisma ORM 7.10.1. O Prisma 7 para PostgreSQL usa o adapter oficial `@prisma/adapter-pg` com o driver `pg`.

Em 8 de dezembro de 2026, `v24.23.0` continua sendo o release LTS mais recente da linha 24, publicado em 30 de novembro e não marcado como security release na [lista oficial](https://nodejs.org/dist/index.json). O [aviso oficial de segurança](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) agenda correções HIGH para 9 de dezembro ou logo depois; o patch corrigido ainda não está disponível. Atualize todas as imagens afetadas assim que a versão oficial for publicada. Consulte também [docs/contact-intake.md](docs/contact-intake.md), o [calendário de suporte do Node.js](https://nodejs.org/en/about/previous-releases) e o [status do Prisma](https://www.prisma.io/docs/orm/release-status).

## PostgreSQL, Prisma e contatos

O banco PostgreSQL de produção `golden_website` e as roles `website_migrator`, `website_web` e `website_worker` já existem. Esta configuração não cria nem altera o banco de produção. Staging deve ser provisionado separadamente pelo responsável pela infraestrutura, com banco e roles próprios, como `golden_website_staging` e `website_*_staging`; não reutilize credenciais nem dados de produção. Desenvolvimento usa o serviço descartável `golden-contadores-postgres-development` do perfil `development`, com dados sintéticos.

As variáveis ficam separadas por processo:

- `SITE_URL`: origem HTTPS canônica; usada no build para metadados e no runtime para validar `Origin`. A indexação é derivada do host oficial e do modo de produção.
- `DATABASE_URL`: role `website_web`, fornecida somente ao Next.js em runtime.
- `MIGRATION_DATABASE_URL`: role `website_migrator`, fornecida somente ao comando/serviço de migrations.
- `SHADOW_DATABASE_URL`: banco local separado usado somente por `prisma migrate dev`; a role migrator não recebe `CREATEDB`.
- `WORKER_DATABASE_URL`: exclusiva de `golden-contadores-worker`; use conexão PostgreSQL direta ou pooler que preserve sessão para LISTEN.
- `POSTGRES_PRIVATE_NETWORK`: nome da rede Docker privada compartilhada com o PostgreSQL existente.
- `TEST_DATABASE_ADMIN_URL`, `TEST_MIGRATION_DATABASE_URL` e `TEST_WORKER_DATABASE_URL`: somente para testes locais isolados; nunca configurar no Coolify.
- `CONTACT_*`: somente o website. As origens autorizadas são derivadas de `SITE_URL`; o alias `www` é aceito apenas para o domínio oficial atual.
- Credenciais `EMAIL_*`, `BREVO_*`, `RESEND_*` e `GOOGLE_*`: pertencem somente ao worker. Os parâmetros de fila, cotas e sincronização são políticas internas. Envio e sync Google permanecem desativados por flags operacionais até aprovação; veja [docs/email-delivery.md](docs/email-delivery.md) e [docs/google-reviews.md](docs/google-reviews.md).

Nenhuma URL de conexão é `NEXT_PUBLIC_*`, argumento de build ou valor escrito na imagem. A imagem web recebe somente `DATABASE_URL` no ambiente de execução. O endpoint de contatos está implementado, mas a coleta pública permanece fechada até que o handler operacional e a aprovação de privacidade estejam prontos.

O modelo `contact_requests` guarda nome (até 120 caracteres), WhatsApp brasileiro em formato E.164, e-mail opcional (até 160), assunto do catálogo, mensagem opcional (até 600), origem, serviço opcional, estado e timestamps `timestamptz`. O identificador é UUID v4 gerado por PostgreSQL. Há constraints de formato e campos não vazios na migration, sem índice além da chave primária. Os estados iniciais são `new`, `in_progress` e `closed`. A nova migration adiciona `contact_request_submissions` para idempotência por sete dias e `contact_rate_limit_buckets` para proteção distribuída contra abuso; veja [docs/contact-intake.md](docs/contact-intake.md).

A tabela `jobs` guarda tarefas persistentes; tarefas de contato referenciam `contact_requests` por FK e `GOOGLE_REVIEWS_SYNC` usa um payload estrito sem contato. Tentativas são representadas por `PENDING` com `run_at` futuro; `PROCESSING` possui lease; `COMPLETED` e `FAILED` são terminais. O worker mantém concorrência global padrão de três tarefas, prioriza apenas o único job Google pendente e preserva vagas para notificações. A política, a operação outbox, LISTEN/NOTIFY e recuperação estão em [docs/worker.md](docs/worker.md).

### Desenvolvimento local

1. Copie `.env.development.example` para `.env` e substitua os placeholders por senhas sintéticas locais distintas. Não reutilize credenciais de staging ou produção. Para integrações, copie também as URLs sintéticas de `.env.test.example` para o mesmo `.env` quando executar os testes de banco.
2. Crie a rede privada local `golden-postgres-private` se ela ainda não existir.
3. Inicie o PostgreSQL de desenvolvimento, ligado ao loopback e à rede privada:

   ```bash
   docker compose --profile development up -d golden-contadores-postgres-development
   ```

4. Aplique migrations locais e gere o client:

   ```bash
   pnpm db:migrate:deploy
   pnpm db:generate
   ```

5. Execute as validações direcionadas:

   ```bash
   pnpm test:config
   pnpm test:contacts:validation
   pnpm test:contacts:integration
   pnpm test:jobs:unit
   pnpm test:jobs:integration
   pnpm test:worker:integration
   pnpm test:database:permissions
   pnpm test:google:unit
   pnpm test:google:integration
   ```

Os testes de integração validam que todas as URLs de banco apontem para loopback e para o banco local dedicado antes de conectar. `DATABASE_URL` durante esses testes deve usar a role local `website_web`; `TEST_DATABASE_ADMIN_URL`, `TEST_MIGRATION_DATABASE_URL` e `TEST_WORKER_DATABASE_URL` usam roles sintéticas separadas. As chamadas de teste Google usam `fetch` simulado e não chamam o Google real. Para criar migrations futuras em desenvolvimento, use `pnpm db:migrate:dev --name nome_da_mudanca`; o `SHADOW_DATABASE_URL` deve apontar ao banco local separado. Não use `db push` para implantação.

Para parar o banco local sem remover dados:

```bash
docker compose --profile development stop golden-contadores-postgres-development
```

### Permissões PostgreSQL

Os scripts em `scripts/sql/` documentam a sequência de inspeção e privilégios para a base de produção existente. Revise os resultados de `01-production-permissions-before.sql` antes de qualquer ajuste. `02-production-permissions-structure.sql` deve ser executado por um administrador autorizado para atributos das roles e pelo owner/admin do banco para ACLs estruturais. Após `prisma migrate deploy`, execute `03-production-permissions-after-migrations.sql` conectado como `website_migrator`, owner dos objetos criados. Use `04-production-permissions-after-check.sql` e `05-production-isolation-audit.sql` para conferir o resultado. O último script mostra `CONNECT` efetivo no cluster e audita schema, tabelas e sequences do banco da sessão; execute sua auditoria de objetos em cada outro banco que as roles consigam acessar.

O processo web recebe `CONNECT`, `USAGE` no schema, permissões de inserção por coluna em `contact_requests` e `jobs` e leitura somente das colunas públicas de `google_reviews_snapshots`. Não lê `contact_requests`, não altera snapshots, não consulta schedules e não administra jobs; um trigger impede que crie jobs Google. O worker recebe `CONNECT`, `USAGE`, leitura/atualização operacional de `jobs`, pode inserir somente `GOOGLE_REVIEWS_SYNC`, administrar snapshot temporário e schedule e mantém os privilégios existentes de e-mail. Não lê campos desnecessários de contatos, tabelas de proteção contra abuso ou `_prisma_migrations`, não exclui jobs e não administra schema/roles. Nenhum runtime recebe `CREATE` ou acesso administrativo. Não há `ALTER DEFAULT PRIVILEGES` amplo.

Os scripts SQL não foram executados na infraestrutura real. PostgreSQL não possui privilégio de negação: `REVOKE` direto de uma role não elimina acesso herdado de `PUBLIC` ou de outra role. `CONNECT` efetivo em outro banco indica que uma conexão pode ser tentada; a consulta de schema/objetos desse banco determina se há acesso a dados. Uma correção pode exigir revogar `PUBLIC CONNECT` e conceder `CONNECT` explicitamente às roles daquele projeto, além de revisar privilégios de objetos. Isso pode afetar serviços existentes e requer aprovação dos respectivos responsáveis; não aplique revogações em lote.

### Implantação Coolify

- Mantenha o PostgreSQL em rede privada e use o hostname/porta internos da instância existente. Não publique uma porta PostgreSQL e não adicione outro banco ao Compose de produção.
- Configure `DATABASE_URL` apenas no ambiente do serviço web, com a role `website_web` e banco adequado ao ambiente.
- Para produção, configure `MIGRATION_DATABASE_URL` somente em um serviço/job Coolify separado construído com o target `migrations`. Execute uma vez `node ./node_modules/prisma/build/index.js migrate deploy --config ./prisma.config.ts` e encerre o container. No Compose, o equivalente é `docker compose --profile migrations run --build --rm golden-contadores-migrations`.
- Antes da execução, confira a migration e aplique os scripts SQL estruturais aprovados; após sucesso, aplique o script SQL de acesso às colunas de contato/tarefa e confira permissões. Depois implante o site e, por último, o worker. O web nunca executa migrations na inicialização.
- Não configure `MIGRATION_DATABASE_URL`, `SHADOW_DATABASE_URL`, `WORKER_DATABASE_URL` nem as variáveis `TEST_*` no serviço web. O job de migrations não precisa das credenciais do web ou do worker.
- Os argumentos de build continuam limitados a opções públicas do site. Build e pré-renderização não abrem conexão com PostgreSQL. A imagem standalone copia os arquivos rastreados pelo Next e o client gerado; os runtimes do site e do worker removem npm/Corepack e não incluem ferramentas de build.
- O healthcheck atual solicita `/`, que valida a disponibilidade HTTP do site institucional e não consulta PostgreSQL. Uma falha do banco não deve reiniciar o site. Ainda não há endpoint público de readiness; readiness de funcionalidades com banco deve permanecer separada e sem expor detalhes internos.

### Retenção e backups do snapshot Google

`google_reviews_snapshots` é uma tabela PostgreSQL `UNLOGGED`, de uma linha por estabelecimento, com `expires_at` em 29 dias. O conteúdo não é enviado pelo WAL nem replicado a standby; após recuperação por crash o cache pode ser esvaziado e será reconstruído pelo worker. Isso é intencional: o snapshot é cache, não dado operacional durável. `google_reviews_schedules`, jobs, contatos, entregas e cotas ficam em tabelas normais e continuam cobertos pelos backups.

Backups lógicos devem excluir somente os dados temporários da tabela e manter seu schema: `pg_dump --exclude-table-data=public.google_reviews_snapshots ...`. Não exclua `jobs`, `contact_requests`, entregas, tentativas, cotas ou schedule. Backups físicos podem conter páginas atuais da tabela conforme a solução de backup; a Etapa 08D deve confirmar retenção e expiração com margem abaixo do limite aplicável, inclusive para WAL arquivado, réplicas e snapshots de disco. A configuração de backup de produção não existe neste repositório e não foi inspecionada nem alterada; não habilite a rotina em produção até que o responsável confirme as cópias e restaure um backup de teste para verificar que o cache não é reapresentado além do prazo. O endpoint nunca serve conteúdo após `expires_at`, mesmo que o worker esteja parado; limpeza física ocorre no worker a cada hora e após inicialização.

Não use `docker compose down --volumes` em ambiente real. Mantenha backup e restauração dos dados operacionais e ensaie a recuperação em staging isolado. A estratégia temporária do cache não reduz nem substitui a retenção dos demais dados PostgreSQL.

### Privacidade antes de ativar o formulário

Antes de qualquer captação real, a Golden precisa revisar a política de privacidade, finalidade e base legal, prazo de retenção, procedimento para solicitações de titulares e controles de proteção contra abuso. Não localizei uma política pública no código/documentação deste repositório. Não registrar mensagens, nomes, e-mails ou telefones em logs operacionais. Nenhum prazo foi definido aqui. Consulte [docs/contact-intake.md](docs/contact-intake.md) para os dados técnicos e decisões pendentes.

## Reviews do Google

O owner escolheu preservar a integração existente com a Google Business Profile API v4 (`accounts.locations.reviews.list`), OAuth com o refresh token e scope `business.manage`, mesmo estabelecimento e mesma apresentação institucional. A investigação oficial anterior concluiu que as páginas consultadas não esclarecem explicitamente o uso público e a retenção neste cenário. Essa incerteza permanece documentada em [docs/google-reviews.md](docs/google-reviews.md); a mudança de arquivo para PostgreSQL não é autorização adicional e não muda a finalidade.

O worker faz a sincronização, por padrão a cada 24 horas, com no máximo 24 avaliações em uma página e ordenação `updateTime desc`. O cache atual é uma única linha PostgreSQL `UNLOGGED`, sanitizada com os campos da interface, substituída atomicamente após resposta completa válida, e expira em 29 dias, com margem abaixo do teto de 30 dias descrito na política consultada. Não há tabela por avaliação nem histórico. Jobs, próxima execução, tentativas e estado operacional persistem separadamente em PostgreSQL normal.

`GOOGLE_REVIEWS_SYNC_ENABLED=false` mantém a rotina desligada por padrão em desenvolvimento/teste. Não importe o JSON antigo automaticamente. Credenciais e refresh token existentes pertencem apenas ao worker; o site recebe somente `DATABASE_URL`, migrations somente `MIGRATION_DATABASE_URL`. O website não chama o Google durante requisições. `GET /api/reviews` lê apenas cache ainda válido e mantém `Cache-Control: private, no-store`; a seção carrega sob demanda e mantém o estado vazio se não houver cache válido ou PostgreSQL estiver indisponível. A apresentação visual aprovada não foi alterada. Consulte [docs/google-reviews.md](docs/google-reviews.md) para retenção, backups, transição, rollback e ressalva contratual.

## SEO

O projeto já sai com:

- metadados completos para Google e redes sociais
- `robots.txt` e `sitemap.xml`
- `manifest.webmanifest`
- dados estruturados `JSON-LD` para serviço contábil

`SITE_URL` é lida no build para canonical, Open Graph, sitemap e `X-Robots-Tag`, e no runtime para validar a origem do formulário. Para staging, configure a URL HTTPS própria do ambiente como argumento de build e variável de runtime:

```bash
SITE_URL=https://<dominio-de-staging>
```

O Compose envia essa única opção ao build e ao runtime. Se o serviço usar Dockerfile diretamente no Coolify, configure `SITE_URL` nos argumentos de build e no ambiente de runtime. Não use uma URL informada por request headers.

Somente `https://goldencontadores.com.br` em build de produção pode indexar. Outros domínios, HTTP e build de desenvolvimento recebem `noindex`, `X-Robots-Tag: noindex, nofollow`, `robots.txt` bloqueando e sitemap vazio. O alias `www` é normalizado para o canonical apex. A regra impede que staging seja indexado por uma flag configurada incorretamente.

Os indicadores permanecem visíveis em staging e ocultos no domínio oficial até que `INSTITUTIONAL_METRICS_CONFIRMED` seja alterada no código após confirmação institucional. O valor não é configuração cotidiana de deploy.

## Deploy com Coolify

Arquivos usados para deploy:

- `Dockerfile`
- `docker-compose.yaml`
- `.dockerignore`

O Compose mantém estes serviços:

- `golden-contadores-site`: aplicação Next.js
- `golden-contadores-migrations`: tarefa one-shot no perfil `migrations`
- `golden-contadores-worker`: processo Node.js no perfil `worker`, sem portas publicadas

O PostgreSQL existente continua externo ao Compose de produção. Não remova o volume Docker legado `google_reviews_data` durante a transição; ele não é montado pelo Compose novo e é mantido para rollback. O Compose tem somente o website e worker como serviços permanentes, além do serviço one-shot de migrations.

### Variáveis de produção no Coolify

Configure cada variável somente no serviço indicado. Valores vazios só são aceitos enquanto a funcionalidade opcional correspondente permanecer desativada.

| Variável | Finalidade | Obrigatoriedade / padrão | Serviço Coolify | Segredo? | Dev/teste |
| --- | --- | --- | --- | --- | --- |
| `SITE_URL` | Canonical, metadados, sitemap e validação de `Origin` | Obrigatória; origem HTTPS do ambiente | Website: build e runtime | Não | Sim; localhost em desenvolvimento e origem sintética nos testes |
| `DATABASE_URL` | Conexão Prisma com role `website_web` | Obrigatória | Website: runtime | Sim | Sim; banco local descartável |
| `CONTACT_FORM_ENABLED` | Controle independente de ativação da captação pública | `false` | Website: runtime | Não | Sim; manter `false` |
| `CONTACT_NOTIFICATION_CHANNEL_CONFIGURED` | Confirmação operacional cross-service do canal do worker | `false`; mudar somente após conferir o worker | Website: runtime | Não | Sim; manter `false` |
| `CONTACT_TURNSTILE_SITE_KEY` | Chave pública do widget | Necessária somente quando o formulário estiver habilitado | Website: runtime | Não | Sim; vazia ou chave sintética de teste |
| `CONTACT_TURNSTILE_SECRET_KEY` | Verificação server-side do Turnstile | Necessária somente quando o formulário estiver habilitado | Website: runtime | Sim | Sim; vazia ou chave sintética de teste |
| `CONTACT_RATE_LIMIT_SECRET` | HMAC dos identificadores de rate limit | Necessária somente quando o formulário estiver habilitado | Website: runtime | Sim | Sim; valor sintético independente |
| `CONTACT_IDEMPOTENCY_SECRET` | HMAC das chaves de idempotência | Necessária somente quando o formulário estiver habilitado | Website: runtime | Sim | Sim; valor sintético independente |
| `WORKER_DATABASE_URL` | Conexão PostgreSQL do worker, role `website_worker` | Obrigatória | Worker: runtime | Sim | Sim; banco local descartável |
| `EMAIL_NOTIFICATIONS_ENABLED` | Controle operacional independente de envio | `false` | Worker: runtime | Não | Sim; manter `false` |
| `EMAIL_NOTIFICATION_TO` | Destinatários internos aprovados | Necessária somente quando o envio estiver habilitado | Worker: runtime | Não; endereço operacional privado | Sim; vazio ou sintético |
| `EMAIL_FROM_ADDRESS` | Remetente verificado | Necessária somente quando o envio estiver habilitado | Worker: runtime | Não | Sim; vazio ou sintético |
| `BREVO_API_KEY` | Credencial do provedor primário | Opcional com envio desligado; necessária para usar Brevo | Worker: runtime | Sim | Sim; não usar credencial real |
| `RESEND_API_KEY` | Credencial do fallback controlado | Opcional com envio desligado; necessária para usar Resend | Worker: runtime | Sim | Sim; não usar credencial real |
| `GOOGLE_REVIEWS_SYNC_ENABLED` | Controle operacional independente de sincronização | `false` | Worker: runtime | Não | Sim; manter `false` |
| `GOOGLE_BUSINESS_LOCATION_NAME` | Resource name da localização `accounts/{account}/locations/{location}` | Necessária somente quando o sync estiver autorizado e habilitado | Worker: runtime | Não | Sim; vazio ou sintético |
| `GOOGLE_BUSINESS_CLIENT_ID` | Identificador OAuth da integração | Necessário somente quando o sync estiver habilitado | Worker: runtime | Não; identificador | Sim; não usar credencial real |
| `GOOGLE_BUSINESS_CLIENT_SECRET` | Segredo OAuth | Necessário somente quando o sync estiver habilitado | Worker: runtime | Sim | Sim; não usar credencial real |
| `GOOGLE_BUSINESS_REFRESH_TOKEN` | Refresh token OAuth | Necessário somente quando o sync estiver habilitado | Worker: runtime | Sim | Sim; não usar credencial real |
| `MIGRATION_DATABASE_URL` | Conexão Prisma com role `website_migrator` | Obrigatória somente durante uma migration | Migrations: one-shot | Sim | Sim; banco local descartável |
| `POSTGRES_PRIVATE_NETWORK` | Nome da rede Docker externa do PostgreSQL | `golden-postgres-private` | Compose; não é variável de aplicação | Não | Sim; rede local correspondente |

`CONTACT_IDEMPOTENCY_PREVIOUS_SECRET` é uma variável secreta opcional, exclusiva de uma rotação planejada de até sete dias; não a cadastre no Coolify no uso cotidiano. `SITE_PORT` é uma opção local do Compose e não pertence ao Coolify. Não repasse segredos entre website, worker e migrations.

Na Etapa 08D, retire `CONTACT_IDEMPOTENCY_PREVIOUS_SECRET` do Coolify quando não houver rotação ativa; durante a janela planejada, preserve-a até que as chaves antigas tenham expirado.

Na Etapa 08D, remova do Coolify as variáveis legadas abaixo se ainda estiverem cadastradas. `NEXT_PUBLIC_SITE_URL` é substituída por `SITE_URL`; `GOOGLE_BUSINESS_ACCOUNT_ID`, `GOOGLE_BUSINESS_ACCOUNT_NAME` e `GOOGLE_BUSINESS_LOCATION_ID` são substituídas pelo resource name completo em `GOOGLE_BUSINESS_LOCATION_NAME`. Controles de worker, quotas e política agora são constantes internas. As variáveis locais e de teste ficam nos exemplos próprios e nunca devem ir para o Coolify:

```text
SITE_STAGE
SITE_INDEXING_ENABLED
INSTITUTIONAL_METRICS_CONFIRMED
CONTACT_ALLOWED_ORIGINS
WORKER_CONCURRENCY
WORKER_POLL_INTERVAL_MS
WORKER_LEASE_DURATION_MS
WORKER_LEASE_RENEW_INTERVAL_MS
WORKER_MAX_ATTEMPTS
WORKER_RETRY_BASE_DELAY_MS
WORKER_RETRY_MAX_DELAY_MS
WORKER_SHUTDOWN_TIMEOUT_MS
BREVO_DAILY_LIMIT
RESEND_DAILY_LIMIT
RESEND_MONTHLY_LIMIT
EMAIL_QUOTA_MARGIN_PERCENT
EMAIL_PROVIDER_TIMEOUT_MS
EMAIL_CIRCUIT_FAILURE_THRESHOLD
EMAIL_CIRCUIT_COOLDOWN_MS
EMAIL_FROM_NAME
GOOGLE_REVIEWS_SYNC_INTERVAL_HOURS
GOOGLE_PLACE_NAME
GOOGLE_REVIEWS_TARGET_COUNT
GOOGLE_BUSINESS_ACCOUNT_ID
GOOGLE_BUSINESS_ACCOUNT_NAME
GOOGLE_BUSINESS_LOCATION_ID
LOCAL_POSTGRES_PORT
LOCAL_POSTGRES_ADMIN_PASSWORD
LOCAL_WEBSITE_MIGRATOR_PASSWORD
LOCAL_WEBSITE_WEB_PASSWORD
LOCAL_WEBSITE_WORKER_PASSWORD
SHADOW_DATABASE_URL
TEST_DATABASE_ADMIN_URL
TEST_MIGRATION_DATABASE_URL
TEST_WORKER_DATABASE_URL
NEXT_PUBLIC_SITE_URL
```

O website recebe `SITE_URL` também no build e no runtime. `SITE_PORT` é uma opção do Compose para publicação local; Coolify pode manter sua configuração de porta no serviço.

```bash
SITE_URL=https://<dominio-de-staging>
SITE_PORT=3006
```

Configuração operacional do worker, com Google desligado por padrão:

```bash
GOOGLE_REVIEWS_SYNC_ENABLED=false
```

Quando habilitada pelo responsável operacional, configure `GOOGLE_BUSINESS_LOCATION_NAME` no formato `accounts/{id}/locations/{id}`, além de `GOOGLE_BUSINESS_CLIENT_ID`, `GOOGLE_BUSINESS_CLIENT_SECRET` e `GOOGLE_BUSINESS_REFRESH_TOKEN`, somente no worker. Frequência diária, nome institucional e limite de 24 avaliações são políticas internas. O sync agenda a primeira execução se não houver cache válido, respeita a frequência persistida e não repete períodos perdidos.

O formulário de contato não aceita solicitações enquanto os controles de ativação ou a aprovação de privacidade estiverem pendentes. Consulte [docs/contact-intake.md](docs/contact-intake.md) e [docs/email-delivery.md](docs/email-delivery.md) antes de qualquer configuração administrativa. Não inclua credenciais de provedores ou Google em variáveis `NEXT_PUBLIC_*`; segredo Google, Brevo e Resend são exclusivos do worker.

Para iniciar o worker depois da migration e das permissões:

```bash
docker compose --profile worker up -d --build golden-contadores-worker
```

O worker usa `WORKER_DATABASE_URL`, a flag `EMAIL_NOTIFICATIONS_ENABLED`, os endereços e credenciais de e-mail e a flag Google com o recurso e credenciais necessários. O site recebe apenas `DATABASE_URL` e seus próprios controles de contato; migrations recebem somente `MIGRATION_DATABASE_URL`. Consulte [docs/worker.md](docs/worker.md), [docs/email-delivery.md](docs/email-delivery.md) e [docs/google-reviews.md](docs/google-reviews.md) para diagnóstico, deploy, rollback e limitações.

### Refresh token expirado ou revogado

`invalid_grant` gera o evento sanitizado `google_reviews_credentials_invalid`, encerra o ciclo sem retries inúteis e programa cooldown de 24 horas. O log não inclui mensagem OAuth, body, token ou segredo. Um responsável que já tenha autorização para manter a integração pode verificar o estado do refresh token existente no Google Cloud Console, atualizar o secret `GOOGLE_BUSINESS_REFRESH_TOKEN` somente no worker e reiniciar/recriar esse serviço. A integração preserva o scope `https://www.googleapis.com/auth/business.manage`; esta etapa não gera nem lê tokens reais.

Se quiser subir manualmente:

```bash
docker compose up -d --build
```
