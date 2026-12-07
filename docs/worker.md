# Worker e fila PostgreSQL

## Responsabilidades

- Next.js continua servindo o site e mantém o acesso de escrita do módulo de contatos.
- O processo Node.js do target Docker `worker` consome somente tarefas registradas em `src/modules/jobs/job-contract.ts`.
- PostgreSQL é a fonte de verdade. `LISTEN/NOTIFY` no canal fixo `golden_website_jobs` é um sinal vazio de despertar; nunca autoriza uma tarefa nem carrega dados.
- O listener usa um `pg.Client` dedicado e deve apontar diretamente ao PostgreSQL ou a um pooler em modo de sessão. Não use pooler em modo de transação para `LISTEN`.
- O processo worker lê `WORKER_DATABASE_URL`; não usa `DATABASE_URL` ou `MIGRATION_DATABASE_URL`. O pool Prisma/pg tem no máximo cinco conexões e o listener mantém uma conexão adicional. O pool usa timeout de conexão de 5s, de consulta de 20s e de statement de 15s.
- O worker não importa React nem APIs do Next.js. Não existe rota HTTP interna para comunicação entre processos.
- O Prisma Client gerado usa `moduleFormat = "cjs"` para corresponder ao JavaScript CommonJS compilado do worker; o target de runtime contém somente o cliente gerado e dependências de produção, sem a CLI Prisma.

## Transactional Outbox

`createContactRequest` valida e normaliza a entrada, inicia uma transação Prisma, consome a cota de novas submissões, insere `contact_requests`, insere `jobs` com apenas a referência UUID do contato, confirma o registro idempotente e chama `pg_notify` com payload vazio. O commit torna os registros visíveis e só então o PostgreSQL entrega a notificação. Falha em qualquer gravação reverte a transação.

`POST /api/contact` adapta o formulário ao módulo de contatos e usa uma reserva persistente antes do Siteverify. O fingerprint HMAC vincula a chave UUID aos dados normalizados; um replay confirmado retorna o recibo mínimo sem revalidar um token Turnstile já usado. `contact_request_submissions` mantém a deduplicação por sete dias e a limpeza apaga até cem registros expirados por execução. A rota não chama provedores de e-mail.

A captação segue bloqueada: `CONTACT_FORM_ENABLED` e `CONTACT_NOTIFICATION_CHANNEL_CONFIGURED` começam `false`, e a aprovação de privacidade permanece desligada no código. O handler de notificação existe no worker, com envio desativado por padrão. A rota de configuração não consulta PostgreSQL nem recebe credenciais de provedor; o site e seu healthcheck continuam disponíveis se banco, worker ou Turnstile estiverem fora do ar. Contrato, limites, proxy confiável, Turnstile, deploy e pendências de privacidade estão em [contact-intake.md](contact-intake.md).

## Modelo e estados

`jobs` guarda `job_type`, payload JSONB mínimo, `contact_request_id` com FK, chave de idempotência, tentativas, agenda, lease, erro sanitizado e datas terminais. O relacionamento com o contato é uma coluna UUID com FK; JSON não é usado para consultas ou como relação principal.

Não há estado `RETRY`: uma nova tentativa volta a `PENDING` com `run_at` futuro. Transições válidas:

| Origem | Destino | Motivo |
| --- | --- | --- |
| `PENDING` | `PROCESSING` | reserva atômica |
| `PROCESSING` | `PROCESSING` | renovação do mesmo lease e token |
| `PROCESSING` | `PENDING` | erro transitório ou reserva expirada com tentativas disponíveis |
| `PROCESSING` | `COMPLETED` | handler terminou e o token ainda possui lease válido |
| `PROCESSING` | `FAILED` | falha permanente, resultado indeterminado ou limite de tentativas |

`COMPLETED` e `FAILED` são terminais. Constraints validam o estado, os campos de lease e datas terminais, os limites de tentativas, o código de erro e a correspondência entre a referência relacional e o payload. Um trigger rejeita transições inválidas e alterações à definição imutável da tarefa.

Índices únicos protegem `idempotency_key` e o par tipo/contato. Índices parciais cobrem tarefas `PENDING` por `run_at`/criação e leases `PROCESSING` por expiração; um índice por estado e criação apoia diagnóstico.

## Idempotência e falhas

O enqueue valida o tipo e o schema Zod antes de gravar. Chave repetida com o mesmo tipo, contato e payload canônico retorna o registro existente e seu estado atual. Conteúdo incompatível gera conflito. Uma chave concluída ou definitivamente falha continua deduplicada; não reabre a tarefa nem transforma `FAILED` em sucesso.

Idempotência da criação da tarefa não torna idempotente o efeito externo de um handler. O worker assume execução *at-least-once*. Não existe garantia *exactly-once*.

Handlers futuros devem classificar explicitamente erros:

- `transient`: agenda novamente com backoff exponencial e jitter, limitado a 15 minutos;
- `permanent`: termina em `FAILED`;
- `indeterminate`: termina em `FAILED` com indicação de reconciliação e não é repetido automaticamente.

