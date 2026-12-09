# Google Analytics 4, consentimento e privacidade

## Estado e arquitetura

O site usa a Google tag (`gtag.js`) diretamente, sem Google Tag Manager, worker, banco, Measurement Protocol ou dependência de terceiros para funcionar. A página principal permanece pré-renderizada. O ID é lido pelo servidor em runtime e publicado somente pela rota `GET /api/analytics/config`, sem cache, quando `NODE_ENV=production`, `SITE_URL` aponta para um domínio indexável oficial e a requisição vem de `goldencontadores.com.br` ou `www.goldencontadores.com.br`.

Configure somente `GOOGLE_ANALYTICS_MEASUREMENT_ID`, no formato `G-XXXXXXXXXX`. ID ausente ou inválido, `SITE_URL` de staging, localhost, preview, domínio não autorizado ou `NODE_ENV` diferente de produção retornam Analytics desativado. Não use `NEXT_PUBLIC_*`, argumento de build nem variável de worker. O ID não é segredo, mas só é entregue nos domínios oficiais de produção. O Compose o envia apenas ao serviço web em runtime.

O script externo e a fila `dataLayer` só são criados depois de consentimento afirmativo para análise. A integração não cria `preconnect` ou `prefetch` para serviços Google. `next/script` usa `afterInteractive`, e a configuração declara `send_page_view: false`; `page_view` é emitido manualmente uma vez por mudança de rota. A navegação atual por hash (`#solucoes`, `#contato` etc.) não altera o pathname e não gera outra visualização.

A função de inicialização segue o formato oficial `function gtag(){ dataLayer.push(arguments); }`: cada chamada é enfileirada como objeto `Arguments`, sem convertê-la para um array de parâmetros. Os testes de lógica verificam esse formato; somente uma validação de navegador com o `gtag.js` real comprova que o destino processou a fila.

Na aba Network, examine URL e corpo de cada requisição `/g/collect` em conjunto. `page_view` e um clique podem aparecer em requisições separadas. Uma resposta 204 criada pelo interceptador confirma a geração do hit no navegador, não o recebimento pelo Google.

## Consentimento e armazenamento

O modo implementado é **Consent Mode Basic**. Antes da escolha, não há Google tag, requisição ao Google, evento guardado para envio futuro, ping sem cookies ou outro sinal de medição. No primeiro carregamento da tag após autorização, a fila recebe os quatro estados como `denied` e, em seguida, a autorização de análise; os estados de publicidade continuam negados. O consentimento não é transmitido antes da escolha.

As escolhas são “Apenas essenciais”, “Aceitar todos” e “Personalizar preferências”. Rejeitar e aceitar têm o mesmo tamanho, estilo e destaque. O painel oferece somente “Cookies essenciais” e “Cookies de análise”; análise começa desativada. O painel pode ser reaberto, alterado ou revogado pelo link “Preferências de cookies” do rodapé. A alteração entre abas usa o evento `storage`.

A preferência fica em `localStorage` sob `golden-cookie-consent`, com somente `policyVersion`, `categories` (`essential: true`, `analytics: boolean`) e `decidedAt`. A validade de 180 dias está centralizada em `COOKIE_CONSENT_VALIDITY_DAYS`; a versão `1.0.0` deve mudar quando finalidades ou categorias mudarem materialmente. A duração de 180 dias precisa ser revista junto à política de privacidade antes da publicação.

O inventário do código não encontrou cookie próprio essencial do site. O estado de preferência usa armazenamento local, não cookie. `_ga` e cookies `_ga_*` são criados pelo Google Analytics somente após consentimento; a duração é limitada a 180 dias. Ao revogar, o site interrompe os novos eventos, define `ga-disable-G-...`, atualiza o estado para negado e remove esses cookies quando estiverem acessíveis. Não tenta apagar cookies essenciais ou de outros serviços e não afirma apagar dados já enviados ao Google.

O código não encontrou uma lista completa de cookies que a infraestrutura Cloudflare ou o Turnstile possam definir no runtime de produção. Confirme esse inventário com os responsáveis por edge e Turnstile antes da política pública. A captação de contatos e o Turnstile continuam desativados por padrão.

## Catálogo de eventos

Todos os valores são enums ou IDs estáveis definidos no código. Não são enviados texto de CTA, URL de saída, conteúdo de formulário, telefone, nome, e-mail, ID de solicitação, chave de idempotência ou token.

