# Golden Contadores Site

Projeto Next.js institucional da Golden Contadores.

## Arquitetura

- A interface usa Next.js App Router e React, com Server Components por padrão e Client Components apenas para interações de navegador.
- A home é pré-renderizada. A rota dinâmica `/api/reviews` lê o snapshot local e devolve somente dados públicos com `Cache-Control: private, no-store`; o navegador busca as avaliações quando a seção entra em tela.
- O sincronizador Google continua separado da aplicação web e mantém o snapshot em arquivo compartilhado. A visita à página não chama a API do Google.
- A direção aprovada para as próximas etapas é um monólito modular com worker Node.js independente, PostgreSQL, Prisma, Zod e fila persistente no PostgreSQL. `LISTEN/NOTIFY` será apenas um sinal para acordar o worker, com conexão dedicada que preserve a sessão.
- Brevo será o provedor principal de e-mail e Resend o fallback controlado. Bancos, usuários, credenciais e migrações de staging e produção serão isolados.
- PostgreSQL, Prisma, persistência de contatos e fila ainda não estão implementados. Não adicionar Redis, RabbitMQ, Fastify, integração Zappy ou Instagram.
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
pnpm reviews:ensure
pnpm reviews:sync
```

## Reviews do Google

O servidor lê uma cópia pública e sanitizada das avaliações a partir de um arquivo JSON local. A rota dinâmica `/api/reviews` retorna apenas esse snapshot com `Cache-Control: private, no-store`; o navegador a consulta quando a seção fica visível. A atualização continua isolada no worker; visitas à página não chamam a API do Google.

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
- o worker consulta a API uma vez por dia e mantém o snapshot público atualizado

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

Arquivos adicionados para deploy:

- `Dockerfile`
- `docker-compose.yaml`
- `.dockerignore`

O compose sobe dois serviços:

- `golden-contadores-site`: aplicação Next.js
- `golden-contadores-reviews-sync`: rotina diária de atualização das avaliações

Ambos compartilham um volume interno com o JSON de reviews.

Boas práticas para produção:

- cadastre `GOOGLE_BUSINESS_CLIENT_SECRET` e `GOOGLE_BUSINESS_REFRESH_TOKEN` como secrets/envs no Coolify, nunca em arquivos `.env*` no repositório
- em caso de falha no sync, o worker registra o erro e tenta novamente após 10 minutos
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

O sync roda uma vez a cada 24h dentro do container worker.

Se o sync falhar, o worker registra o erro e tenta novamente após 10 minutos, evitando loop agressivo de restart.

O formulário de contato é demonstrativo e não envia, salva ou registra dados. Em produção, a ação de envio permanece desativada enquanto não houver uma integração real aprovada. Não inclua credenciais Google em variáveis `NEXT_PUBLIC_*`; os segredos pertencem apenas ao ambiente do worker de avaliações.

### Refresh token expirado ou revogado

Se o worker registrar:

```text
Failed to obtain Google OAuth access token: Token has been expired or revoked.
```

o `GOOGLE_BUSINESS_REFRESH_TOKEN` salvo em produção não é mais aceito pelo Google. Retry não resolve esse caso; é preciso gerar um novo refresh token e atualizar o secret no Coolify.

Checklist:

- confirme no Google Cloud Console se a tela de consentimento OAuth não está com publicação `Testing` para usuário externo; nesse modo, refresh tokens podem expirar em 7 dias
- gere um novo token OAuth com `access_type=offline` e scope `https://www.googleapis.com/auth/business.manage`
- atualize `GOOGLE_BUSINESS_REFRESH_TOKEN` no Coolify
- reinicie o serviço `golden-contadores-reviews-sync`

Quando esse erro acontece, o worker registra a mensagem e para de chamar a API do Google até o serviço ser reiniciado.

Nos logs, procure por:

```text
[GOOGLE_REVIEWS_SYNC_DISABLED]
```

Outras causas comuns são revogação manual do acesso pelo usuário, token sem uso por muito tempo, rotação de credenciais OAuth, políticas de sessão do Workspace ou excesso de refresh tokens gerados para o mesmo usuário/client ID.

Se quiser subir manualmente:

```bash
docker compose up -d --build
```