`CONTACT_NOTIFICATION` usa uma saída `deferred` específica: quota, circuito, canal administrativamente desligado e reconciliação voltam a `PENDING` com `run_at` futuro. O lease válido protege a atualização e o contador de execução do job é restaurado apenas nessa saída declarada; o histórico de tentativas de e-mail fica separado em `email_delivery_attempts`. Uma resposta indeterminada de provedor nunca seleciona o outro provedor.

Erro desconhecido é indeterminado. Timeout também é indeterminado porque o efeito externo pode ter ocorrido. Stack trace, mensagem original e payload não são persistidos nem registrados. O código e a mensagem armazenados vêm de uma lista sanitizada.

O contrato `CONTACT_NOTIFICATION` contém apenas `contactRequestId`. Seu handler operacional executa exclusivamente no worker; quando `EMAIL_NOTIFICATIONS_ENABLED` estiver ausente ou `false`, o job continua persistido e é reagendado sem chamada ao provedor. Entregas, cotas, circuit breaker e limites de reconciliação estão em [email-delivery.md](email-delivery.md).

## Reserva, concorrência e recuperação

Uma transação curta seleciona até a capacidade livre com `FOR UPDATE SKIP LOCKED`, ordenada por `run_at`, criação e UUID, marca `PROCESSING`, incrementa `attempts`, grava `locked_by`, token UUID novo e datas de lease com `clock_timestamp()`. O commit ocorre antes de executar o handler.

Cada conclusão, falha e renovação confere estado, worker, token e `locked_until > clock_timestamp()`. `locked_by` é diagnóstico; o token prova a propriedade da reserva. Renovação ocorre a cada 30s para um lease inicial de 120s. Perder ou não conseguir confirmar a renovação sinaliza cancelamento ao handler. Um efeito externo já iniciado talvez não possa ser cancelado; seu resultado exige idempotência ou reconciliação do próprio provedor.

Ao buscar a fila, o worker recupera leases expirados. Tarefa abaixo do limite volta a `PENDING`; tarefa que consumiu o limite fica `FAILED`. A reserva expirada é observável como `LEASE_EXPIRED`. Se o worker cair, o registro permanece no banco até a recuperação. Workers futuros podem operar em paralelo: locks de linha e token, não memória local, protegem a reserva.

## LISTEN, polling e ciclo de vida

Inicialização registra handlers de evento, executa `LISTEN`, aguarda a confirmação e então faz a busca inicial. Cada reconexão repete `LISTEN` antes de buscar. Erros de conexão usam backoff exponencial com jitter (1s a 30s). O loop não usa payload recebido e agrupa sinais durante uma busca em andamento.

Um polling de segurança de 30s encontra trabalho sem notificação, criado enquanto o worker estava desligado e tarefas agendadas. Quando conhece o próximo `run_at`, agenda uma busca adicional limitada pelo intervalo de polling. Busca e reserva nunca excedem as vagas reais de concorrência; não há lote pré-reservado esperando em memória.

SIGTERM e SIGINT param novas reservas e timers de busca, mantêm renovações durante o prazo de encerramento, aguardam até 30s e sinalizam cancelamento no limite. Uma tarefa cujo efeito não foi confirmado não é liberada à força; a reserva expira para recuperação. O container concede 45s antes do SIGKILL final do Docker.

O heartbeat em `/tmp/golden-contadores-worker-health.json` registra `running`, `reconnecting`, `degraded` ou `stopping`, sem abrir porta HTTP. A healthcheck aceita reconexão transitória enquanto o loop continua atualizando o heartbeat. Um loop sem progresso por 90s ou erro interno persistente fica unhealthy. A indisponibilidade temporária do PostgreSQL é tratada pelo processo e não termina o container.

## Configurações do worker

As variáveis são lidas em `src/config/worker-env.ts`; apenas `WORKER_DATABASE_URL` é segredo.

| Variável | Default | Limites |
| --- | ---: | --- |
| `WORKER_CONCURRENCY` | `3` | 1–16 |
| `WORKER_POLL_INTERVAL_MS` | `30000` | 100–300000 |
| `WORKER_LEASE_DURATION_MS` | `120000` | 1000–900000 |
| `WORKER_LEASE_RENEW_INTERVAL_MS` | `30000` | pelo menos 3× menor que o lease |
| `WORKER_MAX_ATTEMPTS` | `5` | 1–100 |
| `WORKER_RETRY_BASE_DELAY_MS` | `15000` | 100–900000 |
| `WORKER_RETRY_MAX_DELAY_MS` | `900000` | entre o base e 900000 |
| `WORKER_SHUTDOWN_TIMEOUT_MS` | `30000` | 1000–300000 |

`max_attempts` e o tipo persistem a política usada na criação. `WORKER_MAX_ATTEMPTS` atua como limite operacional adicional; configure o mesmo valor em todas as instâncias.

## Permissões PostgreSQL

