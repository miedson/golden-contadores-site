# Avaliações Google: integração existente e operação

**Fontes oficiais consultadas:** 7 de dezembro de 2026.
**Decisão do proprietário:** preservar a integração Google Business Profile existente para a Golden e sua apresentação no próprio site institucional. A finalidade, o estabelecimento, a API e a autenticação permanecem os mesmos. A evolução local para PostgreSQL e worker está aprovada como mudança arquitetural; ela não amplia a finalidade nem representa autorização adicional do Google.

As páginas oficiais consultadas não esclarecem expressamente se a publicação pública das avaliações neste cenário é permitida. Essa ressalva permanece registrada abaixo. Ela não é uma restrição específica ao PostgreSQL e não foi transformada em bloqueio genérico à implementação técnica. Nenhuma credencial real foi lida e nenhuma chamada real ao Google foi feita durante esta etapa; testes usam respostas simuladas.

## Integração preservada

- API: Google Business Profile API v4, `accounts.locations.reviews.list`, em `https://mybusiness.googleapis.com/v4/{account}/locations/{location}/reviews`.
- Autenticação: OAuth 2.0 com o refresh token existente e scope `https://www.googleapis.com/auth/business.manage`. Não usa API key. Esta etapa não gera tokens nem altera o método de autenticação.
- Estabelecimento: resource name completo da localização atual, `accounts/{account}/locations/{location}`, em `GOOGLE_BUSINESS_LOCATION_NAME`. Nenhum identificador real está versionado.
- Consulta: até 24 reviews em uma página, `orderBy=updateTime desc`; não acompanha `nextPageToken` e não acrescenta chamadas por visitante.
- Conta e local: os nomes de recurso ou IDs existentes são obrigatórios quando a rotina está habilitada. O worker não descobre contas nem locais chamando outras APIs; a integração usa OAuth e o endpoint GBP v4 `reviews.list`.
- Frequência: uma sincronização a cada 24 horas após sucesso, como política interna.
- Atributos do site: `GET /api/reviews`, carregamento sob demanda ao aproximar a seção da viewport, `Cache-Control: private, no-store`, atribuição Google e estado vazio sem nota/contagem fictícia.

Não se usa Places API, scraping, widget de terceiros ou outro estabelecimento. O mecanismo de OAuth e a finalidade não foram ampliados.

## Investigação oficial mantida

