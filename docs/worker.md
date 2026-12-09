# Worker e fila PostgreSQL

## Responsabilidades

- Next.js continua servindo o site e mantém o acesso de escrita do módulo de contatos.
- O processo Node.js do target Docker `worker` consome somente tarefas registradas em `src/modules/jobs/job-contract.ts`.
- O worker executa notificações internas de contatos e o agendamento recorrente da sincronização GBP da Golden. A integração mantém seu escopo atual e não é chamada por visitantes.
- PostgreSQL é a fonte de verdade. `LISTEN/NOTIFY` no canal fixo `golden_website_jobs` é um sinal vazio de despertar; nunca autoriza uma tarefa nem carrega dados.
- O listener usa um `pg.Client` dedicado e deve apontar diretamente ao PostgreSQL ou a um pooler em modo de sessão. Não use pooler em modo de transação para `LISTEN`.
- O processo worker lê `WORKER_DATABASE_URL`; não usa `DATABASE_URL` ou `MIGRATION_DATABASE_URL`. O pool Prisma/pg tem no máximo cinco conexões e o listener mantém uma conexão adicional. O pool usa timeout de conexão de 5s, de consulta de 20s e de statement de 15s.
- O worker não importa React nem APIs do Next.js. Não existe rota HTTP interna para comunicação entre processos.
- O Prisma Client gerado usa `moduleFormat = "cjs"` para corresponder ao JavaScript CommonJS compilado do worker; o target de runtime contém somente o cliente gerado e dependências de produção, sem a CLI Prisma.

## Transactional Outbox

`createContactRequest` valida e normaliza a entrada, inicia uma transação Prisma, consome a cota de novas submissões, insere `contact_requests`, insere `jobs` com apenas a referência UUID do contato, confirma o registro idempotente e chama `pg_notify` com payload vazio. O commit torna os registros visíveis e só então o PostgreSQL entrega a notificação. Falha em qualquer gravação reverte a transação.

`POST /api/contact` adapta o formulário ao módulo de contatos e usa uma reserva persistente antes do Siteverify. O fingerprint HMAC vincula a chave UUID aos dados normalizados; um replay confirmado retorna o recibo mínimo sem revalidar um token Turnstile já usado. `contact_request_submissions` mantém a deduplicação por sete dias e a limpeza apaga até cem registros expirados por execução. A rota não chama provedores de e-mail.

A captação fica desativada por padrão com `CONTACT_FORM_ENABLED=false`; essa é sua única ativação manual no código, junto às validações técnicas necessárias. A pessoa responsável deve revisar e aprovar a política operacionalmente antes de ativar publicamente; o código não contém uma confirmação redundante. O handler de notificação existe no worker, mas `EMAIL_NOTIFICATIONS_ENABLED` controla somente os envios. O worker inicia e mantém fila, listener e polling mesmo com e-mail e sincronização Google desligados. A rota de configuração não consulta PostgreSQL nem recebe credenciais de provedor; o site e seu healthcheck continuam disponíveis se banco, worker ou Turnstile estiverem fora do ar. Com envio desativado, notificações persistidas aguardam no outbox. Contrato, limites, proxy confiável, Turnstile, deploy e pendências operacionais de privacidade estão em [contact-intake.md](contact-intake.md).

## Modelo e estados

`jobs` guarda `job_type`, payload JSONB mínimo, `contact_request_id` opcional com FK para tarefas de contato, chave de idempotência, tentativas, agenda, lease, erro sanitizado e datas terminais. `CONTACT_NOTIFICATION` exige contato; `GOOGLE_REVIEWS_SYNC` exige payload estrito com o estabelecimento fixo e o UUID do ciclo, sem contato. Um trigger limita os tipos que cada role runtime pode inserir.

Não há estado `RETRY`: uma nova tentativa volta a `PENDING` com `run_at` futuro. Transições válidas:

| Origem | Destino | Motivo |
| --- | --- | --- |
| `PENDING` | `PROCESSING` | reserva atômica |
| `PROCESSING` | `PROCESSING` | renovação do mesmo lease e token |
| `PROCESSING` | `PENDING` | erro transitório ou reserva expirada com tentativas disponíveis |
| `PROCESSING` | `COMPLETED` | handler terminou e o token ainda possui lease válido |
| `PROCESSING` | `FAILED` | falha permanente, resultado indeterminado ou limite de tentativas |

`COMPLETED` e `FAILED` são terminais. Constraints validam o estado, os campos de lease e datas terminais, os limites de tentativas, o código de erro e a correspondência entre a referência relacional e o payload. Um trigger rejeita transições inválidas e alterações à definição imutável da tarefa.

