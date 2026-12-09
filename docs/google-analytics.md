# Analytics e privacidade: Google Analytics 4 e Cloudflare Web Analytics

## Estado e arquitetura

O site usa a Google tag (`gtag.js`) diretamente, sem Google Tag Manager, worker, banco, Measurement Protocol ou dependência de terceiros para funcionar. A página principal permanece pré-renderizada. O ID é lido pelo servidor em runtime e publicado somente pela rota `GET /api/analytics/config`, sem cache, quando `NODE_ENV=production`, `SITE_URL` aponta para um domínio indexável oficial e a requisição vem de `goldencontadores.com.br` ou `www.goldencontadores.com.br`.

A preferência de cookies desta página controla somente o Google Analytics 4. O Cloudflare Web Analytics tem finalidade e tratamento distintos, não é classificado como cookie essencial e não depende dessa escolha. A ativação em produção continua condicionada à validação da base legal aplicável e da transparência na política de privacidade; veja a seção [Cloudflare Web Analytics](#cloudflare-web-analytics).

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
3. Valide `GET /api/analytics/config` nos domínios apex e `www` oficiais: `googleAnalytics.enabled` deve ser `true` com o ID válido e `Cache-Control: no-store`. Em localhost, staging, preview, hostname alternativo ou ID inválido, `googleAnalytics.enabled` deve ser `false`; o bloco Cloudflare é validado de forma independente.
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

## Cloudflare Web Analytics {#cloudflare-web-analytics}

### Integração e limites de ambiente

O Cloudflare Web Analytics será usado somente para estatísticas gerais de acesso e desempenho do site institucional e está disponível inclusive no plano gratuito. A documentação atual informa que o plano Free não permite regras de filtragem; por isso a instalação manual é carregada pelo site somente nos domínios oficiais, usando a validação de ambiente existente. Ela segue o snippet do painel com `type="module"`, `https://static.cloudflareinsights.com/beacon.min.js` e `data-cf-beacon` contendo o token. O token vem de `CLOUDFLARE_WEB_ANALYTICS_TOKEN` em runtime; não é embutido no build, HTML inicial ou bundle público. O valor deve ser um token hexadecimal de 32 caracteres. Ausência ou formato inválido mantém o beacon desativado.

A configuração reutiliza `GET /api/analytics/config`, mas o bloco `cloudflareWebAnalytics` é independente do bloco `googleAnalytics`. A rota só entrega um token válido quando `NODE_ENV=production`, `SITE_URL` é um domínio oficial e a origem da requisição valida contra os hostnames canônicos `goldencontadores.com.br` ou `www.goldencontadores.com.br`. `fiscal.goldencontadores.com.br`, localhost, staging, preview e qualquer outro domínio recebem integração desativada. A validação combina a configuração de ambiente e a origem permitida; não confia isoladamente em `X-Forwarded-Host` ou outro cabeçalho do cliente.

O Compose passa a variável somente ao serviço web. Os templates local, de teste e geral deixam o valor vazio; o `Dockerfile` não a declara como `ARG` ou `ENV`. A página inicial continua pré-renderizada. O `next/script` usa um ID estável e `afterInteractive`, preserva o tipo módulo e o atributo oficial `data-cf-beacon`, e carrega uma instância sem bloquear a página. Não há chamadas manuais de medição, IDs de visitante próprios ou dados pessoais adicionados ao beacon.

### CSP e endpoint de coleta

A CSP permite `https://static.cloudflareinsights.com` em `script-src`. Em `connect-src`, a origem `https://cloudflareinsights.com` é necessária para o endpoint `/cdn-cgi/rum` que o beacon manual atual usa quando o snippet contém apenas o token. O código oficial atual também pode enviar para `/cdn-cgi/rum` no próprio domínio, rota que já está coberta por `connect-src 'self'` e é documentada pelo Cloudflare para sites proxied. Nenhum wildcard foi adicionado. As origens existentes de Google Analytics e Turnstile permanecem.

O endpoint efetivo deve ser confirmado no painel Network de produção após a ativação: a CSP cobre as duas formas documentadas/observadas sem permitir domínios genéricos.

### Dados, consentimento e aprovação pendente

O Cloudflare descreve o Web Analytics como medição client-side de desempenho baseada na Performance API do navegador. A documentação diz que o serviço coleta métricas de tempo, não coleta nem usa dados pessoais e não acompanha usuários finais entre propriedades dos clientes; a FAQ informa que query strings não são registradas atualmente. A retenção publicada pelo fornecedor é de sete dias para dados sem amostragem, seguida de agregação para armazenamento de longo prazo; o painel disponibiliza até seis meses de dados. Essas são descrições do fornecedor, não uma conclusão jurídica para a Golden.

A integração não usa cookies de rastreamento e não entra na categoria de cookies essenciais ou no controle de consentimento do GA4. Isso não presume que a ausência de cookies dispense consentimento ou outra base legal. O Cloudflare documenta uma opção de configuração automática para excluir visitantes da União Europeia; essa opção pertence à instalação automática e não existe no snippet manual fornecido. Portanto, o beacon manual será executado para visitantes de todas as regiões. Não foi adicionado mecanismo de geolocalização ou identificação para reproduzir essa exclusão.

O repositório ainda não contém uma política de privacidade pública aprovada nem URL confirmada, e a base legal da medição Cloudflare não foi validada. A pessoa responsável precisa aprovar ambos antes de preencher o token no serviço de produção. Não tratar este registro técnico como autorização jurídica.

### Validação após a publicação

Depois de aprovação, deploy e configuração de `CLOUDFLARE_WEB_ANALYTICS_TOKEN` no runtime do serviço web, valide no navegador real:

1. Sem decisão sobre cookies ou com “Apenas essenciais”, confirme ausência de tráfego para GA4 e carregamento do Cloudflare independente dessa decisão.
2. Confirme `beacon.min.js` carregado uma única vez, sem violação de CSP, e identifique se o `POST` de métricas vai para `/cdn-cgi/rum` no host oficial ou `https://cloudflareinsights.com/cdn-cgi/rum`.
3. Aceite cookies de análise e confirme que o GA4 funciona simultaneamente com Cloudflare. Revogue o consentimento e confirme que GA4 para enquanto Cloudflare permanece independente.
4. Teste token ausente ou malformado, host local, staging, preview e `fiscal.goldencontadores.com.br`: Cloudflare deve permanecer desabilitado. Confira também a build Docker feita sem token iniciada com token somente no runtime.
5. Confirme recebimento das métricas no painel Cloudflare. Respostas simuladas ou testes unitários não comprovam o recebimento real.

## Referências Cloudflare consultadas em 9 de dezembro de 2026

- [Web Analytics — About](https://developers.cloudflare.com/web-analytics/about/) — finalidade, privacidade e declarações do fornecedor sobre dados pessoais.
- [Get started](https://developers.cloudflare.com/web-analytics/get-started/) — opções de configuração automática, incluindo exclusão regional, e instruções de instalação manual.
- [Data origin and collection](https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/) — Performance API e endpoints para sites proxied e não proxied.
- [FAQs](https://developers.cloudflare.com/web-analytics/faq/) — query strings, retenção, limites e medição.
- [Limits](https://developers.cloudflare.com/web-analytics/limits/) — limites de regras por plano, incluindo zero regras no plano Free.
- [Beacon oficial](https://static.cloudflareinsights.com/beacon.min.js) — fallback de coleta `https://cloudflareinsights.com/cdn-cgi/rum` no snippet manual com somente o token.
- Next.js 16.5 instalado, `node_modules/next/dist/docs/app/guides/scripts.md` e `app/api-reference/components/script.md` — `afterInteractive`, atributos `data-*` e carregamento único por layout.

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