| Evento | Quando ocorre | Parâmetros controlados |
| --- | --- | --- |
| `page_view` | Rota real carregada ou mudança de pathname após consentimento | `page_location`, `page_title`, `page_referrer` |
| `whatsapp_click` | Clique em link institucional do WhatsApp; indica intenção, não mensagem ou atendimento | `source_section`, `cta_location`, `platform=whatsapp` |
| `contact_open` | O diálogo abre pela primeira vez para a ação | `source_section`, `cta_location`, `service_category?`, `service_id?` |
| `generate_lead` | O backend confirma uma solicitação nova ou idempotente com sucesso | `source_section`, `cta_location`, `service_category?`, `service_id?` |
| `service_view` | Categoria muda ou detalhes de serviço são abertos em Soluções | `source_section=solutions`, `service_category`, `service_id?` |
| `dentistry_interest` | O diálogo abre pela chamada de Odontologia | `source_section=dentistry`, `cta_location=dentistry` |
| `app_download_click` | Clique para abrir uma loja de aplicativos | `source_section=technology\|footer`, `platform=app_store\|google_play` |
| `client_portal_click` | Clique para abrir a Área do Cliente | `source_section=technology\|footer`, `platform=customer_portal` |
| `social_click` | Clique em rede social institucional | `source_section=header\|footer`, `social_network=instagram\|facebook\|linkedin` |
| `google_reviews_click` | Clique para abrir avaliações no Google | `source_section=reviews`, `cta_location=google_reviews` |

`source_section` pode ser `header`, `hero`, `technology`, `about`, `reviews`, `solutions`, `dentistry`, `contact`, `footer`, `floating_whatsapp` ou `contact_dialog`. `cta_location` pode ser `header`, `hero`, `technology`, `solutions`, `dentistry`, `contact_section`, `footer`, `floating_whatsapp`, `header_mobile`, `contact_dialog` ou `google_reviews`. Categorias e serviços usam os IDs de `solution-data.ts`.

`generate_lead` só é chamado depois que `submitContactRequest` recebe `CONTACT_RECEIVED` em HTTP 200 ou 201. Validação, Turnstile, erro de API, clique em enviar sem sucesso e abertura do formulário não geram lead. Uma `Set` no cliente deduplica pela chave de idempotência em memória; a chave nunca é enviada ao Google. A deduplicação cobre repetições na aba enquanto ela permanece aberta. Ela não é uma deduplicação global, entre dispositivos ou após recarregamento e, por isso, não substitui uma métrica transacional do backend. Se o Analytics estiver bloqueado, o site funciona e a conversão pode não ser medida.

## URLs, referrers e proteção contra dados pessoais

O Analytics só recebe a rota pública conhecida `/`, sem hash. `page_title` é o título institucional fixo. `page_referrer` contém somente a origem, sem caminho ou query. O `page_location` contém apenas UTMs em allowlist (`utm_source`, `utm_medium`, `utm_campaign`, `utm_id`, `utm_term`, `utm_content`) quando o valor tem até 100 caracteres e usa apenas caracteres alfanuméricos, `.`, `_`, `~` ou `-`; valores com dez ou mais dígitos são descartados. Qualquer outra query string é omitida. Eventos comerciais não recebem o destino do link.

Esse filtro reduz risco, mas não consegue reconhecer um nome que tenha sido colocado deliberadamente em um campo de campanha permitido. A equipe que cria campanhas não deve colocar dados pessoais em UTMs. Antes de ativar a propriedade, habilite a redação de e-mails no GA4 e configure a redação de parâmetros de query que possam receber dados pessoais. Revise URLs, títulos e referrers em Tag Assistant; a redação configurada no Google é uma proteção adicional, não substitui o filtro do site.

O código não configura User-ID, Google Signals, dados fornecidos pelo usuário, remarketing, personalização ou recursos de publicidade. `allow_google_signals` e `allow_ad_personalization_signals` são `false`; `ad_storage`, `ad_user_data` e `ad_personalization` permanecem `denied`.

## Content Security Policy

`next.config.mjs` permite a Google tag em `script-src` somente por `https://www.googletagmanager.com`. `img-src` permite esse host e `https://*.google-analytics.com`; `connect-src` permite `https://www.googletagmanager.com`, `https://*.google-analytics.com` e `https://*.google.com`, conforme a orientação oficial para Google Analytics sem recursos de anúncios. A diretiva existente para Turnstile foi preservada. Não foram adicionadas origens de publicidade, `unsafe-eval` ou novas fontes inline.