Índices únicos protegem `idempotency_key` e o par tipo/contato. Um índice parcial permite apenas um job Google pendente/em processamento por estabelecimento. Índices parciais cobrem tarefas `PENDING` por `run_at`/criação e leases `PROCESSING` por expiração; um índice por estado e criação apoia diagnóstico.

## Idempotência e falhas

O enqueue valida o tipo e o schema Zod antes de gravar. Chave repetida com o mesmo tipo, contato e payload canônico retorna o registro existente e seu estado atual. Conteúdo incompatível gera conflito. Uma chave concluída ou definitivamente falha continua deduplicada; não reabre a tarefa nem transforma `FAILED` em sucesso.

Idempotência da criação da tarefa não torna idempotente o efeito externo de um handler. O worker assume execução *at-least-once*. Não existe garantia *exactly-once*.

Handlers futuros devem classificar explicitamente erros:

- `transient`: agenda novamente com backoff exponencial e jitter, limitado a 15 minutos;
- `permanent`: termina em `FAILED`;
- `indeterminate`: termina em `FAILED` com indicação de reconciliação e não é repetido automaticamente.

`CONTACT_NOTIFICATION` usa uma saída `deferred` específica: quota, circuito, canal administrativamente desligado e reconciliação voltam a `PENDING` com `run_at` futuro. O lease válido protege a atualização e o contador de execução do job é restaurado apenas nessa saída declarada; o histórico de tentativas de e-mail fica separado em `email_delivery_attempts`. Uma resposta indeterminada de provedor nunca seleciona o outro provedor. `GOOGLE_REVIEWS_SYNC` adia com jitter de 5s–60s, respeita `Retry-After`, conta chamadas no agendamento e encerra o ciclo após no máximo cinco tentativas; falha persistente recebe cooldown de 24h e o agendamento recorrente continua.

Erro desconhecido é indeterminado. Timeout também é indeterminado porque o efeito externo pode ter ocorrido. Stack trace, mensagem original e payload não são persistidos nem registrados. O código e a mensagem armazenados vêm de uma lista sanitizada.

O contrato `CONTACT_NOTIFICATION` contém apenas `contactRequestId`. Seu handler operacional executa exclusivamente no worker; quando `EMAIL_NOTIFICATIONS_ENABLED` estiver ausente ou `false`, o job continua persistido e é reagendado sem chamada ao provedor. Entregas, cotas, circuit breaker e limites de reconciliação estão em [email-delivery.md](email-delivery.md).

## Reserva, concorrência e recuperação

Uma transação curta seleciona até a capacidade livre com `FOR UPDATE SKIP LOCKED`, prioriza no máximo o único job Google do estabelecimento sobre o backlog e ordena os demais por `run_at`, criação e UUID. Marca `PROCESSING`, incrementa `attempts`, grava `locked_by`, token UUID novo e datas de lease com `clock_timestamp()`. O commit ocorre antes de executar o handler; uma tarefa Google lenta ocupa uma vaga, deixando as demais disponíveis para e-mail.

Cada conclusão, falha e renovação confere estado, worker, token e `locked_until > clock_timestamp()`. `locked_by` é diagnóstico; o token prova a propriedade da reserva. Renovação ocorre a cada 30s para um lease inicial de 120s. Perder ou não conseguir confirmar a renovação sinaliza cancelamento ao handler. Um efeito externo já iniciado talvez não possa ser cancelado; seu resultado exige idempotência ou reconciliação do próprio provedor.

Ao buscar a fila, o worker recupera leases expirados. Tarefa abaixo do limite volta a `PENDING`; tarefa que consumiu o limite fica `FAILED`. A reserva expirada é observável como `LEASE_EXPIRED`. Para `CONTACT_NOTIFICATION`, a mesma transação reconcilia tentativas de e-mail ainda ativas: `RESERVED` é encerrada como rejeitada antes do envio com a cota liberada; `STARTED` vira `INDETERMINATE` com cota preservada, pois a chamada externa pode ter sido aceita. Consulte [email-delivery.md](email-delivery.md) antes de qualquer decisão manual; estado indeterminado não deve ser reenviado sem confirmação do provedor. Se o worker cair, o registro permanece no banco até a recuperação. Workers futuros podem operar em paralelo: locks de linha e token, não memória local, protegem a reserva.

## LISTEN, polling e ciclo de vida

