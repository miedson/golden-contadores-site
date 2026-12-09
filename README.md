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
- O formulário está integrado a `POST /api/contact`, com validação server-side, idempotência, Turnstile e rate limit PostgreSQL. A captação pública continua bloqueada por `CONTACT_FORM_ENABLED=false` e aprovação de privacidade desligada no código. `EMAIL_NOTIFICATIONS_ENABLED` controla somente o envio no worker; notificações persistidas aguardam na fila enquanto o envio estiver desativado. Não adicionar Redis, RabbitMQ, Kafka, BullMQ, Fastify, integração Zappy ou Instagram.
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

Consulta refeita em 8 de dezembro de 2026, às 23:24 UTC: `v24.23.0`, publicado em 30 de novembro, continua sendo o release estável mais recente da linha 24 na [lista oficial](https://nodejs.org/dist/index.json), com `security: false`. O [aviso oficial](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) inclui a linha 24 entre as afetadas por uma vulnerabilidade HIGH e prevê releases em 9 de dezembro ou logo depois. O patch corrigido ainda não está disponível nessa consulta; trate a atualização como condição antes da publicação e reconsulte as fontes. A imagem oficial [node:24.23.0-alpine3.24](https://hub.docker.com/_/node/tags?name=24.23.0-alpine3.24) está disponível. O [calendário de releases](https://github.com/nodejs/Release/blob/main/schedule.json) prevê manutenção da linha 24 até abril de 2028. A vulnerabilidade deve ser tratada como aplicável ao runtime até a publicação de uma versão corrigida; o aviso não traz detalhe suficiente para excluir o uso do website ou worker.

## pnpm e idade mínima de release

O workspace fixa `pnpm@10.28.1` em `package.json` e `minimumReleaseAge: 10080` em `pnpm-workspace.yaml`. A configuração oficial do pnpm 10 se aplica a dependências diretas e transitivas quando versões são resolvidas. A instalação congelada desta etapa concluiu com a versão fixada, resolveu/reutilizou os 496 pacotes do lockfile, baixou zero pacotes e não alterou `pnpm-lock.yaml`. Os targets Docker usam o mesmo arquivo de workspace e `pnpm install --frozen-lockfile`.

Esta espera reduz a janela de exposição a versões recém-publicadas; não garante que toda versão maliciosa será removida ou detectada. A proteção não tem exceções configuradas atualmente. Se um patch de segurança não puder esperar sete dias, o responsável técnico deve registrar a advisory/CVE, a justificativa e a autorização da Golden; adicionar em uma alteração pequena somente `pacote@versão-exata` a `minimumReleaseAgeExclude`; revisar lockfile e diff; executar instalação congelada, validações afetadas e scans; e manter a exceção até completar os sete dias da publicação. Depois remova a exceção em alteração rastreável e repita a instalação congelada. O pnpm 10.28.1 documenta exclusões de versão exata desde 10.19.0; não use wildcard, pacote inteiro ou exceção preventiva.

Referências consultadas em 8 de dezembro de 2026: [configurações do pnpm](https://pnpm.io/settings#minimumreleaseage), [exceções por versão](https://pnpm.io/settings#minimumreleaseageexclude), [instalação frozen](https://pnpm.io/cli/install) e [workspace](https://pnpm.io/workspaces).

## PostgreSQL, Prisma e contatos

O banco PostgreSQL de produção `golden_website` e as roles `website_migrator`, `website_web` e `website_worker` foram criados anteriormente; permissões reais ainda precisam de verificação. Esta etapa não cria nem altera o banco de produção. Staging deve ter banco `golden_website_staging` e roles separadas `website_migrator_staging`, `website_web_staging` e `website_worker_staging`, com credenciais independentes. Os validadores de conexão agora aceitam somente o par de role/banco correto para cada serviço. Não reutilize credenciais ou dados de produção nem use o banco do sistema fiscal. Desenvolvimento usa o serviço descartável `golden-contadores-postgres-development` do perfil `development`, com dados sintéticos.

As variáveis ficam separadas por processo:

- `SITE_URL`: origem HTTPS canônica; usada no build para metadados e no runtime para validar `Origin`. A indexação é derivada do host oficial e do modo de produção.
- `DATABASE_URL`: role `website_web`, fornecida somente ao Next.js em runtime.
- `MIGRATION_DATABASE_URL`: role `website_migrator`, fornecida somente ao comando/serviço de migrations.
- `SHADOW_DATABASE_URL`: banco local separado usado somente por `prisma migrate dev`; a role migrator não recebe `CREATEDB`.
- `WORKER_DATABASE_URL`: exclusiva de `golden-contadores-worker`; use conexão PostgreSQL direta ou pooler que preserve sessão para LISTEN.
- `POSTGRES_PRIVATE_NETWORK`: nome da rede Docker privada compartilhada com o PostgreSQL existente.
- `TEST_DATABASE_ADMIN_URL`, `TEST_MIGRATION_DATABASE_URL` e `TEST_WORKER_DATABASE_URL`: somente para testes locais isolados; nunca configurar no Coolify.
- `CONTACT_*`: somente o website. As origens autorizadas são derivadas de `SITE_URL`; o alias `www` é aceito apenas para o domínio oficial atual.
- `GOOGLE_ANALYTICS_MEASUREMENT_ID`: somente o website em runtime; ausente/vazia mantém o GA4 desativado. A rota pública só entrega um ID válido nos domínios oficiais de produção; a tag só carrega após consentimento. Nunca configure como `NEXT_PUBLIC_*` ou build arg. Veja [docs/google-analytics.md](docs/google-analytics.md).
- `CLOUDFLARE_WEB_ANALYTICS_TOKEN`: somente o website em runtime; ausente/inválido mantém o beacon manual desativado. A rota pública só entrega um token válido nos domínios oficiais de produção; nunca configure como `NEXT_PUBLIC_*` ou build arg. Veja [docs/google-analytics.md](docs/google-analytics.md).
- Credenciais `EMAIL_*`, `BREVO_*`, `RESEND_*` e `GOOGLE_*`: pertencem somente ao worker. Os parâmetros de fila, cotas e sincronização são políticas internas. Envio e sync Google permanecem desativados por flags operacionais até aprovação; veja [docs/email-delivery.md](docs/email-delivery.md) e [docs/google-reviews.md](docs/google-reviews.md).

Nenhuma URL de conexão é `NEXT_PUBLIC_*`, argumento de build ou valor escrito na imagem. A imagem web recebe `DATABASE_URL` e configurações opcionais de analytics somente no ambiente de execução. O endpoint de contatos está implementado, mas a coleta pública permanece fechada até aprovação de privacidade e ativação explícita. O GA4 permanece desligado sem consentimento e ID configurado; Cloudflare Web Analytics depende de token de runtime e aprovação da base legal e da transparência. Veja [docs/google-analytics.md](docs/google-analytics.md). As credenciais de e-mail ficam só no worker; jobs de notificação continuam persistidos enquanto o envio estiver desativado.

O modelo `contact_requests` guarda nome (até 120 caracteres), WhatsApp brasileiro em formato E.164, e-mail opcional (até 160), assunto do catálogo, mensagem opcional (até 600), origem, serviço opcional, estado e timestamps `timestamptz`. O identificador é UUID v4 gerado por PostgreSQL. Há constraints de formato e campos não vazios na migration, sem índice além da chave primária. Os estados iniciais são `new`, `in_progress` e `closed`. A nova migration adiciona `contact_request_submissions` para idempotência por sete dias e `contact_rate_limit_buckets` para proteção distribuída contra abuso; veja [docs/contact-intake.md](docs/contact-intake.md).

A tabela `jobs` guarda tarefas persistentes; tarefas de contato referenciam `contact_requests` por FK e `GOOGLE_REVIEWS_SYNC` usa um payload estrito sem contato. Tentativas são representadas por `PENDING` com `run_at` futuro; `PROCESSING` possui lease; `COMPLETED` e `FAILED` são terminais. O worker mantém concorrência global padrão de três tarefas, prioriza apenas o único job Google pendente e preserva vagas para notificações. A política, a operação outbox, LISTEN/NOTIFY e recuperação estão em [docs/worker.md](docs/worker.md).

### Desenvolvimento local

1. Copie `.env.development.example` para `.env` e substitua os placeholders por senhas sintéticas locais distintas. Não reutilize credenciais de staging ou produção. Para integrações, copie também as URLs sintéticas de `.env.test.example` para o mesmo `.env` quando executar os testes de banco.
2. Crie a rede privada local `golden-postgres-private` se ela ainda não existir.
3. Inicie o PostgreSQL de desenvolvimento, ligado ao loopback e à rede privada:

   ```bash
   docker compose -f docker-compose.yaml -f docker-compose.development.yaml --profile development up -d golden-contadores-postgres-development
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
docker compose -f docker-compose.yaml -f docker-compose.development.yaml --profile development stop golden-contadores-postgres-development
```

### Permissões PostgreSQL

Os scripts em `scripts/sql/` documentam a matriz de privilégios da base de produção. Revise `01-production-permissions-before.sql` como administrador antes do provisionamento. Um administrador PostgreSQL autorizado executa `02-production-permissions-structure.sql` uma vez para ajustar as roles e ACLs estruturais do banco. Em todo deploy, o serviço one-shot `golden-contadores-migrations` executa `prisma migrate deploy` e, somente após sucesso, aplica `03-production-permissions-after-migrations.sql` como `website_migrator`, owner dos objetos. Esse SQL é idempotente e falha se encontrar uma relação, sequence, routine ou tipo público novo sem classificação na matriz. Revise `04-production-permissions-after-check.sql` e `05-production-isolation-audit.sql` como administrador após o provisionamento inicial e quando a matriz mudar. O último script mostra `CONNECT` efetivo no cluster e audita schema, tabelas e sequences do banco da sessão; execute sua auditoria de objetos em cada outro banco que as roles consigam acessar.

Esses arquivos contêm os nomes de produção. Para staging, o mesmo serviço de migrations reconhece `golden_website_staging` e transforma em memória a matriz para as roles `_staging`; não crie nem versione cópias. A validação de banco só aceita os pares de role/banco já previstos em `src/config/database-env.ts`. A sequência é: `01` como administrador (somente leitura); `02` como administrador autorizado, conectado ao banco do ambiente; migrations como `website_migrator` ou `website_migrator_staging`; `03` é aplicado automaticamente pelo serviço; `04` e `05` como administrador para verificação. O script `05` é de cluster e deve examinar CONNECT efetivo e acesso herdado sem aplicar revogações globais.

O processo web recebe `CONNECT`, `USAGE` no schema, permissões de inserção por coluna em `contact_requests` e `jobs` e leitura somente das colunas públicas de `google_reviews_snapshots`. Não lê `contact_requests`, não altera snapshots, não consulta schedules e não administra jobs; um trigger impede que crie jobs Google. O worker recebe `CONNECT`, `USAGE`, leitura/atualização operacional de `jobs`, pode inserir somente `GOOGLE_REVIEWS_SYNC`, administrar snapshot temporário e schedule e mantém os privilégios existentes de e-mail. Não lê campos desnecessários de contatos, tabelas de proteção contra abuso ou `_prisma_migrations`, não exclui jobs e não administra schema/roles. Nenhum runtime recebe `CREATE` ou acesso administrativo. Não há `ALTER DEFAULT PRIVILEGES` amplo.

Os scripts SQL não foram executados na infraestrutura real. PostgreSQL não possui privilégio de negação: `REVOKE` direto de uma role não elimina acesso herdado de `PUBLIC` ou de outra role. `CONNECT` efetivo em outro banco indica que uma conexão pode ser tentada; a consulta de schema/objetos desse banco determina se há acesso a dados. Uma correção pode exigir revogar `PUBLIC CONNECT` e conceder `CONNECT` explicitamente às roles daquele projeto, além de revisar privilégios de objetos. Isso pode afetar serviços existentes e requer aprovação dos respectivos responsáveis; não aplique revogações em lote.

O website e cada instância worker usam pools de no máximo cinco conexões. Cada worker mantém mais uma conexão `LISTEN` dedicada, que precisa de sessão persistente. Uma execução de migrations é one-shot; reserve até uma conexão operacional adicional para ela. O limite teórico do website é `5 × réplicas web + 6 × réplicas worker + 1 × job migrations simultâneo`, sem contar administração, monitoramento e os outros projetos da VPS. Com uma réplica web, uma worker e migrations simultâneas, o teto calculado é 12. A Etapa 08C não mediu pico em `pg_stat_activity`, e a validação de crash desta etapa não fez amostragem contínua; esse número é limite calculado, não pico observado. Confirme o uso por role em staging antes de ajustar pools.

### Implantação Coolify

- Mantenha o PostgreSQL em rede privada e use o hostname/porta internos da instância existente. Não publique uma porta PostgreSQL e não adicione outro banco ao Compose de produção.
- Configure `DATABASE_URL` apenas no ambiente do serviço web, com a role `website_web` e banco adequado ao ambiente.
- Configure `MIGRATION_DATABASE_URL` somente no serviço Compose `golden-contadores-migrations`, construído do mesmo contexto/commit dos targets `runner` e `worker`. O serviço não tem profile, porta ou restart automático. Em todo `docker compose up`, ele executa `prisma migrate deploy`, aplica a matriz idempotente de permissões e encerra; website e worker dependem de `service_completed_successfully`.
- O único provisionamento recorrente é do migrator. Antes do primeiro deploy, um administrador autorizado executa `02-production-permissions-structure.sql`; em seguida, migrations e o script `03` são automáticos. `04`/`05` continuam sendo verificações administrativas. O website nunca executa migrations na inicialização.
- Não configure `MIGRATION_DATABASE_URL`, `SHADOW_DATABASE_URL`, `WORKER_DATABASE_URL` nem as variáveis `TEST_*` no serviço web. O migrator não recebe credenciais do web ou do worker, e nenhum container recebe credenciais de superuser.
- Os argumentos de build continuam limitados a opções públicas do site. Build e pré-renderização não abrem conexão com PostgreSQL. A imagem standalone copia os arquivos rastreados pelo Next e o client gerado; os runtimes do site e do worker removem npm/Corepack e não incluem ferramentas de build.
- O healthcheck atual solicita `/`, que valida a disponibilidade HTTP do site institucional e não consulta PostgreSQL. Uma falha do banco não deve reiniciar o site. Ainda não há endpoint público de readiness; readiness de funcionalidades com banco deve permanecer separada e sem expor detalhes internos.

### Retenção e backups do snapshot Google

`google_reviews_snapshots` é uma tabela PostgreSQL `UNLOGGED`, de uma linha por estabelecimento, com `expires_at` em 29 dias. O conteúdo não é enviado pelo WAL nem replicado a standby; após recuperação por crash o cache pode ser esvaziado e será reconstruído pelo worker. Isso é intencional: o snapshot é cache, não dado operacional durável. `google_reviews_schedules`, jobs, contatos, entregas e cotas ficam em tabelas normais e continuam cobertos pelos backups.

Backups lógicos devem excluir somente os dados temporários da tabela e manter seu schema: `pg_dump --exclude-table-data=public.google_reviews_snapshots ...`. Não exclua `jobs`, `contact_requests`, entregas, tentativas, cotas ou schedule. Backups físicos podem conter páginas atuais da tabela conforme a solução de backup; a Etapa 08D.2 deve confirmar retenção e expiração com margem abaixo do limite aplicável, inclusive para WAL arquivado, réplicas e snapshots de disco. A configuração de backup de produção não existe neste repositório e não foi inspecionada nem alterada; não habilite a rotina em produção até que o responsável confirme as cópias e restaure um backup de teste para verificar que o cache não é reapresentado além do prazo. O endpoint nunca serve conteúdo após `expires_at`, mesmo que o worker esteja parado; limpeza física ocorre no worker a cada hora e após inicialização.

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

Somente os hostnames HTTPS `goldencontadores.com.br` e `www.goldencontadores.com.br`, em build de produção e sem porta ou caminho adicional, podem indexar. O canonical usa o domínio apex. Staging, desenvolvimento, domínios não autorizados, `SITE_URL` ausente ou inválida recebem metadados `noindex`, `X-Robots-Tag: noindex, nofollow`, `robots.txt` bloqueando e sitemap vazio. A lista explícita de hostnames autorizados fica em `src/config/official-site-hostnames.json`; os metadados, as rotas de robots/sitemap e os cabeçalhos usam a mesma política.

Indicadores institucionais só podem ser publicados como conteúdo editorial após confirmação documentada pela Golden. Até lá, não são exibidos em nenhum ambiente; não dependem de configuração de deploy.

## Deploy com Coolify

Arquivos usados para deploy:

- `Dockerfile`
- `docker-compose.yaml`
- `.dockerignore`

No Coolify, selecione somente `docker-compose.yaml`. Ele contém website, worker e migrations e não referencia as variáveis locais de PostgreSQL. `docker-compose.development.yaml` é um overlay explícito, usado junto com o arquivo principal apenas nos comandos locais abaixo; o Coolify não deve carregá-lo.

O Compose mantém estes serviços no deploy padrão:

- `golden-contadores-site`: aplicação Next.js
- `golden-contadores-migrations`: tarefa one-shot, target `migrations`, sem restart automático
- `golden-contadores-worker`: processo Node.js, target `worker`, sem portas publicadas

O PostgreSQL existente continua externo ao Compose de produção. Não remova o volume Docker legado `google_reviews_data` durante a transição; ele não é montado pelo Compose novo e é mantido para rollback. O Compose tem somente o website e worker como serviços permanentes, além do serviço one-shot de migrations.

O Compose expõe a porta interna `3000` somente na rede Docker para o proxy do Coolify; não publica porta local do website no host. O tráfego público deve passar pelo domínio/Traefik. O website lê `CF-Connecting-IP` para o limite por endereço, então acesso direto à origem permite falsificação desse cabeçalho. Não altere firewall global compartilhado; confirme uma regra isolada para o serviço/rota ou o encaminhamento interno do proxy.

O target do website não define `mem_limit` ou CPUs no Compose. O worker mantém `384m` e `0.50` CPU; migrations não têm limite declarado e executam uma tarefa curta. Os 768 MiB do website na homologação eram limite do container de teste, não configuração de produção. As medições de repouso e carga da Etapa 08C não justificam redução de recursos na VPS compartilhada.

### Variáveis de produção no Coolify

Configure cada variável somente no serviço indicado. Valores vazios só são aceitos enquanto a funcionalidade opcional correspondente permanecer desativada.

No Coolify, não marque toda a tabela como obrigatória. `SITE_URL` e `DATABASE_URL` pertencem ao website; `GOOGLE_ANALYTICS_MEASUREMENT_ID` e `CLOUDFLARE_WEB_ANALYTICS_TOKEN` também pertencem somente ao website e são lidas no runtime, sem build args; `WORKER_DATABASE_URL` só é necessária quando o worker está ativo; `MIGRATION_DATABASE_URL` só é necessária para o job one-shot de migrations. Chaves Turnstile, configurações/credenciais de e-mail e credenciais Google só são necessárias quando suas funções correspondentes forem ativadas. `POSTGRES_PRIVATE_NETWORK` tem valor padrão no Compose.

| Variável | Finalidade | Obrigatoriedade / padrão | Serviço Coolify | Segredo? | Dev/teste |
| --- | --- | --- | --- | --- | --- |
| `SITE_URL` | Canonical, metadados, sitemap e validação de `Origin` | Obrigatória; origem HTTPS do ambiente | Website: build e runtime | Não | Sim; localhost em desenvolvimento e origem sintética nos testes |
| `GOOGLE_ANALYTICS_MEASUREMENT_ID` | ID público do GA4, entregue pela rota de configuração nos hostnames oficiais; a tag só carrega após consentimento | Opcional; vazio/inválido desativa a integração | Website: runtime; não é build arg | Não | Sim; deixar vazio; host local/staging/teste também desativa |
| `CLOUDFLARE_WEB_ANALYTICS_TOKEN` | Token do snippet manual Cloudflare, entregue pela rota de configuração somente nos hostnames oficiais de produção | Opcional; vazio/inválido desativa a integração | Website: runtime; não é build arg | Não; identificador público do beacon | Sim; deixar vazio; host local/staging/teste também desativa |
| `DATABASE_URL` | Conexão Prisma com role `website_web` | Obrigatória | Website: runtime | Sim | Sim; banco local descartável |
| `CONTACT_FORM_ENABLED` | Controle independente de ativação da captação pública | `false` | Website: runtime | Não | Sim; manter `false` |
| `CONTACT_TURNSTILE_SITE_KEY` | Chave pública do widget | Necessária somente quando o formulário estiver habilitado | Website: runtime | Não | Sim; vazia ou chave sintética de teste |
| `CONTACT_TURNSTILE_SECRET_KEY` | Verificação server-side do Turnstile | Necessária somente quando o formulário estiver habilitado | Website: runtime | Sim | Sim; vazia ou chave sintética de teste |
| `CONTACT_RATE_LIMIT_SECRET` | HMAC dos identificadores de rate limit | Necessária somente quando o formulário estiver habilitado | Website: runtime | Sim | Sim; valor sintético independente |
| `CONTACT_IDEMPOTENCY_SECRET` | HMAC das chaves de idempotência | Necessária somente quando o formulário estiver habilitado | Website: runtime | Sim | Sim; valor sintético independente |
| `CONTACT_IDEMPOTENCY_PREVIOUS_SECRET` | Reconhece fingerprints assinados pela chave anterior | Opcional somente durante a rotação; remover após sete dias de validade | Website: runtime | Sim | Sim; sintética somente em teste de rotação |
| `WORKER_DATABASE_URL` | Conexão PostgreSQL do worker, role `website_worker` | Obrigatória quando o worker estiver implantado | Worker: runtime | Sim | Sim; banco local descartável |
| `EMAIL_NOTIFICATIONS_ENABLED` | Controle operacional independente de envio | Opcional; `false` por padrão | Worker: runtime | Não | Sim; manter `false` |
| `EMAIL_NOTIFICATION_TO` | Destinatários internos aprovados | Necessária somente quando o envio estiver habilitado | Worker: runtime | Não; endereço operacional privado | Sim; vazio ou sintético |
| `EMAIL_FROM_ADDRESS` | Remetente verificado | Necessária somente quando o envio estiver habilitado | Worker: runtime | Não | Sim; vazio ou sintético |
| `BREVO_API_KEY` | Credencial do provedor primário | Opcional com envio desligado; necessária para usar Brevo | Worker: runtime | Sim | Sim; não usar credencial real |
| `RESEND_API_KEY` | Credencial do fallback controlado | Opcional com envio desligado; necessária para usar Resend | Worker: runtime | Sim | Sim; não usar credencial real |
| `GOOGLE_REVIEWS_SYNC_ENABLED` | Controle operacional independente de sincronização | Opcional; `false` por padrão | Worker: runtime | Não | Sim; manter `false` |
| `GOOGLE_BUSINESS_LOCATION_NAME` | Resource name da localização `accounts/{account}/locations/{location}` | Necessária somente quando o sync estiver autorizado e habilitado | Worker: runtime | Não | Sim; vazio ou sintético |
| `GOOGLE_BUSINESS_CLIENT_ID` | Identificador OAuth da integração | Necessário somente quando o sync estiver habilitado | Worker: runtime | Não; identificador | Sim; não usar credencial real |
| `GOOGLE_BUSINESS_CLIENT_SECRET` | Segredo OAuth | Necessário somente quando o sync estiver habilitado | Worker: runtime | Sim | Sim; não usar credencial real |
| `GOOGLE_BUSINESS_REFRESH_TOKEN` | Refresh token OAuth | Necessário somente quando o sync estiver habilitado | Worker: runtime | Sim | Sim; não usar credencial real |
| `MIGRATION_DATABASE_URL` | Conexão Prisma com role `website_migrator` | Obrigatória somente durante uma migration | Migrations: one-shot | Sim | Sim; banco local descartável |
| `POSTGRES_PRIVATE_NETWORK` | Nome da rede Docker externa do PostgreSQL | Opcional; usa `golden-postgres-private` por padrão | Compose; não é variável de aplicação | Não | Sim; rede local correspondente |

`.env.example` contém exatamente as 21 variáveis da configuração operacional padrão. A chave anterior de idempotência é uma entrada secreta adicional opcional, usada somente durante uma rotação planejada de até sete dias; não pertence ao template normal e não deve ficar cadastrada no Coolify fora dessa janela. Não repasse segredos entre website, worker e migrations.

Na configuração operacional, retire `CONTACT_IDEMPOTENCY_PREVIOUS_SECRET` do Coolify quando não houver rotação ativa; durante a janela planejada, preserve-a até que as chaves antigas tenham expirado.

Antes do primeiro deploy, remova do Coolify as variáveis legadas abaixo se ainda estiverem cadastradas. `NEXT_PUBLIC_SITE_URL` é substituída por `SITE_URL`; `GOOGLE_BUSINESS_ACCOUNT_ID`, `GOOGLE_BUSINESS_ACCOUNT_NAME` e `GOOGLE_BUSINESS_LOCATION_ID` são substituídas pelo resource name completo em `GOOGLE_BUSINESS_LOCATION_NAME`. `SITE_PORT` não é mais necessário: o website só expõe a porta interna do container. Controles de worker, quotas e política agora são constantes internas. As variáveis locais e de teste ficam nos exemplos próprios e nunca devem ir para o Coolify:

```text
SITE_STAGE
CONTACT_ALLOWED_ORIGINS
SITE_PORT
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

```bash
SITE_URL=https://<dominio-de-staging>
```

Configuração operacional do worker, com Google desligado por padrão:

```bash
GOOGLE_REVIEWS_SYNC_ENABLED=false
```

Quando habilitada pelo responsável operacional, configure `GOOGLE_BUSINESS_LOCATION_NAME` no formato `accounts/{id}/locations/{id}`, além de `GOOGLE_BUSINESS_CLIENT_ID`, `GOOGLE_BUSINESS_CLIENT_SECRET` e `GOOGLE_BUSINESS_REFRESH_TOKEN`, somente no worker. Frequência diária, nome institucional e limite de 24 avaliações são políticas internas. O sync agenda a primeira execução se não houver cache válido, respeita a frequência persistida e não repete períodos perdidos.

`CONTACT_FORM_ENABLED=false` mantém a captação desativada por padrão. Essa flag é o único controle manual no código, além das validações técnicas; a revisão e aprovação institucional da política devem ocorrer operacionalmente antes de habilitar captação pública. O código não presume que isso ocorreu. Consulte [docs/contact-intake.md](docs/contact-intake.md) e [docs/email-delivery.md](docs/email-delivery.md). Não inclua credenciais de provedores ou Google em variáveis `NEXT_PUBLIC_*`; segredo Google, Brevo e Resend são exclusivos do worker.

No deploy padrão, o Compose constrói os três targets a partir do mesmo checkout. `golden-contadores-migrations` roda primeiro; `golden-contadores-site` e `golden-contadores-worker` só iniciam quando migration e ACLs terminam com código zero. O Compose executa novamente um serviço one-shot concluído em cada novo `up`, mesmo quando não há migration pendente; nesse caso `migrate deploy` informa que o banco está atualizado e o SQL reaplica a matriz. Se uma das duas etapas falhar, a nova inicialização dos dependentes fica bloqueada.

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 golden-contadores-migrations
docker compose logs --tail=100 golden-contadores-worker
```

O worker usa `WORKER_DATABASE_URL`, `EMAIL_NOTIFICATIONS_ENABLED`, endereços e credenciais de e-mail e a flag Google com o recurso e credenciais necessários. Essas flags controlam somente suas integrações e não impedem o processo do worker de iniciar. O site recebe apenas `DATABASE_URL` e seus próprios controles de contato; migrations recebem somente `MIGRATION_DATABASE_URL`. Para staging, configure o par `_staging` e a rede PostgreSQL isolada daquele ambiente. Consulte [docs/worker.md](docs/worker.md), [docs/email-delivery.md](docs/email-delivery.md) e [docs/google-reviews.md](docs/google-reviews.md) para diagnóstico, deploy, rollback e limitações.

### Refresh token expirado ou revogado

`invalid_grant` gera o evento sanitizado `google_reviews_credentials_invalid`, encerra o ciclo sem retries inúteis e programa cooldown de 24 horas. O log não inclui mensagem OAuth, body, token ou segredo. Um responsável que já tenha autorização para manter a integração pode verificar o estado do refresh token existente no Google Cloud Console, atualizar o secret `GOOGLE_BUSINESS_REFRESH_TOKEN` somente no worker e reiniciar/recriar esse serviço. A integração preserva o scope `https://www.googleapis.com/auth/business.manage`; esta etapa não gera nem lê tokens reais.

Se quiser subir manualmente:

```bash
docker compose up -d --build
```

## Roteiro definitivo de implantação — preparado, não executado

Este roteiro consolida os arquivos e decisões existentes. A Etapa 08D.1 não cria banco/roles, não altera Coolify, DNS, Cloudflare ou firewall e não aplica migrations reais. As execuções abaixo cabem ao proprietário do projeto e aos responsáveis autorizados por infraestrutura, privacidade e contas de provedores.

### 1. Gates e preparação

O responsável técnico deve revisar a branch e a release aprovada, confirmar Node 24 LTS e a imagem Docker, conferir `pnpm-lock.yaml` e obter autorização para mudanças na infraestrutura compartilhada. A versão corrigida HIGH de Node 24 ainda não estava disponível na consulta oficial de 8 de dezembro de 2026 às 23:24 UTC; reconsulte [Node releases](https://nodejs.org/dist/index.json) e o [aviso de segurança](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) antes de publicar. Se houver versão corrigida, atualize `.nvmrc`, `engines`, Dockerfile, CI e documentação juntos, faça os builds e smoke tests e só então prossiga. Sem patch novo, mantenha 24.23.0 localmente, mas não declare a vulnerabilidade corrigida.

### 2. PostgreSQL de staging e isolamento

O DBA autorizado deve confirmar que o cluster compartilhado tem capacidade e criar, em banco administrativo, o banco `golden_website_staging` e três roles de login sem privilégios administrativos. Pré-condição: aprovação do responsável do PostgreSQL e credenciais armazenadas no secret manager de staging.

```sql
CREATE ROLE website_migrator_staging LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE website_web_staging LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE website_worker_staging LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE DATABASE golden_website_staging OWNER website_migrator_staging;
```

Defina uma senha distinta para cada role com `\password <role>` em uma sessão interativa `psql`; não passe senha em linha de comando, Git ou log. Em produção, use somente `golden_website` e roles existentes sem sufixo. Verifique owner do banco, atributos das roles, `CONNECT`, `public` e ausência de memberships cruzados antes de conectar a aplicação. A role migrator deve ser owner do schema/objetos gerados; web e worker nunca recebem `CREATE` nem privilégios sobre `_prisma_migrations`.

Os scripts `scripts/sql/01`–`05` contêm nomes literais de produção. Para staging, transforme-os em uma pasta temporária fora do repositório, revise o diff antes de executar e remova a pasta ao terminar. Execute a partir da raiz do repositório. Exemplo no shell local do operador:

```bash
tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT
python3 - "$tmpdir" <<'PY'
from pathlib import Path
import sys

destination = Path(sys.argv[1])
replacements = {
    "golden_website": "golden_website_staging",
    "website_migrator": "website_migrator_staging",
    "website_web": "website_web_staging",
    "website_worker": "website_worker_staging",
}
names = [
    "01-production-permissions-before.sql",
    "02-production-permissions-structure.sql",
    "04-production-permissions-after-check.sql",
    "05-production-isolation-audit.sql",
]
for name in names:
    content = (Path("scripts/sql") / name).read_text(encoding="utf-8")
    for source, target in replacements.items():
        content = content.replace(source, target)
    (destination / name).write_text(content, encoding="utf-8")
PY
for file in "$tmpdir"/*.sql; do diff -u "scripts/sql/$(basename "$file")" "$file" || test "$?" -eq 1; done
```

Revise que o diff só trocou o nome do banco e as três roles. Com o banco staging já criado, o operador DBA pode executar, em sessão interativa com autenticação solicitada pelo `psql`:

```bash
psql -h "$PGHOST" -U "$PG_ADMIN_ROLE" -d golden_website_staging -X -v ON_ERROR_STOP=1 -f "$tmpdir/01-production-permissions-before.sql"
psql -h "$PGHOST" -U "$PG_ADMIN_ROLE" -d golden_website_staging -X -v ON_ERROR_STOP=1 -f "$tmpdir/02-production-permissions-structure.sql"
# Execute depois do deploy automático de migrations e permissões:
psql -h "$PGHOST" -U "$PG_ADMIN_ROLE" -d golden_website_staging -X -v ON_ERROR_STOP=1 -f "$tmpdir/04-production-permissions-after-check.sql"
psql -h "$PGHOST" -U "$PG_ADMIN_ROLE" -d golden_website_staging -X -v ON_ERROR_STOP=1 -f "$tmpdir/05-production-isolation-audit.sql"
```

`PGHOST` deve ser o endereço privado do PostgreSQL e `PG_ADMIN_ROLE` uma role administrativa autorizada; mantenha credenciais fora de argumentos, Git e logs. `MIGRATION_DATABASE_URL` do staging usa `website_migrator_staging`; o serviço Compose aplica `03` com as roles `_staging` derivadas em memória. Em produção, o mesmo serviço usa as roles sem sufixo. `03` reaplica grants/revokes idempotentemente a cada deploy e bloqueia relações, sequences, routines ou tipos novos sem classificação. Não faça `REVOKE` global de `PUBLIC CONNECT` em outros bancos compartilhados. Não versionar nem guardar as cópias temporárias.

Confirme `CONNECT` restrito ao banco previsto, `USAGE` em `public`, `CREATE` somente para migrator, ownership das nove migrations e tabela `_prisma_migrations` exclusiva da role de migration, ACLs de tabela e coluna para web/worker, sequences (o schema atual usa IDs UUID e não depende de sequences) e default privileges efetivos. Em caso de acesso cruzado herdado, pare e obtenha revisão dos responsáveis dos outros bancos antes de qualquer correção.

### 3. Backup, migration e permissões

Antes de uma migration, o operador autorizado deve confirmar backup operacional restaurável em staging e revisar o diff SQL. Não executar `prisma migrate dev`, `prisma db push` ou `prisma migrate reset` em produção. A Etapa 08C aplicou nove migrations em banco descartável; a versão atual continua com nove. No deploy padrão do Coolify, o Compose constrói e executa o serviço one-shot automaticamente:

```bash
docker compose up --build -d
```

Ele usa o target Docker `migrations`, a role `website_migrator` (ou `_staging`), somente `MIGRATION_DATABASE_URL`, a rede `postgres-private` e `restart: "no"`. A saída zero indica que migration e permissões terminaram; website e worker dependem de `service_completed_successfully`. A aplicação da matriz `03` é parte do comando do migrator e não exige `psql` nem uma ação manual. Se uma migration ou ACL falhar, o Compose não inicia os dependentes novos; preserve o backup e examine `_prisma_migrations`. Não há rollback automático garantido pelo Compose/Coolify: containers da versão anterior podem continuar ou ter sido substituídos conforme o estágio da atualização. Não reverta schema, não use `migrate resolve` sem análise e autorização do DBA e não faça downgrade automático.

### 4. Cloudflare, Traefik, domínio e Turnstile

O responsável de rede deve usar um hostname de staging dedicado e depois o domínio institucional `goldencontadores.com.br`, com Cloudflare → Traefik gerenciado pelo Coolify → container web na porta interna `3000`. Configure TLS Cloudflare em modo Full (strict), certificado válido na origem, redirecionamento HTTPS e HSTS no edge; o Next não define HSTS. Preserve o `CF-Connecting-IP` original até o website, não traduza `X-Forwarded-For` ou `X-Real-IP` em identidade confiável sem cadeia explícita e bloqueie acesso direto à origem por regra específica do serviço/rota. O Compose não publica porta do website no host. Não aplique regra global que afete o sistema fiscal.

Confirme CSP atual para Turnstile (`challenges.cloudflare.com`) e Google image host, aplique limites de borda específicos para `POST /api/contact` (16 KiB e timeout de corpo de 10 s), rate limit WAF e bypass de cache para `/api/contact`, `/api/contact/config` e `/api/reviews`. A limitação persistente do banco (600 tentativas globais por 10 min mais limites por endereço) ocorre antes do Siteverify, mas não protege o pool contra flood distribuído. O código confia em `CF-Connecting-IP` somente após validação de IP; spoofing continua possível se a origem for acessível diretamente.

Crie no Cloudflare um widget Turnstile Managed autorizado apenas para o hostname de cada ambiente. Armazene `CONTACT_TURNSTILE_SITE_KEY` e `CONTACT_TURNSTILE_SECRET_KEY` no website de staging/produção, respectivamente pública e secreta. Verifique CSP, hostname e Siteverify em staging sem habilitar formulário; falha mantém a rota fechada. Alterações DNS, firewall e Cloudflare exigem autorização do responsável e não foram feitas.

### 5. Brevo, Resend e Google

O administrador de e-mail deve confirmar nos painéis reais: plano, franquias, uso compartilhado, faturamento/overage, remetente e domínio verificados, destinatário interno, escopo das chaves, SPF, DKIM e DMARC atuais. Brevo é primário; Resend é fallback controlado. Mantenha ambas as integrações desligadas inicialmente, franquia com margem padrão de 10%, reservas e reconciliação; preserve a janela de 32 dias do Resend. O código não garante ausência de cobrança da conta e não permite assumir que a franquia local representa consumo total. Configure DNS somente após aprovação do domínio e revisão dos registros existentes. Verifique o primeiro envio apenas em staging, com destinatário sintético e autorização explícita; depois volte `EMAIL_NOTIFICATIONS_ENABLED=false`.

Para Google, o responsável autorizado deve confirmar as credenciais OAuth existentes e o resource name completo `accounts/{account}/locations/{location}` em `GOOGLE_BUSINESS_LOCATION_NAME`, scope `https://www.googleapis.com/auth/business.manage`, acesso GBP e titularidade do estabelecimento. Client ID/secret e refresh token ficam apenas no worker. Preserve API GBP v4 atual, limite de 24 avaliações, frequência diária, cache UNLOGGED de 29 dias e a ressalva contratual em [docs/google-reviews.md](docs/google-reviews.md). Não migre API, não faça chamada real nesta etapa e não permita simultaneidade entre sincronizador legado e worker novo.

### 6. Configuração Coolify e inicialização segura

Confirme que a aplicação Coolify usa somente o Compose deste repositório, com contexto na raiz do checkout e o fluxo normal de deploy Compose (sem `--profile`, `--no-deps` ou comando de start customizado que omita serviços). O fluxo padrão do Coolify executa `docker compose up -d` ou `docker compose up --build -d`; por isso todos os serviços sem profile entram no build/start. Configure o proxy para alcançar `golden-contadores-site:3000` pela rede Docker interna. O website usa target `runner`, porta `3000`, domínio do ambiente, healthcheck `/` (30 s/5 s/20 s, três tentativas), `SITE_URL` no build e runtime, `DATABASE_URL` e somente variáveis de contato. O worker usa target `worker`, sem porta publicada, rede PostgreSQL privada, healthcheck do processo, `init: true`, shutdown grace de 45 s e suas variáveis de e-mail/Google. O migrator usa target `migrations`, sem porta e somente `MIGRATION_DATABASE_URL`; não configure uma tarefa Coolify separada. Website também usa a rede default; worker e migration não recebem rede pública.

Limites declarados hoje: worker `384 MiB` e `0.50` CPU; website sem limite de memória/CPU no Compose; migrations sem limite declarado. A VPS de 2 vCPU/8 GB é compartilhada com o sistema fiscal. As médias da Etapa 08C (site 71,51 MiB repouso, 136,30 MiB pico HTTP; worker 50,32 MiB repouso) não cobrem pico simultâneo de notificações e sync; não reduza limites com base nelas. Para uma web, worker e migration simultâneos, o limite PostgreSQL calculado é 12 conexões do projeto, sem administração.

Mantenha configuração inicial segura: `CONTACT_FORM_ENABLED=false`, `EMAIL_NOTIFICATIONS_ENABLED=false`, `GOOGLE_REVIEWS_SYNC_ENABLED=false`, `GOOGLE_ANALYTICS_MEASUREMENT_ID` e `CLOUDFLARE_WEB_ANALYTICS_TOKEN` vazios até a aprovação de privacidade aplicável. Credenciais Google/Brevo/Resend pertencem somente ao worker, `MIGRATION_DATABASE_URL` somente ao serviço one-shot e o website recebe `DATABASE_URL` e seus próprios controles. `CONTACT_IDEMPOTENCY_PREVIOUS_SECRET` é exceção temporária de rotação, fora da configuração padrão. As pendências de privacidade para formulário e Analytics ficam documentadas sem variável ou constante artificial de aprovação.

O website tem healthcheck HTTP sem conexão PostgreSQL e a home deve responder mesmo sem banco. O worker não tem porta HTTP pública e mantém `LISTEN` em conexão PostgreSQL de sessão separada. O deploy padrão constrói e executa migrator, website e worker a partir do mesmo commit. A primeira inicialização dos dependentes espera migration e permissões:

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 golden-contadores-migrations
docker compose logs --tail=100 golden-contadores-worker
```

No Coolify, selecione o Compose de produção deste repositório; não crie recursos separados para worker ou migrations. Confirme a saúde dos dois serviços após o deploy. Em falha, mantenha flags de funcionalidades desligadas, recolha logs sanitizados e não encaminhe tráfego público. A dependência bloqueia a nova inicialização dos serviços; ela não garante rollback ou permanência da versão anterior. Em uma validação Compose, o website foi recriado antes das migrations e um worker inalterado permaneceu ativo durante uma migration aditiva. Portanto, containers antigos podem continuar usando o banco enquanto o schema muda. As migrations atuais não removem tabelas ou colunas nem apagam dados, mas a imagem/versão que está ativa na VPS não foi inspecionada. Mantenha migrations futuras compatíveis com a versão anterior: expanda primeiro e faça remoções/renomes em deploys posteriores, depois de retirar consumidores antigos. O enum `GOOGLE_REVIEWS_SYNC` também não deve ser emitido até todos os workers ativos entenderem o novo tipo.

### 7. SEO, smoke tests e ativação

Configure `SITE_URL` do staging em build e runtime. Somente build `NODE_ENV=production` com `SITE_URL` HTTPS válido em um hostname oficial pode indexar; canonical é `https://goldencontadores.com.br`, e `www` é normalizado. URL ausente ou inválida, staging e demais domínios recebem `noindex`, `X-Robots-Tag` e sitemap vazio. A origem do formulário deriva de `SITE_URL`, nunca de headers de request; `www` é origem permitida somente para o domínio oficial.

Antes de qualquer DNS público, o operador deve confirmar `/` 200, healthcheck, `robots.txt`, canonical, sitemap, headers CSP/HSTS, rota de configuração de contato indisponível e `GET /api/reviews` com estado vazio/sem cache. Verifique worker conectado, `docker compose ps`, ausência de portas públicas no worker, ACLs por role e amostragem `pg_stat_activity` por role/conexões ativas e ociosas; compare com o limite calculado. Não envie POST público, e-mail real ou chamada Google nesta etapa.

Ativações são decisões separadas. E-mail: confirmar painel/DNS/billing e só então teste controlado; o controle de envio pertence ao worker e jobs persistidos aguardam enquanto estiver desligado. Google: confirmar credenciais/política e habilitar no worker somente após a transição sem sincronizador legado. Formulário: a pessoa responsável da Golden deve revisar e aprovar operacionalmente política publicada, finalidade/base legal, retenção, solicitações de titulares e proteção contra abuso; nenhuma política é publicada por esta etapa nem se declara aprovação. Após essa etapa operacional, `CONTACT_FORM_ENABLED=true` é o único controle manual de captação, sujeito às validações técnicas.

### 8. Transição, observação e rollback

Antes de substituir o site, faça backup conforme a política aprovada, guarde referência da imagem/definição anterior, preserve volumes e confirme o estado do sincronizador legado. Aplique migrations aditivas sem apagar dados; implante o website novo e worker com Google/e-mail/formulário desligados; valide staging; então altere o roteamento/domínio somente com autorização. Não habilite simultaneamente o sincronizador Google legado e o novo worker.

- **Website:** reverta a rota/imagem Coolify anterior. Mantenha banco, novas tabelas, jobs, contatos e volumes. Não reverta migrations automaticamente.
- **Worker:** desabilite `GOOGLE_REVIEWS_SYNC_ENABLED` e `EMAIL_NOTIFICATIONS_ENABLED`, pare todas as instâncias do worker novo e só depois reative o sincronizador legado, se necessário. Preserve fila, cotas e estado do banco.
- **Formulário/notificações:** defina `CONTACT_FORM_ENABLED=false` e `EMAIL_NOTIFICATIONS_ENABLED=false` no worker. Não apague contatos, jobs, deliveries ou reservas.
- **Migration:** pare o deploy, preserve backup e `_prisma_migrations`, diagnostique com DBA e avance com correção revisada. Não faça `migrate reset`, `db push`, exclusão de volume ou downgrade automático.

Observe saúde HTTP, reconnects/listener, fila e jobs sanitizados, retries/cooldowns Google, uso de conexão por role, backups e logs sem conteúdo pessoal/credenciais. Alterações em produção, publicação DNS, habilitação de integrações e captação pública exigem aprovação explícita de seus responsáveis; nenhum desses procedimentos foi executado na Etapa 08D.1.
