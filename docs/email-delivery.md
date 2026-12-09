# E-mails transacionais

## Escopo e estado

O worker envia notificações internas de contato pelo endpoint HTTP oficial dos provedores. A aplicação web somente grava `ContactRequest` e `Job` no outbox. Não há envio na requisição HTTP, resposta automática ao visitante ou campanha.

O handler `CONTACT_NOTIFICATION` está implementado, mas a captação pública continua desativada por padrão. `CONTACT_FORM_ENABLED=false` e `CONTACT_NOTIFICATION_CHANNEL_CONFIGURED=false`. A constante de código `CONTACT_PRIVACY_NOTICE_APPROVED=false` também bloqueia a captação; ela não é uma variável de ambiente e só poderá mudar após aprovação explícita da Golden e revisão da política. Não altere esses controles para homologar o worker.

## Investigação oficial dos provedores

Consulta feita em **7 de dezembro de 2026**. Valores e recursos podem mudar; revise as referências antes de ativar o canal.

### Brevo

- O plano Free publica **300 envios de e-mail por dia**. O material diz que a cota reinicia diariamente e não acumula, mas não define o fuso/instante exato. Não há uma franquia mensal adicional do Free documentada na página consultada.
- A mesma página descreve os envios de campanhas e transacionais dentro dos limites do plano, mas não especifica se todas as categorias de automação compartilham a mesma unidade. Não há uma segunda cota gratuita transacional separada documentada; o projeto reserva capacidade sobre o limite comum e mantém margem.
- Ao alcançar 300/dia, o Brevo mantém até **1.000 e-mails transacionais** numa fila de repetição interna; acima disso, os e-mails não são entregues. A página não define a ordem, o atraso ou a garantia de entrega dessa fila. Por isso, o roteador deixa de iniciar envios antes do limite local e nunca troca de provedor por falta de entrega imediata após uma aceitação.
- A documentação não especifica a contagem de To/Cc/Bcc como unidade da cota. O projeto só configura destinatários To e reserva uma unidade por endereço configurado, uma decisão conservadora; a cota externa pode contabilizar de modo diferente.
- `POST https://api.brevo.com/v3/smtp/email` aceita conteúdo HTML e texto e retorna `messageId`. Autenticação por header `api-key` (ou OAuth nos casos documentados). O remetente deve estar cadastrado/verificado e o domínio autenticado.
- `GET https://api.brevo.com/v3/account` retorna planos/créditos e o estado do relay transacional. A referência não estabelece que esses créditos sejam uma leitura em tempo real do consumo diário transacional, nem declara a frequência de atualização, abrangência de campanhas/filas ou o instante de renovação. A aplicação não os usa como contador confiável.
- O limite de requisições HTTP é separado da franquia: a referência geral informa `POST /v3/smtp/email` até 3.600.000 requisições por hora e 1.000 por segundo no nível geral; planos superiores têm valores próprios. `429` e headers `x-sib-ratelimit-limit`, `x-sib-ratelimit-remaining` e `x-sib-ratelimit-reset` descrevem requisições, não e-mails disponíveis.
- A API de envio consultada não documenta header de idempotência nem janela de deduplicação. A implementação não envia `Idempotency-Key` ao Brevo. Uma tentativa incerta não é repetida automaticamente pelo Brevo.
- A resposta confirmada fornece `messageId`, que pode ser consultado nos logs do provedor. Não foi documentada uma busca por uma referência arbitrária do projeto que possa provar a ausência de uma mensagem quando a resposta se perde. Webhooks transacionais estão disponíveis, mas não foram implementados: não são necessários para confirmar aceitação e a Etapa 06 não marca entrega como `DELIVERED`.
- Códigos e campos de erro variam por endpoint e condição. `not_enough_credits` é uma rejeição explícita de quota; `429` é rate limit HTTP e considera `x-sib-ratelimit-reset`. Demais respostas 5xx, timeout e resposta inválida são consideradas indeterminadas.

### Resend