Inicialização registra handlers de evento, executa `LISTEN`, aguarda a confirmação e então faz a busca inicial. Cada reconexão repete `LISTEN` antes de buscar. Erros de conexão usam backoff exponencial com jitter (1s a 30s). O loop não usa payload recebido e agrupa sinais durante uma busca em andamento.

Um polling de segurança de 30s encontra trabalho sem notificação, criado enquanto o worker estava desligado e tarefas agendadas. Quando conhece o próximo `run_at`, agenda uma busca adicional limitada pelo intervalo de polling. Busca e reserva nunca excedem as vagas reais de concorrência; não há lote pré-reservado esperando em memória.

SIGTERM e SIGINT param novas reservas e timers de busca, mantêm renovações durante o prazo de encerramento, aguardam até 30s e sinalizam cancelamento no limite. Uma tarefa cujo efeito não foi confirmado não é liberada à força; a reserva expira para recuperação. O container concede 45s antes do SIGKILL final do Docker.

O heartbeat em `/tmp/golden-contadores-worker-health.json` registra `running`, `reconnecting`, `degraded` ou `stopping`, sem abrir porta HTTP. A healthcheck aceita reconexão transitória enquanto o loop continua atualizando o heartbeat. Um loop sem progresso por 90s ou erro interno persistente fica unhealthy. A indisponibilidade temporária do PostgreSQL é tratada pelo processo e não termina o container.

## Configuração do worker

Somente configurações que variam entre ambientes ou exigem uma decisão operacional ficam fora do código. Os parâmetros de fila ficam centralizados em `src/config/worker-env.ts`: concorrência 3, polling de 30 segundos, lease de 120 segundos, renovação de 30 segundos, cinco tentativas, backoff de 15 segundos a 15 minutos e shutdown de 30 segundos. Testes passam ajustes sintéticos explicitamente a `readWorkerEnvironment`; variáveis de processo antigas são ignoradas.

O worker recebe `WORKER_DATABASE_URL`, `EMAIL_NOTIFICATIONS_ENABLED`, `EMAIL_NOTIFICATION_TO`, `EMAIL_FROM_ADDRESS`, `BREVO_API_KEY`, `RESEND_API_KEY`, `GOOGLE_REVIEWS_SYNC_ENABLED`, `GOOGLE_BUSINESS_LOCATION_NAME`, `GOOGLE_BUSINESS_CLIENT_ID`, `GOOGLE_BUSINESS_CLIENT_SECRET` e `GOOGLE_BUSINESS_REFRESH_TOKEN`. `EMAIL_NOTIFICATIONS_ENABLED` controla somente os envios de e-mail; `GOOGLE_REVIEWS_SYNC_ENABLED` controla somente a sincronização. Nenhuma dessas flags inicia ou encerra o processo do worker, e ambas permanecem desligadas por padrão.

Políticas de e-mail ficam centralizadas no código: remetente `Golden Contadores`, Brevo 300/dia, Resend 100/dia e 3.000/mês, margem de 10%, timeout de 10 segundos e circuit breaker com cinco falhas e cooldown de cinco minutos. O Resend mantém a janela conservadora de 32 dias e as reservas persistentes. Testes de quota continuam injetando limites sintéticos diretamente no gerenciador.

Google usa frequência diária, limite de 24 avaliações e o nome institucional `Golden Contadores`. A localização é configurada uma vez como resource name completo `accounts/{account}/locations/{location}`; IDs e nomes de conta/localização em campos separados eram redundantes. `GOOGLE_*` não é lido no site ou em migrations. Em ambientes locais e testes, sync permanece desligado e não recebe credenciais.

`max_attempts` persiste o limite usado na criação do job. As políticas internas do worker mantêm a recuperação de jobs existentes e dispensam configuração externa em cada deploy.

## Permissões PostgreSQL

As operações SQL ficam separadas conforme a identidade necessária:

1. Revise `scripts/sql/01-production-permissions-before.sql` como administrador.
2. No provisionamento inicial, execute `scripts/sql/02-production-permissions-structure.sql` com uma identidade PostgreSQL administrativa autorizada. Ele ajusta somente as roles do site, o banco e o schema `public`; não redefine senhas nem concede permissões administrativas aos containers.
3. Em cada deploy, `golden-contadores-migrations` executa `prisma migrate deploy` como `website_migrator` e depois aplica `scripts/sql/03-production-permissions-after-migrations.sql` como owner dos objetos.
4. Revise `scripts/sql/04-production-permissions-after-check.sql` e `scripts/sql/05-production-isolation-audit.sql` como administrador após o provisionamento inicial e quando a matriz mudar. São consultas de auditoria, não etapas recorrentes de escrita.

