# Formulário de contato HTTP

## Estado de ativação

O modal do site envia solicitações a `POST /api/contact`. A captação fica desativada por padrão com `CONTACT_FORM_ENABLED=false`; esta é a única ativação manual no código. Com a flag `true`, as configurações técnicas obrigatórias também precisam ser válidas. A revisão e aprovação institucional da política de privacidade são uma responsabilidade operacional anterior à ativação pública; o código não registra nem presume essa aprovação. `EMAIL_NOTIFICATIONS_ENABLED` controla somente os envios no worker. Quando uma submissão é aceita, contato e notificação pendente são persistidos juntos, mesmo que o envio esteja desligado ou o worker esteja temporariamente indisponível.

`GET /api/contact/config` informa se o formulário está disponível e devolve a site key pública do Turnstile somente quando a flag manual e as configurações técnicas estiverem válidas. Não consulta PostgreSQL nem recebe credenciais dos provedores de e-mail. Se a flag estiver desligada ou a configuração técnica inválida, o modal oferece o WhatsApp e o site continua disponível. O endpoint de submissão não grava contatos quando indisponível.

## Contrato

`POST /api/contact` aceita `Content-Type: application/json` e corpo de até 16 KiB. O endpoint exige um `Origin` presente na lista derivada de `SITE_URL`; em produção só aceita HTTPS. Para o domínio oficial, a lista inclui o apex e o alias `www`, ambos conhecidos e publicados. Nenhum valor vem de `Host` ou `X-Forwarded-Host`. Quando `Sec-Fetch-Site` é enviado, só aceita `same-origin` ou `same-site`. Não há CORS para outros sites.

O corpo contém somente:

- `name` — obrigatório, até 120 caracteres;
- `whatsapp` — obrigatório, DDD e número brasileiro; normalizado para E.164;
- `email` — opcional, até 160 caracteres; mantém a caixa da parte local e normaliza o domínio;
- `reasonId` — obrigatório e validado contra o catálogo oficial;
- `serviceId` — opcional; quando enviado, precisa corresponder a um assunto de serviço;
- `notes` — opcional, até 600 caracteres; texto puro com quebras de linha;
- `origin` — valor do catálogo interno de origens;
- `turnstileToken` — obrigatório para uma solicitação nova;
- `honeypot` — campo técnico vazio, ignorado após validação.

A chave de intenção vai no header `Idempotency-Key` e deve ser UUID v4. O navegador gera uma chave por intenção, mantém a mesma chave durante retentativas e a troca quando os dados mudam. Ela e os dados do formulário existem somente em memória no navegador; não são gravados em `localStorage`.

Campos desconhecidos, status, UUIDs internos, dados de tarefa, tentativas, destinatários e configuração de provedores são rejeitados. Não existem endpoints públicos de leitura ou administração de contatos e fila.

| HTTP | Código | Comportamento |
| --- | --- | --- |
| `201` | `CONTACT_RECEIVED` | Nova transação confirmada |
| `200` | `CONTACT_RECEIVED` | Repetição da mesma intenção já confirmada |
| `400` | `INVALID_REQUEST`, `UNEXPECTED_FIELDS`, `INVALID_IDEMPOTENCY_KEY` | JSON, estrutura ou chave inválidos |
| `403` | `CONTACT_ORIGIN_REJECTED`, `CONTACT_REJECTED`, `CHALLENGE_REQUIRED`, `CHALLENGE_REJECTED` | Origem, honeypot ou desafio rejeitado |
| `409` | `IDEMPOTENCY_CONFLICT` | Mesma chave vinculada a conteúdo diferente |
| `413` | `PAYLOAD_TOO_LARGE` | Corpo acima do limite |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | Tipo de conteúdo não aceito |
| `422` | `INVALID_CONTACT_FIELDS` | Dados não passam pelo schema Zod |
| `429` | `RATE_LIMITED` | Limite persistente atingido; inclui `Retry-After` |
| `408` | `REQUEST_TIMEOUT` | Corpo não chegou por completo dentro de dez segundos |
| `503` | `CONTACT_UNAVAILABLE`, `CONTACT_SUBMISSION_IN_PROGRESS` | Funcionalidade ou dependência temporariamente indisponível |

