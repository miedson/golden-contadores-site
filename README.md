# Golden Contadores Site

Projeto Next.js institucional da Golden Contadores.

## Arquitetura

- A interface usa Next.js App Router e React, com Server Components por padrão e Client Components apenas para interações de navegador.
- A home é pré-renderizada. A rota dinâmica `/api/reviews` lê o snapshot local e devolve somente dados públicos com `Cache-Control: private, no-store`; o navegador busca as avaliações quando a seção entra em tela.
- O sincronizador Google continua separado da aplicação web e mantém o snapshot em arquivo compartilhado. A visita à página não chama a API do Google.
- O backend segue um monólito modular: Next.js usa PostgreSQL via Prisma e Zod; um worker Node.js independente consome tarefas PostgreSQL com `LISTEN/NOTIFY` como sinal e polling de segurança.
- `ContactRequest` e a tarefa `CONTACT_NOTIFICATION` são gravados na mesma transação outbox, incluindo `pg_notify`. A fila PostgreSQL é a fonte de verdade; o worker não usa Route Handlers ou runtime Next.js.
- Brevo será o provedor principal de e-mail e Resend o fallback controlado. Bancos, usuários, credenciais e migrações de staging e produção serão isolados.
- O formulário está integrado a `POST /api/contact`, com validação server-side, idempotência, Turnstile e rate limit PostgreSQL; a captação pública continua bloqueada pela flag `CONTACT_FORM_ENABLED=false`, pelo handler de notificação ausente e pela aprovação de privacidade desligada no código. Não adicionar Redis, RabbitMQ, Kafka, BullMQ, Fastify, integração Zappy ou Instagram.
- Mantenha os lockfiles do pnpm. Prefira recursos nativos e dependências mínimas; bibliotecas de script usadas somente localmente ficam em dependências de desenvolvimento.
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
pnpm reviews:ensure
pnpm reviews:sync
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
```

Arquitetura, implantação, permissões e operação do worker estão em [docs/worker.md](docs/worker.md). O contrato e a operação do formulário estão em [docs/contact-intake.md](docs/contact-intake.md).

## Node.js

O projeto fixa Node.js `24.23.0` em `.nvmrc` e usa a imagem oficial `node:24.23.0-alpine3.24`. O campo `engines` aceita somente a linha 24 a partir desse patch. O build atualiza os pacotes Alpine disponíveis e instala somente `libc6-compat` e OpenSSL além do necessário à aplicação. Node 22 também funciona com Prisma 7, mas tem menos suporte restante; Node 24 LTS tem suporte previsto até abril de 2028. A versão 26 não foi escolhida para esta implementação porque Next e Prisma já são compatíveis com Node 24 e a linha 24 tem maior tempo de adoção acumulado.

Prisma 8 ainda está em release candidate; esta etapa fixa a linha estável Prisma ORM 7.10.1. O Prisma 7 para PostgreSQL usa o adapter oficial `@prisma/adapter-pg` com o driver `pg`.

Em 7 de dezembro de 2026, `v24.23.0` era o release LTS atual, publicado em 30 de novembro e não marcado como security release na lista oficial. O aviso oficial agenda correções HIGH para 9 de dezembro ou logo depois; o patch corrigido ainda não estava disponível. Atualize todas as imagens afetadas assim que a versão oficial for publicada. A verificação e os links estão em [docs/contact-intake.md](docs/contact-intake.md), junto ao [calendário de suporte do Node.js](https://nodejs.org/en/about/previous-releases) e ao [status do Prisma](https://www.prisma.io/docs/orm/release-status).

## PostgreSQL, Prisma e contatos

O banco PostgreSQL de produção `golden_website` e as roles `website_migrator`, `website_web` e `website_worker` já existem. Esta configuração não cria nem altera o banco de produção. Staging deve ser provisionado separadamente pelo responsável pela infraestrutura, com banco e roles próprios, como `golden_website_staging` e `website_*_staging`; não reutilize credenciais nem dados de produção. Desenvolvimento usa o serviço descartável `golden-contadores-postgres-development` do perfil `development`, com dados sintéticos.

As variáveis ficam separadas por processo:

- `DATABASE_URL`: role `website_web`, fornecida somente ao Next.js em runtime.
- `MIGRATION_DATABASE_URL`: role `website_migrator`, fornecida somente ao comando/serviço de migrations.
- `SHADOW_DATABASE_URL`: banco local separado usado somente por `prisma migrate dev`; a role migrator não recebe `CREATEDB`.
- `WORKER_DATABASE_URL`: exclusiva de `golden-contadores-worker`; use conexão PostgreSQL direta ou pooler que preserve sessão para LISTEN.
- `POSTGRES_PRIVATE_NETWORK`: nome da rede Docker privada compartilhada com o PostgreSQL existente.
- `TEST_DATABASE_ADMIN_URL`, `TEST_MIGRATION_DATABASE_URL` e `TEST_WORKER_DATABASE_URL`: somente para testes locais isolados; nunca configurar no Coolify.
- Credenciais `GOOGLE_*`: permanecem somente no serviço sincronizador de avaliações.

Nenhuma URL de conexão é `NEXT_PUBLIC_*`, argumento de build ou valor escrito na imagem. A imagem web recebe somente `DATABASE_URL` no ambiente de execução. O endpoint de contatos está implementado, mas a coleta pública permanece fechada até que o handler operacional e a aprovação de privacidade estejam prontos.

O modelo `contact_requests` guarda nome (até 120 caracteres), WhatsApp brasileiro em formato E.164, e-mail opcional (até 160), assunto do catálogo, mensagem opcional (até 600), origem, serviço opcional, estado e timestamps `timestamptz`. O identificador é UUID v4 gerado por PostgreSQL. Há constraints de formato e campos não vazios na migration, sem índice além da chave primária. Os estados iniciais são `new`, `in_progress` e `closed`. A nova migration adiciona `contact_request_submissions` para idempotência por sete dias e `contact_rate_limit_buckets` para proteção distribuída contra abuso; veja [docs/contact-intake.md](docs/contact-intake.md).

A tabela `jobs` guarda tarefas persistentes e referencia `contact_requests` por FK. No momento há apenas `CONTACT_NOTIFICATION`, deliberadamente desabilitada até existir envio operacional. Tentativas são representadas por `PENDING` com `run_at` futuro; `PROCESSING` possui lease; `COMPLETED` e `FAILED` são terminais. A política, a operação outbox, LISTEN/NOTIFY e recuperação estão em [docs/worker.md](docs/worker.md).

### Desenvolvimento local

1. Copie `.env.example` para `.env` e substitua os placeholders por senhas sintéticas locais distintas. Não reutilize credenciais de staging ou produção.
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
   ```