`website_web` insere as colunas necessárias em contato e tarefa e lê as colunas mínimas para reservar e confirmar a chave idempotente e os buckets de rate limit. Para reviews, recebe somente `SELECT` das cinco colunas públicas de `google_reviews_snapshots`; não vê nem altera `google_reviews_schedules`, jobs, credenciais, cotas ou metadados do ciclo. O trigger impede que a role web crie `GOOGLE_REVIEWS_SYNC`. `website_worker` lê somente as colunas necessárias de `contact_requests` para montar a notificação, processa jobs e recebe `SELECT/INSERT/UPDATE/DELETE` no snapshot e `SELECT/INSERT/UPDATE` no agendamento; o trigger impede inserir jobs de notificação. Não altera nem exclui contatos, não administra a proteção contra abuso, não exclui tarefas, não acessa `_prisma_migrations` e não administra schema/roles. `website_migrator` é owner dos objetos da migration, sem `SUPERUSER`, `CREATEDB`, `CREATEROLE` ou `BYPASSRLS`.

PostgreSQL não tem privilégio `DENY`: confira privilégios herdados de `PUBLIC` e memberships antes de concluir o isolamento. Os scripts não foram executados na infraestrutura de produção.

## Coolify e implantação

Use o PostgreSQL existente em rede privada; não crie outro banco ou role em produção. Defina `POSTGRES_PRIVATE_NETWORK` como a rede Docker privada compartilhada com esse PostgreSQL. No Coolify, selecione apenas o `docker-compose.yaml` de produção e mantenha o fluxo Compose padrão para iniciar todos os serviços sem profile. Para iniciar o PostgreSQL descartável local, use explicitamente os dois arquivos com `docker compose -f docker-compose.yaml -f docker-compose.development.yaml --profile development ...`; esse overlay não deve ser carregado no Coolify.

Serviços e targets:

- `golden-contadores-site`: `Dockerfile` target `runner`, recebe `SITE_URL`, `DATABASE_URL` e os controles/segredos de contato;
- `golden-contadores-migrations`: target `migrations`, serviço one-shot sem profile, com apenas `MIGRATION_DATABASE_URL`;
- `golden-contadores-worker`: target `worker`, inicia após a conclusão bem-sucedida das migrations e recebe `WORKER_DATABASE_URL`, flags e credenciais Brevo/Resend/Google;
- PostgreSQL existente: não recriar banco, roles, senhas ou volumes.

Sequência de deploy:

1. No Coolify, pare o sincronizador antigo antes de atualizar a definição Compose; confirme que nenhuma réplica antiga continua ativa. Preserve `google_reviews_data` e o snapshot antigo durante a janela de rollback. O novo deploy não importa esse arquivo.
2. Revise o diff SQL das migrations. Elas são aplicadas antes da substituição dos dependentes e podem coexistir por alguns instantes com containers anteriores.
3. Confirme que `DATABASE_URL` chega somente ao website, `MIGRATION_DATABASE_URL` somente ao migrator e `WORKER_DATABASE_URL` somente ao worker. Configure secrets de providers e Google apenas no worker; as flags de envio e sync podem permanecer falsas sem impedir o processo de iniciar.
4. Faça o deploy padrão do Compose no Coolify. `golden-contadores-migrations` está no conjunto padrão; `depends_on: condition: service_completed_successfully` impede a inicialização dos novos website e worker até `migrate deploy` e a matriz de permissões terminarem com código zero. Em cada novo `docker compose up`, o serviço one-shot concluído é executado novamente; sem alterações de schema, Prisma informa que não há migrations pendentes e as permissões são reaplicadas.
5. Confirme os logs de `golden-contadores-migrations`, healthchecks, serviço único de worker, permissões e leituras do endpoint sem cache. A home permanece pré-renderizada e sem dependência do banco.
6. Quando a ativação operacional estiver autorizada, habilite `GOOGLE_REVIEWS_SYNC_ENABLED=true` no worker. A política diária é interna. Sem cache válido, ocorre uma sincronização inicial; depois o schedule persistido executa a cada 24 horas. Não faça a primeira sincronização por visitante nem importe JSON automaticamente.
7. Confira containers e healthcheck com `docker compose ps` e `docker compose logs --tail=100 golden-contadores-worker`. O worker não publica portas.

Para aplicar migrations em staging, use `MIGRATION_DATABASE_URL` com `website_migrator_staging` e `golden_website_staging`; o entrypoint deriva as roles `_staging` para o SQL de permissões sem gravar uma cópia nem adicionar variável de ambiente. Em desenvolvimento local, os bancos permitidos continuam com as roles locais existentes.