- No Free, são **100 e-mails por dia e 3.000 por mês**. O diário é um dia-calendário UTC, de 00:00 a 24:00, e reinicia à meia-noite UTC. A documentação consultada não define a fronteira exata da cota mensal Free; o projeto conta reservas em uma janela móvel de **32 dias**, cobrindo meses de até 31 dias sem presumir o marco de renovação. Isso pode adiar o uso por alguns dias após a renovação real.
- Cada mensagem enviada e cada mensagem recebida contam. Cada destinatário em To, Cc ou Bcc conta como uma unidade. O projeto não recebe e-mails por Resend e reserva todos os endereços To configurados.
- O limite HTTP padrão é **10 requisições/s por equipe**, sem burst extra; várias API keys e serviços compartilham o limite. Os headers documentados incluem `ratelimit-limit`, `ratelimit-remaining`, `ratelimit-reset` e `retry-after`. `x-resend-daily-quota` (Free) e `x-resend-monthly-quota` mostram uso da cota, não o rate limit HTTP. Os valores observados são somados às reservas locais posteriores e continuam sem representar o uso de outros projetos antes de uma resposta do provedor.
- Ao atingir cota diária/mensal, `POST /emails` responde `429` (`daily_quota_exceeded` ou `monthly_quota_exceeded`) e **não enfileira nem repete** a mensagem. Rate limit de requisições também responde 429, em geral `rate_limit_exceeded`; a classificação depende do campo `name` documentado.
- `POST https://api.resend.com/emails`, autenticação `Authorization: Bearer …`. A chave de API pode ser limitada a envio. O domínio precisa estar verificado e o endereço From usar esse domínio.
- `Idempotency-Key` é suportado em `POST /emails`. As chaves ficam ativas por **24 horas**, e o mesmo conteúdo deve ser enviado na repetição. Payload diferente com a mesma chave resulta em `409 invalid_idempotent_request`; requisição concorrente resulta em `409 concurrent_idempotent_requests`. O handler repete a mesma operação/key somente até 23 horas após o início e no máximo duas vezes.
- `GET /emails/{email_id}` consulta uma mensagem conhecida, não uma referência do projeto. Webhooks autenticáveis informam eventos como enviado, entregue, bounce e clique. Nenhum evento prova rejeição por ausência de consulta; webhook de entrega não participa da conclusão do job nesta etapa.
- Os logs e conteúdo de e-mail são retidos pelo Resend por 30 dias, segundo a documentação. Confirme a retenção vigente e as condições contratuais da conta antes da operação.

### Fontes oficiais

Brevo:

- [Limites do plano Free](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan)
- [Envio transacional](https://developers.brevo.com/docs/send-a-transactional-email)
- [GET account](https://developers.brevo.com/reference/getaccount)
- [Rate limits](https://developers.brevo.com/docs/api-limits)
- [Headers de rate limit](https://developers.brevo.com/docs/limit-headers)
- [Senders e domínios](https://developers.brevo.com/docs/getting-started-with-senders-and-domains)
- [Autenticação de domínio e remetente](https://developers.brevo.com/docs/domain-authentication-and-verification)
- [Webhooks transacionais](https://developers.brevo.com/docs/transactional-webhooks)

Resend:

- [Cotas e limites da conta](https://resend.com/docs/knowledge-base/account-quotas-and-limits)
- [Rate limit e headers de cota](https://resend.com/docs/api-reference/rate-limit)
- [Enviar e-mail](https://resend.com/docs/api-reference/emails/send-email)
- [Erros da API](https://resend.com/docs/api-reference/errors)
- [Idempotência](https://resend.com/docs/dashboard/emails/idempotency-keys)
- [Consultar e-mail por ID](https://resend.com/docs/api-reference/emails/retrieve-email)
- [Webhooks e verificação](https://resend.com/docs/webhooks/introduction)
- [Gerenciar domínios](https://resend.com/docs/dashboard/domains/manage-domains)

## Componentes e fluxo

- `src/modules/email/providers.ts`: adaptadores `fetch` Brevo/Resend, validação Zod de respostas, timeout, sem redirect e classificação de erro. Não há SDK nem retry HTTP automático.
- `src/modules/email/quota-manager.ts`: reserva e contabilização compartilhadas no PostgreSQL, lock advisory por provedor, janelas de quota, recuperação de reservas e estado do circuit breaker.
- `src/modules/email/contact-notification-handler.ts`: idempotência da entrega, prioridade e fallback, adiamento e reconciliação.
- `src/modules/email/contact-notification-template.ts`: HTML e texto simples; dados de contato são lidos diretamente da referência persistida, sem copiar payload pessoal para a fila ou para tentativas.
- `src/worker/job-registry.ts`: registra o handler no processo worker, nunca no processo web.

O worker encontra o contato e cria uma única `EmailDelivery` por contato/tipo. Sob transação curta, valida o lease do job, trava a entrega/job, consulta a cota local, cria a reserva e a tentativa. Depois do commit, grava `STARTED` antes de chamar o provedor. A resposta externa não ocorre dentro de transação. O resultado da API, a entrega, a tentativa, a cota e o circuito são atualizados numa transação curta posterior, que também confere o estado da tentativa.

Ordem fixa: Brevo, depois Resend. Um provedor sem capacidade, desabilitado, em circuito aberto ou com rejeição explícita segura permite avaliar o seguinte. Sem capacidade nos dois, a mesma entrega e o mesmo job permanecem no PostgreSQL e recebem `run_at` futuro com jitter; o job não é duplicado e não consome tentativas de envio efetivo. O polling de 30s também encontra tarefas adiadas. Quando o Brevo volta a ter capacidade, retoma prioridade.

## Estados e recuperação

| Entidade | Estados | Uso |
| --- | --- | --- |
| `Job` | `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED` | Agenda e lease da unidade de trabalho. `deferred` retorna a `PENDING` e restaura somente o contador de processamento incrementado pela reserva do job. |
| `EmailDelivery` | `PENDING`, `WAITING_QUOTA`, `PROCESSING`, `ACCEPTED`, `INDETERMINATE`, `FAILED` | Intenção lógica única. `ACCEPTED` significa que a API aceitou a mensagem, não que ela foi entregue. |
| `EmailDeliveryAttempt` | `RESERVED`, `STARTED`, `ACCEPTED`, `REJECTED`, `INDETERMINATE` | Operação efetiva com um provedor. `RESERVED` pode ser liberado se não iniciou; `STARTED` após crash vira `INDETERMINATE`. |
| `EmailQuotaReservation` | `RESERVED`, `STARTED`, `CONSUMED`, `INDETERMINATE`, `RELEASED` | Capacidade ligada à tentativa. Só libera antes da chamada ou após rejeição explícita sem consumo. Timeout e crash depois de `STARTED` preservam consumo potencial. |

Falhas de cota ou de rate limit explícitas são rejeições seguras; liberam a reserva local e permitem fallback/reagendamento. Uma rejeição permanente de conteúdo encerra a entrega. Erros de credencial abrem o circuito daquele provedor por 30 minutos e permitem fallback. Falhas de transporte, timeout, HTTP 408/5xx, resposta inválida e perda de persistência depois da chamada são indeterminadas; não fazem fallback para outro provedor. Rejeições repetidas de quota não tornam a entrega `FAILED`.

Se o lease expirar no limite final de tentativas, a mesma transação que marca o job `FAILED` reconcilia a tentativa de e-mail: `RESERVED` vira rejeitada antes do envio e libera a reserva; `STARTED` vira `INDETERMINATE` e mantém a reserva como consumo potencial. A entrega fica `FAILED` ou `INDETERMINATE`, respectivamente, com `JOB_LEASE_EXPIRED`. O estado indeterminado não é reenviado automaticamente depois que o job terminal foi encerrado. Consulte `scripts/sql/email-delivery-readonly.sql` e confirme a aceitação no painel do provedor antes de qualquer ação manual; se Brevo não permitir confirmar o resultado, mantenha o estado indeterminado e não reenvie.

No Resend, um resultado indeterminado pode repetir a mesma chave/payload dentro das 24 horas documentadas. O handler reagenda a tentativa inicial e cada repetição segura em cinco minutos, repete a mesma operação/key somente até 23 horas após o início e no máximo duas vezes. Depois da segunda repetição ou do fim da janela, a entrega continua indeterminada e exige reconciliação/intervenção; a retomada fica espaçada em 24 horas. O Brevo não oferece idempotência documentada; uma operação Brevo iniciada sem resposta permanece indeterminada. O sistema não garante *exactly once*.

Antes de cada operação, a tentativa persiste um fingerprint HMAC-SHA-256 do provedor, da versão do template e do conteúdo normalizado. O HMAC usa a API key daquele provedor como segredo; o banco não guarda uma cópia adicional do corpo nem permite comparar o conteúdo em texto aberto. Antes de repetir uma operação indeterminada do Resend, o worker exige fingerprint idêntico. Se o conteúdo mudar ou a API key for rotacionada antes da repetição, a entrega permanece `INDETERMINATE`, recebe `IDEMPOTENCY_CONTENT_CHANGED` e não é reenviada; reconcilie a mensagem original e trate a atualização de credencial operacionalmente. O fingerprint não estende a janela de 24 horas do Resend nem protege contra duplicidade no Brevo.

Não há painel ou endpoint administrativo. Consulte estados e cotas por `scripts/sql/email-delivery-readonly.sql`. Não reabra nem apague entregas para provocar uma nova tentativa sem reconciliar primeiro a aceitação externa. Retenção de contatos/jobs não está definida; manter a linha de entrega e a chave é parte da deduplicação.

## Cotas, conta compartilhada e custo

O banco é a autoridade para reservas locais compartilhadas entre workers. Antes do envio, os limites são aplicados ao número de destinatários. A configuração padrão reserva somente 90% dos limites oficiais: **270/dia no Brevo, 90/dia e 2.700/32 dias no Resend**. Valores configurados não podem ultrapassar 300/100/3.000; a margem aceita 1–50% e não pode ser zero. Cada endereço interno conta como uma unidade.

O Resend fornece cabeçalhos de uso após requisições de envio e o worker guarda a observação mais recente, somando reservas locais posteriores. O Brevo não é consultado por envio; `GET /v3/account` mostra créditos do plano, mas sua relação com o consumo transacional diário e sua atualização não estão definidas com precisão suficiente para reconciliar campanhas, outros projetos ou a fila interna. A cota da aplicação é, portanto, local, não o uso total da conta.

Use contas dedicadas ao site sempre que possível. Caso compartilhe a equipe/conta, reserve um orçamento para este sistema, mantenha margem e monitore o painel. Nenhum contador local garante cota diante do uso simultâneo externo ou dados atrasados. O intake recusa novas gravações quando há 10.000 jobs `CONTACT_NOTIFICATION` pendentes ou em processamento; esse teto limita o backlog ativo, não define retenção de contatos, jobs terminais ou tentativas. Se o limite externo do Brevo for atingido apesar da margem, o provedor pode manter envios aceitos em sua fila interna, cujo comportamento não é controlado por esta aplicação.

Não existe compra de créditos, upgrade, pay-as-you-go ou retry de envio pago no código. Para reduzir risco de cobrança, mantenha ambas as contas no plano Free, não cadastre volume/add-on pago, não habilite pay-as-you-go/overage no Resend, desative upgrades automáticos e confirme as opções de billing da conta antes de operar. A configuração do provedor é controle administrativo externo; a política local não garante cobrança zero.

O circuit breaker persistente abre depois de cinco resultados indeterminados consecutivos e espera cinco minutos por padrão; uma única tentativa `HALF_OPEN` permite recuperação compartilhada. Credencial inválida abre o provedor por 30 minutos. Rate limit usa `Retry-After` quando presente. Rejeição de destinatário/conteúdo não abre o circuito.

## Configuração por serviço

Os defaults seguros de produção estão em `.env.example` e `docker-compose.yaml`. O Compose de produção não inclui PostgreSQL local; para desenvolvimento, use `.env.development.example` e o overlay explícito `docker-compose.development.yaml` junto ao arquivo principal.

| Serviço | Configuração |
| --- | --- |
| Website | `CONTACT_FORM_ENABLED=false`, `CONTACT_NOTIFICATION_CHANNEL_CONFIGURED=false`, `SITE_URL` e as variáveis Turnstile/contato de [contact-intake.md](contact-intake.md). Não recebe nenhuma API key de e-mail. |
| Worker | `WORKER_DATABASE_URL`, `EMAIL_NOTIFICATIONS_ENABLED=false`, `EMAIL_NOTIFICATION_TO`, `EMAIL_FROM_ADDRESS`, `BREVO_API_KEY` e `RESEND_API_KEY`. |
| Migrations | Somente `MIGRATION_DATABASE_URL`; nenhuma credencial de e-mail. |

No worker, habilite `EMAIL_NOTIFICATIONS_ENABLED=true` somente depois de configurar destinatários internos aprovados, remetente verificado e ao menos uma API key válida. Brevo e Resend são opcionais individualmente; quando ambos estão configurados, Brevo é primário. O remetente institucional, as franquias gratuitas, a margem de 10%, o timeout e o circuito são políticas internas em `src/config/email-env.ts`; não precisam ser configurados no Coolify. Testes continuam podendo passar cotas sintéticas ao gerenciador. Não adicione variáveis `NEXT_PUBLIC_*` para estes valores.

`CONTACT_NOTIFICATION_CHANNEL_CONFIGURED=true` é um sinal administrativo sem segredo entregue ao web, configurado somente depois de verificar que o worker está implantado e saudável e que destinatário, remetente verificado e pelo menos uma credencial do provedor estão configurados nele. Ele não testa disponibilidade do provedor nem bloqueia temporariamente o intake se envio estiver desligado; o outbox pode aguardar. A constante `CONTACT_PRIVACY_NOTICE_APPROVED` permanece `false` até que a pessoa responsável pela Golden registre a aprovação institucional e a alteração correspondente seja revisada e implantada. Nenhuma aprovação foi concedida nesta etapa; não ativar o formulário.

## DNS e remetentes

Não há domínio/remetente escolhido ou DNS alterado. A decisão final depende de aprovação da Golden. Antes de configurar:

1. Identifique o provedor de e-mail corporativo e exporte/revise os registros SPF, DKIM, DMARC e MX existentes no Cloudflare.
2. Aprove um subdomínio transacional e o endereço From. Use, por exemplo, subdomínios de envio separados para isolar a reputação, sem substituir o hostname usado pelo correio corporativo. O endereço final precisa alinhar com o domínio organizacional segundo o modo `aspf`/`adkim` já publicado no DMARC.
3. Em cada conta, cadastre/verifique o remetente e solicite os valores DNS atuais. Publique somente os hosts e valores fornecidos pelo painel: normalmente DKIM (TXT/CNAME), autenticação do domínio e return-path/SPF. Não invente selectors, chaves ou `include`.
4. Publique **um único registro SPF TXT por hostname**. Se dois serviços precisarem autenticar o mesmo envelope hostname, consolide os mecanismos segundo a documentação de ambos; é preferível usar return-paths em subdomínios distintos quando suportado.
5. Não crie um segundo SPF no domínio raiz, não substitua o SPF atual sem consolidar os mecanismos, não altere MX de recebimento e não reduza a política DMARC existente. Um MX específico de bounce/return-path só pode ser adicionado no subdomínio indicado pelo provedor, nunca sobrepor os MX corporativos.
6. Verifique os domínios nos dois painéis, confirme alinhamento SPF/DKIM/DMARC e faça o teste real controlado descrito abaixo.

Os provedores podem tratar dados pessoais em infraestrutura fora do Brasil. Antes de ativar, a Golden deve aprovar finalidade, base legal, transparência sobre compartilhamento internacional, retenção, acesso às contas e atendimento a titulares. Esta implementação não declara conformidade integral com a LGPD.

## Procedimento de operação e rollback

1. Use banco e credenciais isolados de staging. Gere API keys independentes, com escopo de envio mínimo (no Resend, chave send-only); guarde-as apenas nos secrets do worker. Não reutilize secrets da produção.
2. Configure domínio/remetente, lista pequena de destinatários de staging e confirme que billing permanece Free sem overage/auto-upgrade.
3. Mantenha `EMAIL_NOTIFICATIONS_ENABLED=false`, `CONTACT_NOTIFICATION_CHANNEL_CONFIGURED=false`, `CONTACT_FORM_ENABLED=false`. Teste primeiro os adaptadores simulados e a fila PostgreSQL.
4. Para um teste real explicitamente autorizado, habilite temporariamente o envio **somente no worker** e use destinatário sintético previamente autorizado, com uma única mensagem e monitoramento do saldo. Nunca use contato de visitante. Depois retorne a flag a `false`.
5. No Coolify futuro, aplique migration aditiva com `website_migrator`; execute `03-production-permissions-after-migrations.sql` como migrator e revise os scripts `04` e `05` como admin. Inicie site e worker somente depois do schema e permissões; os targets/healthchecks permanecem os existentes. Consulte [worker.md](worker.md).
6. Para rollback, desabilite `EMAIL_NOTIFICATIONS_ENABLED`, pare o worker e volte a imagem anterior. Não remova tabelas/jobs, não use reset nem `prisma db push`. Entregas `ACCEPTED` preservam a deduplicação; as indeterminadas exigem reconciliação antes de qualquer reprocessamento.

## Diagnóstico

Use `scripts/sql/email-delivery-readonly.sql` e `scripts/sql/jobs-queue-readonly.sql`. Os logs estruturados incluem ids operacionais, provedor, classe, duração e horário de retomada, sem nome, telefone, e-mail, mensagem, HTML, chave, header de autenticação ou resposta integral. Sem capacidade há uma linha por reagendamento, não polling agressivo do endpoint do provedor. Não há limpeza automática de contatos, jobs, entregas ou tentativas.