Os testes de integração e permissões usam somente o banco local descartável, com usuários de teste separados. Para criar migrations futuras em desenvolvimento, use `pnpm db:migrate:dev --name nome_da_mudanca`; o `SHADOW_DATABASE_URL` deve apontar ao banco local separado. Não use `db push` para implantação.

Para descartar todos os dados sintéticos locais, pare o perfil e remova seu volume:

```bash
docker compose --profile development down --volumes
```

### Permissões PostgreSQL

Os scripts em `scripts/sql/` documentam a sequência de inspeção e privilégios para a base de produção existente. Revise os resultados de `01-production-permissions-before.sql` antes de qualquer ajuste. `02-production-permissions-structure.sql` deve ser executado por um administrador autorizado para atributos das roles e pelo owner/admin do banco para ACLs estruturais. Após `prisma migrate deploy`, execute `03-production-permissions-after-migrations.sql` conectado como `website_migrator`, owner dos objetos criados. Use `04-production-permissions-after-check.sql` e `05-production-isolation-audit.sql` para conferir o resultado. O último script mostra `CONNECT` efetivo no cluster e audita schema, tabelas e sequences do banco da sessão; execute sua auditoria de objetos em cada outro banco que as roles consigam acessar.

O processo web recebe `CONNECT`, `USAGE` no schema e permissões de inserção por coluna em `contact_requests` e `jobs`; lê o mínimo da chave/fingerprint de idempotência e dos buckets HMAC de rate limit, sem leitura de `contact_requests`. Não reserva, atualiza ou exclui tarefas; pode atualizar/excluir apenas as linhas temporárias permitidas pelas políticas RLS. O worker recebe `CONNECT`, `USAGE`, leitura de `jobs` e atualização apenas das colunas operacionais. Não lê `contact_requests` nem as tabelas de proteção contra abuso, não insere nem exclui tarefas e não acessa `_prisma_migrations`. Nenhum runtime recebe `CREATE`, administração de roles ou acesso administrativo. Não há `ALTER DEFAULT PRIVILEGES` amplo.