O worker também recebe `EMAIL_*`, `BREVO_API_KEY` e `RESEND_API_KEY`; essas variáveis não pertencem ao site ou migrations. Os limites, a chave de ativação pública sem segredo e a preparação de DNS estão em [email-delivery.md](email-delivery.md).

Configure cada URL somente no serviço correspondente; não compartilhe URL ou senha entre web, worker e migrations. Não coloque URLs de conexão em argumentos de build, `NEXT_PUBLIC_*`, imagens ou logs. A imagem do migrator usa o mesmo contexto e Dockerfile dos outros targets, mas executa somente o Prisma CLI e SQL de permissões. O fluxo Compose padrão do Coolify inclui esse serviço; não use comando customizado que o omita, remova `depends_on` ou inicie os serviços com `--no-deps`.

Compatibilidade consultada em 09/12/2026: o código upstream do Coolify no commit [`0cdea003`](https://github.com/coollabsio/coolify/blob/0cdea003be0c681baa38021f3e5087125c0ef9d9/app/Jobs/ApplicationDeploymentJob.php) usa `docker compose up --build -d` no caminho de Compose a partir do repositório; outros caminhos padrão usam `docker compose up -d`. O modo rolling-update inicia a definição nova, aguarda healthcheck e só então chama a parada da versão anterior. O serviço de migration sem profile participa de ambos os comandos. A versão e as opções da instância Coolify da Golden não foram inspecionadas; deixe o start command padrão e confirme que o runtime Compose suporta `condition: service_completed_successfully` antes do deploy.

Uma falha de migration ou ACL termina o migrator com código diferente de zero e bloqueia a inicialização dos containers dependentes novos. Compose/Coolify não fornece rollback de schema nem garante que a versão anterior será preservada. Na validação, o Compose recriou o website antes de iniciar o migrator, enquanto um worker sem alteração de imagem permaneceu ativo durante uma migration aditiva. Os containers antigos podem, portanto, continuar acessando o banco enquanto o schema muda; a versão efetiva da imagem já implantada na VPS não foi inspecionada. As migrations atuais não removem tabelas ou colunas nem apagam dados. Mantenha migrations futuras compatíveis com versões anteriores (expandir primeiro, remover depois) e não faça alterações destrutivas automaticamente. Avalie cada mudança de coluna, constraint e enum com a versão anterior em mente. O enum `GOOGLE_REVIEWS_SYNC` também não deve ser emitido enquanto houver worker antigo sem suporte.

Para rollback, desabilite a rotina Google e pare todas as instâncias do worker novo antes de voltar à imagem anterior. Se a versão anterior for reativada, use somente o sincronizador de arquivo antigo; nunca deixe os dois ativos ao mesmo tempo. Não copie automaticamente o snapshot PostgreSQL para JSON. Preserve o volume Docker antigo, as novas tabelas, o banco e as tarefas; não use reset, `db push`, `down --volumes` ou exclusão de schema. A migration é aditiva e a home antiga continuará usando seu estado vazio se não houver arquivo válido.

## Diagnóstico e manutenção

Execute `scripts/sql/jobs-queue-readonly.sql` e `scripts/sql/google-reviews-readonly.sql` como identidade administrativa autorizada. As consultas mostram estado, datas, tentativas e códigos sanitizados, sem payload, chave de idempotência, textos de reviews, autores, tokens ou URLs. O worker registra reservas, conclusão, retry, falha, expiração, perda de lease, snapshot atualizado, limpeza e próxima execução sem conteúdo pessoal ou resposta externa.

Jobs Google terminais podem permanecer para auditoria operacional e não contêm conteúdo de avaliação. O snapshot é uma única linha temporária com validade configurada de 29 dias, com margem abaixo do teto de 30 dias descrito na política consultada e é limpo pelo worker; o endpoint verifica `expires_at` independentemente da limpeza. A tabela UNLOGGED é um cache descartável: o schedule e a fila continuam duráveis e o worker repõe o cache quando estiver ausente.

## Próxima etapa

A Etapa 05 conectou o formulário ao backend HTTP com idempotência da submissão, Turnstile, rate limit, validação de origem, limites de corpo e estados acessíveis. A Etapa 06 adicionou entrega persistente com Brevo e fallback controlado para Resend; a ativação pública do formulário requer revisão operacional prévia da política e uso de `CONTACT_FORM_ENABLED`. A Etapa 07 unifica essa entrega com a sincronização GBP existente; a ressalva contratual continua em [google-reviews.md](google-reviews.md) e não é resolvida pela alteração de armazenamento.