O navegador carrega o script Google somente após autorização de análise. A CSP autoriza a origem, mas não causa preconnect, prefetch ou carregamento antecipado.

## Configuração manual da propriedade GA4

Faça estas configurações na propriedade antes de liberar o ID no Coolify:

1. No fluxo Web, deixe a **Medição otimizada desativada**. Isso evita duplicidade e coleta fora do catálogo em visualizações de página, mudanças de histórico, cliques externos, downloads, rolagem, busca e interações de formulário. O site envia somente o catálogo desta página. Não habilite novamente medição de página por histórico do navegador.
2. Em **Administração → Eventos**, marque `generate_lead` e `whatsapp_click` como eventos principais (key events). O primeiro representa recebimento confirmado; o segundo representa intenção pelo WhatsApp.
3. Crie dimensões personalizadas no escopo **Evento** para `source_section`, `cta_location`, `service_category`, `service_id`, `platform` e `social_network`. Os nomes são sensíveis a maiúsculas/minúsculas e devem coincidir com os parâmetros.
4. Mantenha Google Signals, publicidade personalizada, compartilhamento para produtos de publicidade, remarketing e recursos de anúncios desativados.
5. Em **Configurações da tag → Redação de dados**, habilite redação de e-mails e liste parâmetros de query que possam conter dados pessoais, por exemplo `name`, `email`, `phone`, `whatsapp`, `cpf`, `cnpj`, `message`, `token` e `requestId`. Ajuste a lista ao inventário real da empresa.
6. Em **Configurações de dados → Retenção de dados**, confirme e registre a opção aprovada pelo responsável. A documentação atual do Google lista 2 ou 14 meses para dados em nível de usuário e evento em propriedades Google Analytics padrão; opções maiores dependem do Analytics 360. A configuração da propriedade Golden não foi acessada nem alterada. Não presuma o valor atual nem escolha um prazo jurídico sem aprovação.
7. Se a empresa optar por excluir tráfego interno, defina os IPs institucionais com o responsável de rede em **Fluxos de dados → Configurar definições da tag → Definir tráfego interno**. Valide o filtro primeiro em modo de teste e só depois ative. Não invente ou infira IPs.

## Ativação e validação no Coolify

1. Confirme que a política pública de privacidade foi aprovada e publicada e que as pendências desta página foram resolvidas.
2. Configure `GOOGLE_ANALYTICS_MEASUREMENT_ID=G-XXXXXXXXXX` somente no runtime do serviço website. Não configure em build args, migrations ou worker. O Compose passa o valor ao container web sem incorporá-lo à imagem; reinicie/reimplante o serviço para aplicar uma mudança de ambiente, sem reconstruir a imagem por causa do ID.
3. Valide `GET /api/analytics/config` nos domínios apex e `www` oficiais: deve retornar `enabled: true` com o ID válido e `Cache-Control: no-store`. Em localhost, staging, preview, hostname alternativo ou ID inválido deve retornar `enabled: false`.
4. Sem decisão, confirme no painel Network que não há solicitação para `googletagmanager.com`, `google-analytics.com`, `analytics.google.com` ou domínios de anúncios. Recuse, recarregue e confirme que continua sem chamadas. Autorize análise somente em uma sessão controlada e verifique a `gtag.js`, o `page_view` manual e um evento de interação.
5. Use **Google Tag Assistant** para inspecionar o carregamento e os parâmetros; confirme no **DebugView** os eventos de uma sessão de depuração e no relatório **Tempo real** a chegada de uma visita de produção autorizada. Testes automatizados devem interceptar todos os endpoints de coleta antes do envio (incluindo `google-analytics.com` e `google.com`) e usar um ID sintético, sem enviar dados à propriedade real; mocks da tag verificam somente a lógica local.
6. Revogue pelo rodapé. Confirme `ga-disable-G-...`, remoção de `_ga` e `_ga_*`, ausência de novos eventos e permanência funcional do site. Não interprete isso como exclusão remota de dados já enviados.

Para desativar, remova o valor no ambiente Coolify (ou deixe vazio) e aplique a atualização do runtime. ID ausente ou inválido já mantém o Analytics fechado. Prefira também deixar vazio em todos os ambientes locais, de teste e staging.