Os scripts SQL não foram executados na infraestrutura real. PostgreSQL não possui privilégio de negação: `REVOKE` direto de uma role não elimina acesso herdado de `PUBLIC` ou de outra role. `CONNECT` efetivo em outro banco indica que uma conexão pode ser tentada; a consulta de schema/objetos desse banco determina se há acesso a dados. Uma correção pode exigir revogar `PUBLIC CONNECT` e conceder `CONNECT` explicitamente às roles daquele projeto, além de revisar privilégios de objetos. Isso pode afetar serviços existentes e requer aprovação dos respectivos responsáveis; não aplique revogações em lote.

### Implantação Coolify

- Mantenha o PostgreSQL em rede privada e use o hostname/porta internos da instância existente. Não publique uma porta PostgreSQL e não adicione outro banco ao Compose de produção.
- Configure `DATABASE_URL` apenas no ambiente do serviço web, com a role `website_web` e banco adequado ao ambiente.
- Para produção, configure `MIGRATION_DATABASE_URL` somente em um serviço/job Coolify separado construído com o target `migrations`. Execute uma vez `node ./node_modules/prisma/build/index.js migrate deploy --config ./prisma.config.ts` e encerre o container. No Compose, o equivalente é `docker compose --profile migrations run --build --rm golden-contadores-migrations`.
- Antes da execução, confira a migration e aplique os scripts SQL estruturais aprovados; após sucesso, aplique o script SQL de acesso às colunas de contato/tarefa e confira permissões. Depois implante o site e, por último, o worker. O web nunca executa migrations na inicialização.
- Não configure `MIGRATION_DATABASE_URL`, `SHADOW_DATABASE_URL`, `WORKER_DATABASE_URL` nem as variáveis `TEST_*` no serviço web. O job de migrations não precisa das credenciais do web ou do worker.
- Os argumentos de build continuam limitados a opções públicas do site. Build e pré-renderização não abrem conexão com PostgreSQL. A imagem standalone copia os arquivos rastreados pelo Next e o client gerado; o runtime web e o sincronizador removem npm/Corepack e não incluem ferramentas de build.
- O healthcheck atual solicita `/`, que valida a disponibilidade HTTP do site institucional e não consulta PostgreSQL. Uma falha do banco não deve reiniciar o site. Ainda não há endpoint público de readiness; readiness de funcionalidades com banco deve permanecer separada e sem expor detalhes internos.

Backups precisam usar a solução da infraestrutura com acesso restrito e devem ter restauração exercitada em staging isolado antes da captação pública. Não existe prazo de retenção aprovado nesta etapa.

### Privacidade antes de ativar o formulário

Antes de qualquer captação real, a Golden precisa revisar a política de privacidade, finalidade e base legal, prazo de retenção, procedimento para solicitações de titulares e controles de proteção contra abuso. Não localizei uma política pública no código/documentação deste repositório. Não registrar mensagens, nomes, e-mails ou telefones em logs operacionais. Nenhum prazo foi definido aqui. Consulte [docs/contact-intake.md](docs/contact-intake.md) para os dados técnicos e decisões pendentes.