Todas as respostas são `no-store`, não retornam dados pessoais nem identificadores internos e não incluem detalhes do Prisma, SQL ou infraestrutura.

## Fluxo e garantias

1. O servidor verifica `CONTACT_FORM_ENABLED` e a configuração técnica do website. Se a flag estiver desligada ou houver configuração inválida, não faz chamada ao Turnstile nem ao PostgreSQL.
2. Valida `Origin` e metadados de fetch. Aplica primeiro o limite persistente global de 600 tentativas por janela de dez minutos, antes de derivar a identidade de rede, ler o corpo ou chamar Siteverify.
3. Deriva o endereço somente de `CF-Connecting-IP`, valida o IP e aplica até 20 tentativas por identidade de rede. Sem um endereço confiável, responde `503`.
4. Faz leitura limitada do stream, com teto de 16 KiB e prazo total de dez segundos, valida JSON e rejeita propriedades extras. `Content-Length` é apenas uma verificação antecipada; o stream é contado mesmo quando o header não existe.
5. Normaliza e valida os campos com Zod. O fingerprint HMAC usa apenas a representação canônica normalizada, sem token, timestamp ou headers.
6. Reserva a chave no PostgreSQL por 30 segundos. Uma repetição confirmada com conteúdo equivalente retorna `200` antes de chamar Siteverify, inclusive quando o token original já foi usado. Conteúdo diferente gera `409`; uma reserva concorrente em andamento retorna `503` com `Retry-After`.
7. Para uma nova solicitação, valida o token com o Siteverify oficial, hostname derivado de uma origem permitida, action `contact_request` e timestamp dentro da validade de cinco minutos. A chamada tem timeout de cinco segundos.
8. Uma transação PostgreSQL aplica até cinco novos contatos por identidade de rede e até 100 novos contatos globalmente por janela de dez minutos, e grava `ContactRequest`, `Job` `CONTACT_NOTIFICATION`, o estado idempotente confirmado e `pg_notify`. O sinal é emitido na transação e só é entregue depois do commit. O envio assíncrono posterior é descrito em [email-delivery.md](email-delivery.md); nenhuma chamada de e-mail ocorre na requisição HTTP.
9. O HTTP só responde sucesso depois do commit. A repetição idempotente não cria tarefa nem emite outra notificação. Falha durante a gravação reverte contato, job e estado confirmado juntos.

Os registros de idempotência armazenam HMAC e chave UUID, sem copiar os campos pessoais. Expiram após sete dias; uma chave antiga pode representar uma nova solicitação depois desse período. A remoção oportunística é limitada a cem registros por submissão. A garantia de repetição cobre essa janela de sete dias.

Ao girar `CONTACT_IDEMPOTENCY_SECRET`, coloque a chave anterior em `CONTACT_IDEMPOTENCY_PREVIOUS_SECRET` no mesmo deploy. Desative temporariamente `CONTACT_FORM_ENABLED` durante a troca, mantenha a chave anterior por sete dias depois de retirar a versão antiga e depois remova a variável anterior. A API compara o fingerprint com as duas chaves sem retornar nenhum deles. Segredos devem ter pelo menos 32 bytes aleatórios, codificados em Base64; gere-os com `openssl rand -base64 32`, armazene-os como secrets distintos em staging e produção e não os inclua em imagens, build args ou bundles.

## Turnstile

Foi escolhida a configuração Managed. O JavaScript oficial é carregado apenas quando o modal é aberto; o script é reutilizado e o widget é removido ao desmontar o componente. A site key só é enviada pela rota de configuração runtime quando a função estiver habilitada; a secret key nunca é pública. O navegador não decide se um token é válido.

Na documentação consultada em 7 de dezembro de 2026, o plano Free do Turnstile informa até 20 widgets e desafios ilimitados, com limite de dez hostnames por widget. A configuração usa widgets e segredos separados por ambiente. Turnstile reduz automação, mas não é rate limiter nem substitui o rate limit PostgreSQL.

Referências oficiais:

- [Planos e limites](https://developers.cloudflare.com/turnstile/plans/)
- [Validação server-side e Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- [Renderização client-side](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/)
- [Chaves de teste](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)
- [Content Security Policy](https://developers.cloudflare.com/turnstile/reference/content-security-policy/)
- [Integração mobile e domínios de conexão](https://developers.cloudflare.com/turnstile/get-started/mobile-implementation/)

Tokens expiram em 300 segundos e são de uso único. O código rejeita hostname/action incompatíveis e respostas com timestamp ausente, expirado ou muito no futuro. Siteverify recebe uma chave determinística de idempotência em retentativas do mesmo token. Falha, timeout, bloqueador ou resposta inesperada fecha a submissão; não há fallback que desligue o desafio. O modal preserva os campos e oferece nova tentativa ou WhatsApp.

A CSP permite `https://challenges.cloudflare.com` em `script-src`, `frame-src` e `connect-src`, conforme os recursos de script, iframe e comunicação usados pelo widget. Não foi adicionado `unsafe-eval` nem wildcard.

## Rate limit, rede e privacidade

O backend mantém buckets fixos de dez minutos no PostgreSQL, compartilhados por todas as instâncias:

- até 600 tentativas globais por janela de dez minutos, verificadas primeiro depois da validação de origem e antes da identidade de rede, leitura do corpo e Siteverify;
- até 20 tentativas por identidade de rede, verificadas em seguida e incluindo JSON ou validação inválidos;
- até cinco novos contatos por identidade de rede e 100 globalmente por janela de dez minutos; as cotas são consumidas na mesma transação do contato e job e revertem se a transação falhar;
- replays idempotentes passam pelo limite de tentativas, mas não consomem a cota de novos contatos.

IPv4 é limitado por endereço; IPv6 é agrupado em prefixo `/64`. O endereço bruto é usado somente em memória para derivar HMAC com `CONTACT_RATE_LIMIT_SECRET`; o PostgreSQL armazena o HMAC de finalidade específica, o escopo, a janela e o contador. Buckets expiram 20 minutos após o início da janela. A limpeza oportunística apaga no máximo cem linhas expiradas por execução. Esses identificadores HMAC são pseudônimos e devem continuar sendo tratados como dados pessoais.

O código confia somente em `CF-Connecting-IP`. Ignora `X-Forwarded-For` e `X-Real-IP`; sem um endereço Cloudflare válido retorna `503`. Essa confiança só é correta se a origem Traefik não puder ser alcançada diretamente por visitantes. No Cloudflare/Coolify:

1. restrinja as portas públicas da origem aos endereços oficiais da Cloudflare (ou a uma rede privada aprovada);
2. impeça acesso direto ao IP/hostname do Traefik que permita enviar `CF-Connecting-IP` arbitrário;
3. preserve o `CF-Connecting-IP` original no encaminhamento para o Next.js e teste esse caminho em staging;
4. não mapeie `X-Forwarded-For` nem `X-Real-IP` para uma identidade de cliente confiável sem uma cadeia de proxies explicitamente configurada.

Enquanto essa topologia não estiver confirmada, a proteção de origem de rede não deve ser considerada resistente a spoofing. Não foi configurada uma regra WAF ou rate limit administrativo; a implementação não depende de recursos pagos ou de controles avançados da Cloudflare.

Os buckets persistentes exigem consultas ao PostgreSQL para cada tentativa e, por si só, não protegem o pool de conexões contra um flood distribuído. A regra de rate limit na borda e o bloqueio de acesso direto à origem precisam ser verificados em 08D; os limites do handler reduzem parsing, chamadas ao Turnstile e novas gravações, mas não substituem esse controle operacional.

O formulário coleta nome e WhatsApp obrigatórios, além de e-mail e mensagem opcionais, para que a Golden responda à solicitação. Também guarda assunto, serviço e origem. Turnstile recebe dados técnicos necessários para validar o desafio. A operação de abuso usa pseudônimos HMAC de IP e fingerprints HMAC dos dados normalizados. Não foram definidos prazo de retenção de contatos/jobs, base legal, canal de direitos dos titulares nem política pública aprovada. A pessoa responsável deve revisar e aprovar operacionalmente essas informações antes de habilitar a captação; esta documentação não declara que a aprovação ocorreu. Não foi adicionado checkbox de consentimento.

## Configuração e implantação

Configure somente no runtime do serviço web no Coolify:

| Variável | Uso |
| --- | --- |
| `SITE_URL` | Origem canônica HTTPS; a lista `Origin` permitida é derivada desse valor. Em produção use `https://goldencontadores.com.br`; staging usa sua própria origem. |
| `CONTACT_FORM_ENABLED` | `false` ou ausente por padrão; único controle manual de captação, sujeito à revisão operacional da política antes de ativar |
| `CONTACT_TURNSTILE_SITE_KEY` | Pública; entregue ao navegador somente por `/api/contact/config` |
| `CONTACT_TURNSTILE_SECRET_KEY` | Secret key usada somente pelo Siteverify no web |
| `CONTACT_RATE_LIMIT_SECRET` | HMAC para buckets de rede; 32 bytes aleatórios ou mais |
| `CONTACT_IDEMPOTENCY_SECRET` | HMAC do fingerprint e chave de Siteverify; 32 bytes ou mais |
| `CONTACT_IDEMPOTENCY_PREVIOUS_SECRET` | Entrada adicional opcional somente durante rotação de chave; manter no máximo sete dias. Não faz parte das 20 variáveis normais de `.env.example`. |

Não configure essas variáveis nos serviços worker ou migrations, nem como `NEXT_PUBLIC_*`, Docker build args ou secrets de imagem. `SITE_URL` é a única exceção: também é argumento de build para metadados estáticos, mas não é segredo. O Compose só entrega os demais valores de contato ao container web. `DATABASE_URL`, `WORKER_DATABASE_URL` e `MIGRATION_DATABASE_URL` continuam exclusivos de seus respectivos processos.

Ordem administrativa recomendada para staging:

1. crie um widget Turnstile Managed no painel Cloudflare, autorize o hostname HTTPS de staging e guarde as chaves no secret manager de staging;
2. confirme a rede Cloudflare → Traefik → web e bloqueie acesso direto à origem;
3. crie em staging `golden_website_staging` e roles independentes `website_migrator_staging`, `website_web_staging` e `website_worker_staging`; aplique a migration com `website_migrator_staging`; nunca use `prisma db push`;
4. os scripts `03`–`05` usam nomes literais de produção. Para staging, transforme em memória database/roles para os nomes `_staging`, revise a saída e então execute `03` como `website_migrator_staging` e `04`/`05` como administrador; não crie cópias versionadas nem aplique permissões de produção ao banco de staging;
5. implante a aplicação mantendo `CONTACT_FORM_ENABLED=false`; valide o CSP e confirme que a rota de configuração informa indisponibilidade sem aceitar captação;
6. mantenha a flag falsa até a pessoa responsável revisar e aprovar operacionalmente a política publicada, finalidades, base legal, retenção, transparência e atendimento a titulares. O código não implementa uma confirmação de aprovação separada.

Repita a configuração com banco, widget e segredos próprios para produção. Não altere a conta Cloudflare ou o ambiente Coolify como parte desta implementação.

## Falhas e diagnósticos

Configuração técnica ausente ou inválida resulta em `503` sem quebrar a página institucional. A indisponibilidade do worker não desativa a captação: as submissões aceitas ficam persistidas no outbox para recuperação e processamento posterior. Mensagens e campos pessoais nunca entram nos logs. Os logs do endpoint contêm evento estável, request ID, status HTTP e duração.

Consulta oficial refeita em 8 de dezembro de 2026 às 23:24 UTC: a lista de releases identifica `v24.23.0` (30 de novembro, `security: false`) como o release estável mais recente da linha 24. O advisory oficial inclui 24.x entre as linhas afetadas por vulnerabilidade HIGH e prevê releases em 9 de dezembro ou logo depois. O patch corrigido não estava disponível na consulta; reconsulte antes da publicação e atualize todas as targets Node 24 quando o release corrigido for publicado. Trate a vulnerabilidade como aplicável até então.

- [Node.js 24.23.0](https://nodejs.org/en/blog/release/v24.23.0)
- [Aviso de segurança previsto para 9 de dezembro de 2026](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)
- [Lista oficial de releases](https://nodejs.org/dist/index.json)