## Texto técnico preparado para revisão da política de privacidade

O repositório não contém uma política pública aprovada nem uma URL confirmada para ela. O trecho abaixo é conteúdo factual para a pessoa responsável revisar; não é uma declaração jurídica publicada:

- **Finalidade:** medir audiência e entender, de forma agregada, o uso do site institucional para melhorar conteúdo e experiência.
- **Tecnologia/categoria:** Google Analytics 4 e cookies próprios `_ga` e `_ga_*`, somente após autorização opcional de análise. A preferência do visitante é mantida no armazenamento local por 180 dias.
- **Dados técnicos enviados:** visualização da rota institucional, identificadores fixos de interação, UTMs aprovadas e filtradas, origem do referrer reduzida ao domínio, além de dados técnicos de navegador e localização aproximada tratados pelo Google Analytics. O site não envia campos de formulários ou dados de contato.
- **Destinatário e transferência:** Google é o fornecedor do Analytics e recebe os dados dessa medição. A região de processamento, mecanismo aplicável de transferência internacional e condições contratuais vigentes para a Golden precisam ser confirmados pelo responsável; este documento não presume país, cláusula ou salvaguarda.
- **Retenção:** depende da configuração de retenção da propriedade e da política aprovada. A configuração atual da conta ainda precisa ser conferida e registrada.
- **Gerenciamento e revogação:** pelo link “Preferências de cookies” no rodapé, disponível após a decisão inicial; a revogação interrompe novas medições e remove os cookies GA que o site consegue alcançar. Ela não apaga automaticamente eventos já transmitidos ao Google.
- **Direitos e contato:** publicar a forma de exercício dos direitos previstos na LGPD e confirmar um canal específico de privacidade. O endereço institucional `atendimento@goldencontadores.com.br` existe no site, mas não foi confirmado como canal de privacidade e não deve ser apresentado assim sem aprovação.

Antes de ativar em produção, a Golden precisa aprovar finalidade e base legal; validade de 180 dias; prazo de retenção na propriedade; compartilhamento e transferências internacionais; inventário de cookies de edge/Turnstile; texto público e URL da política; canal e processo para titulares; e a orientação vigente da ANPD. Este documento não declara que nenhuma dessas aprovações ocorreu.

## Referências oficiais consultadas em 9 de dezembro de 2026

- Google, [Consent Mode](https://developers.google.com/tag-platform/security/guides/consent) — estados padrão e fluxo Basic.
- Google, [Google tag CSP](https://developers.google.com/tag-platform/security/guides/csp) — diretivas e origens para Google Analytics sem recursos de anúncios.
- Google, [Configurar a Google tag](https://developers.google.com/tag-platform/gtagjs/configure) — `send_page_view` e inicialização.
- Google Analytics Help, [Enhanced Measurement](https://support.google.com/analytics/answer/9216061?hl=en) — eventos automáticos de página, formulários e cliques externos.
- Google Analytics Help, [Prevenir envio de PII](https://support.google.com/analytics/answer/6366371?hl=en) — URLs, títulos e dados fornecidos por usuários.
- Google Analytics Help, [Retenção de dados](https://support.google.com/analytics/answer/7667196?hl=en) — opções e efeitos da configuração.
- Next.js 16.5 instalado, `node_modules/next/dist/docs/app/guides/scripts.md` e `app/api-reference/components/script.md` — carregamento `afterInteractive`, `onError` e callbacks client-side. Referências públicas: [Scripts](https://nextjs.org/docs/app/guides/scripts) e [Script API](https://nextjs.org/docs/app/api-reference/components/script).
- Next.js 16.5 instalado, `node_modules/next/dist/docs/app/guides/environment-variables.md` e `app/getting-started/route-handlers.md` — variáveis públicas são congeladas no build; dados de request em Route Handlers permanecem em runtime. Referência pública: [Environment variables](https://nextjs.org/docs/app/guides/environment-variables).
- ANPD, [Guia Orientativo Cookies e Proteção de Dados Pessoais](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-cookies-e-protecao-de-dados-pessoais.pdf/@@display-file/file), versão 1.0, outubro de 2022 — rejeição acessível, escolhas sem destaque desigual, categorias não necessárias desativadas por padrão e mecanismo facilitado de revogação. A publicação disponível consultada é de 2022; confirme se a ANPD publicou orientação posterior antes da aprovação final.