Os scripts SQL são deliberadamente separados das migrations:

1. Revise `scripts/sql/01-production-permissions-before.sql` como administrador.
2. Execute `scripts/sql/02-production-permissions-structure.sql` no banco `golden_website` com as identidades administrativas autorizadas. Ele ajusta somente roles do site, banco e schema `public` desse banco; não redefine senhas.
3. Execute a migration pela role `website_migrator`.
4. Execute `scripts/sql/03-production-permissions-after-migrations.sql` conectado como `website_migrator`.
5. Revise `scripts/sql/04-production-permissions-after-check.sql` e `scripts/sql/05-production-isolation-audit.sql` como administrador.

`website_web` insere as colunas necessárias em contato e tarefa e lê as colunas mínimas para reservar e confirmar a chave idempotente e os buckets de rate limit. Não administra entregas, tentativas, cotas ou estado dos provedores. `website_worker` lê somente as colunas necessárias de `contact_requests` para montar a notificação e administra as estruturas de job/e-mail; não altera nem exclui contatos, não administra a proteção contra abuso, não insere ou exclui tarefas, não acessa `_prisma_migrations` e não administra schema/roles. `website_migrator` é owner dos objetos da migration, sem `SUPERUSER`, `CREATEDB`, `CREATEROLE` ou `BYPASSRLS`.

PostgreSQL não tem privilégio `DENY`: confira privilégios herdados de `PUBLIC` e memberships antes de concluir o isolamento. Os scripts não foram executados na infraestrutura de produção.

## Coolify e implantação

Use o PostgreSQL existente em rede privada; não crie outro banco ou role. Defina `POSTGRES_PRIVATE_NETWORK` como a rede Docker privada compartilhada com esse PostgreSQL. O serviço de desenvolvimento local também usa essa rede externa; crie a rede somente no ambiente local descartável ou configure o nome adequado.

Serviços e targets:

- `golden-contadores-site`: `Dockerfile` target `runner`, recebe apenas `DATABASE_URL`;
- `golden-contadores-migrations`: target `migrations`, serviço one-shot com apenas `MIGRATION_DATABASE_URL`;
- `golden-contadores-worker`: target `worker`, perfil Compose `worker`, recebe apenas `WORKER_DATABASE_URL` e opções `WORKER_*`;
- `golden-contadores-reviews-sync`: permanece como está e mantém suas credenciais Google isoladas.

Sequência de deploy:

1. Revise a migration aditiva e os resultados administrativos anteriores.
2. Execute o serviço one-shot de migrations: `docker compose --profile migrations run --build --rm golden-contadores-migrations`.
3. Aplique o script `03` e confira os scripts `04`/`05`.
4. Inicie o site: `docker compose up -d --build golden-contadores-site golden-contadores-reviews-sync`.
5. Inicie o worker depois do schema e das permissões: `docker compose --profile worker up -d --build golden-contadores-worker`.
6. Verifique containers e healthcheck com `docker compose ps` e `docker compose --profile worker logs --tail=100 golden-contadores-worker`. O worker não publica portas.

O worker também recebe `EMAIL_*`, `BREVO_API_KEY` e `RESEND_API_KEY`; essas variáveis não pertencem ao site, migrations ou sincronizador. Os limites, a chave de ativação pública sem segredo e a preparação de DNS estão em [email-delivery.md](email-delivery.md).

Configure cada URL somente no serviço correspondente; não compartilhe URL ou senha entre web, worker e migrations. Não coloque URLs de conexão em argumentos de build, `NEXT_PUBLIC_*`, imagens ou logs. Coolify não é alterado por esta etapa.

Para rollback de aplicação, pare o worker e retorne a imagem web anterior. A migration é aditiva: preserve banco, objetos e tarefas; não use reset, `db push` ou exclusão de schema. Tarefas pendentes permanecem para a próxima versão compatível.

## Diagnóstico e manutenção

Execute `scripts/sql/jobs-queue-readonly.sql` como identidade administrativa autorizada. As consultas mostram estado, idade, tentativas e códigos sanitizados, sem payload, chave de idempotência ou contato. O worker registra reservas, conclusão, retry, falha, expiração, perda de lease e reconexão, sem dados pessoais ou URLs.

Não há limpeza automática, retenção aprovada ou reprocessamento administrativo. Manter um `COMPLETED`/`FAILED` preserva deduplicação. Excluir um job remove essa proteção e a FK também impede excluir seu contato enquanto o registro existir. Defina retenção e procedimento coordenado antes de qualquer limpeza futura.

## Próxima etapa

A Etapa 05 conectou o formulário ao backend HTTP com idempotência da submissão, Turnstile, rate limit, validação de origem, limites de corpo e estados acessíveis. A Etapa 06 adicionou entrega persistente com Brevo e fallback controlado para Resend; a ativação pública ainda requer aprovação de privacidade e operação explícita. A próxima etapa é persistência/sincronização de avaliações dentro das políticas oficiais do Google.