| Fonte | Resultado registrado na consulta de 07/12/2026 |
| --- | --- |
| [Políticas das Business Profile APIs](https://developers.google.com/my-business/content/policies?hl=en) | Uso descrito para criar, administrar e reportar listings próprios ou autorizados; conteúdo temporário limitado a até 30 dias, armazenado com segurança, sem manipulação/agregação e para melhorar o projeto; manter atribuição fornecida pelo Google e não sugerir parceria ou endosso. |
| [Termos das Business Profile APIs](https://developers.google.com/my-business/content/terms?hl=en) e [termos de Business Profile](https://support.google.com/business/answer/9292476?hl=en) | Aplicam os termos de Business Profile, políticas de API e Google APIs Terms; os termos de Business Profile têm precedência. A pesquisa não encontrou concessão explícita para republicar reviews de usuários em um site comercial próprio. |
| [Método `reviews.list`](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews/list?hl=en) e [recurso Review](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews?hl=en) | Lista paginada com páginas de até 50; aceita ordenação `rating`, `rating desc` e `updateTime desc`; traz reviews, média, total e token de próxima página. Reviewer pode ser anônimo; nome/foto aparecem quando não anônimo. O recurso não inclui URI de perfil do autor. |
| [Quotas GBP](https://developers.google.com/my-business/content/limits?hl=en) | Quota zero significa que o projeto ainda não recebeu acesso e deve solicitar Basic API Access. A página informa 300 QPM para algumas APIs/categorias, mas não publica limite diário específico para este endpoint v4. |
| [Preço GBP](https://developers.google.com/my-business/content/pricing?hl=en) | A documentação consultada informa disponibilidade sem tarifa para usuários registrados. Não publica SKU, custo por chamada, franquia paga ou exigência de billing para o endpoint usado. Não houve alteração de billing. |
| [Google APIs Terms of Service](https://developers.google.com/terms?hl=en) | Define limites de API e prevê que uso acima deles pode depender de consentimento expresso e termos/cobranças adicionais. |
| [Google Maps Platform Terms](https://cloud.google.com/maps-platform/terms) e [termos específicos](https://cloud.google.com/maps-platform/terms/maps-service-terms) | As condições de conteúdo Maps proíbem copiar/salvar reviews fora das exceções documentadas. Essas regras pertencem à Maps Platform e não substituem a política específica da GBP API. |

A exceção de cache GBP e os limites de finalidade são regras distintas. As fontes não deixam explícito se o site comercial da Golden pode publicar o conteúdo retornado no cenário descrito. A decisão do proprietário preserva o uso atual, mas não converte essa incerteza em uma conclusão contratual. A substituição do arquivo por PostgreSQL não muda, por si só, o propósito da integração; a investigação não encontrou uma regra da GBP API que diferencie o cache temporário por meio de armazenamento JSON versus PostgreSQL. A ressalva continua documentada sem impedir a evolução técnica local solicitada.

## Arquitetura atual da etapa

- O worker unificado executa `GOOGLE_REVIEWS_SYNC` junto com `CONTACT_NOTIFICATION`, usando a fila persistente, `LISTEN/NOTIFY`, polling de 30s, leases, fencing tokens e graceful shutdown existentes.
- Um schedule PostgreSQL normal mantém `enabled`, intervalo, próxima execução, último sucesso/tentativa, tentativas do ciclo e estado/código sanitizado. Jobs de reviews não referenciam contatos.
- O estabelecimento tem no máximo um job Google pendente/em execução. O monitor enfileira um único ciclo devido; períodos perdidos são consolidados e não viram uma sequência de consultas.
- Jobs Google recebem prioridade somente sobre o backlog para que notificações não os atrasem indefinidamente. A concorrência global continua três; uma sincronização lenta ocupa uma vaga e preserva duas para notificações.
- Sincronização real está desligada por padrão em local/teste com `GOOGLE_REVIEWS_SYNC_ENABLED=false`. Configuração desativada não exige nem lê credenciais Google.
- A chamada acontece somente no handler de job; `GET /api/reviews` não chama o Google, não cria job e não faz polling no navegador.

### Validação, retentativas e logs

O cliente usa `fetch` nativo, timeout explícito de 15s por chamada, `redirect: manual`, validação Zod da resposta e classificação de erro sem armazenar corpo externo. OAuth inválido (`invalid_grant`) é falha permanente naquele ciclo e recebe cooldown; respostas 429/5xx e falhas de rede são adiadas. `Retry-After` é respeitado; backoff local usa jitter entre 5s e 60s. O contador persistente limita o ciclo a cinco tentativas; falha persistente agenda novo ciclo após cooldown de 24h. O schedule continua ativo após sucesso ou falha.

`review.comment`, `reviewer.displayName` e as notas permanecem sem alterações no snapshot; notas enumeradas são mapeadas para o número exibido. Campos de resposta do proprietário e demais dados não usados na apresentação não são armazenados. URL de foto, se existente, é mantida somente se HTTPS em `*.googleusercontent.com`; o browser requisita a imagem diretamente. A camada de apresentação pode selecionar um trecho claramente identificado como português antes de exibir ou truncar o comentário, sem atualizar o snapshot.

O recurso `Review` consultado expõe um único campo `comment`; este cliente não pede uma tradução por `languageCode`, e o snapshot mantém o comentário em um único campo `text`. O comentário pode conter trechos concatenados com marcadores explícitos, mas o contrato não oferece campos separados para original e tradução. `getPortugueseGoogleReviewText` reconhece marcadores conhecidos de tradução e de texto original, escolhe um trecho que apresenta sinais claros de português e remove apenas espaços das bordas do recorte. Sem separador reconhecido, preserva o texto recebido; se não conseguir identificar português, preserva o trecho original indicado pelo marcador ou o primeiro trecho disponível. Cards e diálogo usam a mesma função. A função não altera o snapshot e não traduz, reescreve ou resume comentários. A atribuição visual existente ao Google, o autor, a data e o link para as avaliações são mantidos; esta seleção de texto não resolve a ressalva contratual descrita nesta página.

Os logs são estruturados e sanitizados. Registram início, sucesso, adiamento, falha, credencial inválida, rate limit, snapshot atualizado/expirado/limpo, tentativas e próxima execução. Não registram resposta externa, comentário, nome, token, client secret, segredo de e-mail ou URL de conexão.

## Cache temporário PostgreSQL

`google_reviews_snapshots` é uma tabela `UNLOGGED` com uma linha por chave interna `golden-contadores`, JSONB sanitizado, `fetched_at`, `expires_at` e `format_version`. Cada sincronização válida substitui a linha inteira em uma transação curta e atômica. A chamada externa ocorre antes da transação. Resposta inválida, incompleta, timeout ou falha não substitui o snapshot anterior. Resposta válida vazia pode substituir o snapshot por `reviews: []` e contagem/média efetivamente retornadas.

O prazo de apresentação e expiração no banco é de **29 dias após obtenção**, com margem em relação ao limite de até 30 dias indicado na política consultada. O leitor público também rejeita registros mais antigos mesmo que `expires_at` esteja inconsistente, e a constraint do PostgreSQL impede persistir uma validade superior a 29 dias. O endpoint compara `expires_at` e `fetched_at` antes de responder, mesmo se o worker estiver parado. Quando o worker está ativo, remove linhas vencidas na inicialização e, no máximo, uma vez por hora; se o worker parar, a limpeza física aguarda sua recuperação, mas o endpoint deixa de apresentar conteúdo expirado. Se o snapshot UNLOGGED estiver ausente após crash/recuperação ou vencido, o monitor agenda uma única sincronização antecipada, respeitando cooldown e ciclo ativo. Em 8 de dezembro de 2026, essa recuperação foi validada com integração habilitada, PostgreSQL descartável e GBP simulado: após SIGKILL, listener e worker reconectaram e um snapshot novo foi publicado em 614 ms depois de a ausência ser observada; endpoint e schedule diário foram conferidos. Essa evidência local não configura backups nem autoriza sync em produção. Não há tabela individual por review, cópia histórica, importação automática de JSON nem retenção permanente.

`UNLOGGED` é apropriada para um cache reconstruível: o conteúdo não entra no WAL nem é enviado a standby; após crash o cache pode ficar vazio. Isso não prova que backups lógicos, snapshots de disco ou cópias físicas não retenham páginas do cache. O schedule e os jobs são tabelas normais e continuam duráveis. Backups lógicos devem manter o schema e excluir dados desta tabela, por exemplo:

```bash
pg_dump --exclude-table-data=public.google_reviews_snapshots --format=custom --file=golden-website.dump golden_website
```

Não exclua contatos, jobs, entregas, tentativas, cotas ou tabelas do schedule. PostgreSQL não faz apagamento físico imediato ao deletar uma linha, e backups/snapshots podem conservar versões anteriores. O workflow de backup real não foi inspecionado. Na Etapa 08D.2, confirme se backups lógicos excluem os dados dessa tabela e determine, com margem de segurança abaixo do limite aplicável, a retenção e expiração de backups físicos, WAL arquivado, réplicas e snapshots de disco. Restaure um backup de teste e confirme que o cache temporário não é reapresentado além do prazo. Até essa evidência existir, o prazo de retenção de cópias de backup permanece pendente e o sync não deve ser habilitado em produção.

## Variáveis e permissões

Configuração externa mínima do worker:

```text
GOOGLE_REVIEWS_SYNC_ENABLED=false
GOOGLE_BUSINESS_LOCATION_NAME=
GOOGLE_BUSINESS_CLIENT_ID=
GOOGLE_BUSINESS_CLIENT_SECRET=
GOOGLE_BUSINESS_REFRESH_TOKEN=
```

O Compose passa estas variáveis apenas a `golden-contadores-worker`. O website recebe `DATABASE_URL`; migrations recebem `MIGRATION_DATABASE_URL`; worker recebe `WORKER_DATABASE_URL`. Não compartilhe URLs, client secrets ou refresh tokens. Nunca use `NEXT_PUBLIC_*`, argumentos de build, bundle cliente ou logs.

Quando o sync estiver habilitado, configure `GOOGLE_BUSINESS_LOCATION_NAME` com o resource name completo já usado pela integração e as três credenciais OAuth no worker. O nome da Golden, o limite de 24 avaliações e a frequência diária são constantes internas. Conta e localização separadas por ID/nome eram redundantes porque o endpoint de reviews precisa apenas do resource name completo. O worker não faz descoberta automática de recursos nem chama as APIs de gerenciamento de contas/localizações.

Antes do primeiro deploy, confira o resource name atualmente cadastrado no Coolify antes de remover as variáveis antigas de conta/localização; não altere nem migre segredos sem autorização específica.

`website_web` tem somente `SELECT` nas colunas `establishment_key`, `snapshot`, `fetched_at`, `expires_at` e `format_version`. Não lê nem escreve schedule, conteúdo operacional ou jobs Google. `website_worker` gerencia snapshot e schedule, insere o job Google e mantém as permissões já necessárias para contatos/e-mails; triggers impedem web de criar job Google e worker de criar notificação de contato. Nenhuma role runtime administra schema, roles ou `_prisma_migrations`.

Migrations aditivas:

- `20261208110000_google_reviews_job_type`: acrescenta `GOOGLE_REVIEWS_SYNC` ao enum.
- `20261208111000_google_reviews_worker_cache`: torna `contact_request_id` opcional somente para o contrato Google, cria snapshot UNLOGGED, schedule, índices e trigger por role.

Não use `prisma db push` em implantação e não execute essas migrations em produção sem a janela operacional aprovada.

## Compose, transição e rollback

O Compose padrão inicia website, worker e `golden-contadores-migrations`; o migrator é one-shot, sem profile ou política de restart. Em cada deploy, ele aplica `prisma migrate deploy` e o SQL idempotente de permissões. Website e worker só iniciam após sucesso de ambos. O serviço `golden-contadores-reviews-sync`, target Docker `reviews-sync`, scripts do arquivo e pacote exclusivo foram removidos. O volume antigo não é montado nem removido automaticamente pelo Compose novo.

Antes de atualizar a definição Compose, pare o sincronizador antigo e confirme que não há réplica antiga em execução. Não execute `down --volumes` nem apague snapshot/volume. Revise as migrations no banco descartável; durante o deploy, migrations são aplicadas antes da substituição dos serviços dependentes e uma versão anterior ainda pode estar ativa por parte da operação. Use alterações compatíveis com as versões anteriores. Coolify/Compose não garante rollback automático nem preservação da imagem anterior quando há falha; mantenha logs e estado do banco para decisão operacional. Com `GOOGLE_REVIEWS_SYNC_ENABLED=false`, confirme healthcheck, permissões e endpoint vazio sem cache. A home continua pré-renderizada e não exige PostgreSQL/worker para responder.

Configure credenciais apenas no worker e habilite o sync quando a operação for escolhida. Não importe automaticamente `google-reviews.json`: com cache ausente, o worker faz uma sincronização atual e persiste a próxima execução. Para rollback de aplicação, desabilite o sync e pare as instâncias do worker novo antes de reativar o sincronizador anterior. Não execute ambos, não copie automaticamente o snapshot PostgreSQL para JSON e preserve as tabelas, jobs, banco e volume legado.

Consultas administrativas sanitizadas estão em [../scripts/sql/google-reviews-readonly.sql](../scripts/sql/google-reviews-readonly.sql); ACLs e transição do worker estão em [worker.md](worker.md). A seção mantém as cores e composição aprovadas, usa cartões inteiros como controles de leitura e apresenta somente o comentário único retornado pelo contrato atual.