## Reviews do Google

O servidor lê uma cópia pública e sanitizada das avaliações a partir de um arquivo JSON local. A rota dinâmica `/api/reviews` retorna apenas esse snapshot com `Cache-Control: private, no-store`; o navegador a consulta quando a seção fica visível. A atualização continua isolada no serviço `golden-contadores-reviews-sync`; visitas à página não chamam a API do Google.

- arquivo de runtime: `data/google-reviews.json`
- script de sincronização: `google-reviews.ts`

O site só exibe snapshots recentes provenientes da Google Business Profile API. Se o arquivo estiver ausente, inválido ou vencido, a seção apresenta seu estado vazio. Em desenvolvimento, exemplos sintéticos podem aparecer apenas quando identificados como demonstração; eles não são usados como fallback público.

Variáveis esperadas:

```bash
cp .env.example .env.local
```

Observações:

- a rotina usa OAuth 2.0 com scope `https://www.googleapis.com/auth/business.manage`
- você pode informar `GOOGLE_BUSINESS_ACCOUNT_NAME` e `GOOGLE_BUSINESS_LOCATION_NAME` em vez dos IDs
- se houver apenas uma conta e um local acessíveis pelo token, o script também tenta resolver isso automaticamente
- o sincronizador consulta a API uma vez por dia e mantém o snapshot público atualizado

Teste local:

```bash
pnpm install
pnpm reviews:ensure
pnpm reviews:sync
pnpm dev
```

O site não substitui avaliações reais por dados sintéticos quando a atualização falha. Um snapshot real pode ser usado enquanto estiver dentro do limite de validade; depois disso, a seção fica vazia até uma atualização bem-sucedida.

## SEO

O projeto já sai com:

- metadados completos para Google e redes sociais
- `robots.txt` e `sitemap.xml`
- `manifest.webmanifest`
- dados estruturados `JSON-LD` para serviço contábil

As variáveis de indexação são lidas durante o build. Para preparar a avaliação em staging, configure no ambiente de build do Coolify:

```bash
NEXT_PUBLIC_SITE_URL=https://<dominio-de-staging>
SITE_STAGE=staging
SITE_INDEXING_ENABLED=false
INSTITUTIONAL_METRICS_CONFIRMED=false
```

O Compose envia essas opções para o build Docker e para o processo em execução. Se o serviço for configurado diretamente no Coolify com Dockerfile, defina as quatro variáveis tanto como argumentos de build quanto no ambiente de execução. Troque a URL de exemplo pelo domínio HTTPS de staging confirmado pela equipe.

Com `SITE_INDEXING_ENABLED=false`, o HTML recebe `noindex`, as respostas HTTP incluem `X-Robots-Tag: noindex, nofollow`, `robots.txt` bloqueia a indexação e o sitemap não lista URLs. A opção padrão também é `false`.

Para uma futura publicação oficial, use `SITE_STAGE=production` e habilite `SITE_INDEXING_ENABLED=true` somente após configurar o domínio oficial. Os indicadores são omitidos em produção enquanto `INSTITUTIONAL_METRICS_CONFIRMED` não for `true`. No staging, aparecem sem aviso de status na interface; confirme os valores internamente antes da publicação oficial.

## Deploy com Coolify

Arquivos usados para deploy:

- `Dockerfile`
- `docker-compose.yaml`
- `.dockerignore`

O Compose mantém estes serviços:

- `golden-contadores-site`: aplicação Next.js
- `golden-contadores-migrations`: tarefa one-shot no perfil `migrations`
- `golden-contadores-worker`: processo Node.js no perfil `worker`, sem portas publicadas
- `golden-contadores-reviews-sync`: rotina diária de atualização das avaliações

Ambos compartilham um volume interno com o JSON de reviews.

Boas práticas para produção:

- cadastre `GOOGLE_BUSINESS_CLIENT_SECRET` e `GOOGLE_BUSINESS_REFRESH_TOKEN` como secrets/envs no Coolify, nunca em arquivos `.env*` no repositório
- em caso de falha no sync, o sincronizador registra o erro e tenta novamente após 10 minutos
- o JSON compartilhado contém apenas avaliações públicas; as credenciais ficam restritas ao serviço de sincronização

Defina no Coolify:

```bash
NEXT_PUBLIC_SITE_URL=https://<dominio-de-staging>
SITE_STAGE=staging
SITE_INDEXING_ENABLED=false
INSTITUTIONAL_METRICS_CONFIRMED=false
SITE_PORT=3006
GOOGLE_PLACE_NAME=Golden Contadores
GOOGLE_REVIEWS_TARGET_COUNT=24
GOOGLE_BUSINESS_ACCOUNT_ID=123456789012345678901
GOOGLE_BUSINESS_LOCATION_ID=9876543210987654321
GOOGLE_BUSINESS_CLIENT_ID=seu-client-id.apps.googleusercontent.com
GOOGLE_BUSINESS_CLIENT_SECRET=seu-client-secret
GOOGLE_BUSINESS_REFRESH_TOKEN=seu-refresh-token
```

O sync roda uma vez a cada 24h dentro do container `golden-contadores-reviews-sync`.

Se o sync falhar, o sincronizador registra o erro e tenta novamente após 10 minutos, evitando loop agressivo de restart.

O formulário de contato não aceita solicitações enquanto `CONTACT_FORM_ENABLED=false`, o handler `CONTACT_NOTIFICATION` estiver desabilitado ou a aprovação de privacidade estiver pendente. A flag sozinha não ativa a captação; mantenha as variáveis do Turnstile e HMAC somente no runtime web. Consulte [docs/contact-intake.md](docs/contact-intake.md) antes de qualquer configuração administrativa. Não inclua credenciais Google em variáveis `NEXT_PUBLIC_*`; os segredos pertencem apenas ao ambiente do serviço de sincronização.

Para iniciar o worker depois da migration e das permissões:

```bash
docker compose --profile worker up -d --build golden-contadores-worker
```

O worker usa somente `WORKER_DATABASE_URL` e as variáveis `WORKER_*`. Ainda não envia notificações; tarefas sem handler operacional permanecem `PENDING`. Consulte [docs/worker.md](docs/worker.md) para estados, diagnóstico, deploy, rollback e limitações.

### Refresh token expirado ou revogado

Se o serviço sincronizador registrar:

```text
Failed to obtain Google OAuth access token: Token has been expired or revoked.
```

o `GOOGLE_BUSINESS_REFRESH_TOKEN` salvo em produção não é mais aceito pelo Google. Retry não resolve esse caso; é preciso gerar um novo refresh token e atualizar o secret no Coolify.

Checklist:

- confirme no Google Cloud Console se a tela de consentimento OAuth não está com publicação `Testing` para usuário externo; nesse modo, refresh tokens podem expirar em 7 dias
- gere um novo token OAuth com `access_type=offline` e scope `https://www.googleapis.com/auth/business.manage`
- atualize `GOOGLE_BUSINESS_REFRESH_TOKEN` no Coolify
- reinicie o serviço `golden-contadores-reviews-sync`

Quando esse erro acontece, o sincronizador registra a mensagem e para de chamar a API do Google até o serviço ser reiniciado.

Nos logs, procure por:

```text
[GOOGLE_REVIEWS_SYNC_DISABLED]
```

Outras causas comuns são revogação manual do acesso pelo usuário, token sem uso por muito tempo, rotação de credenciais OAuth, políticas de sessão do Workspace ou excesso de refresh tokens gerados para o mesmo usuário/client ID.

Se quiser subir manualmente:

```bash
docker compose up -d --build
```
