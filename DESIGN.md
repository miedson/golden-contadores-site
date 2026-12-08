# Golden Contadores — design e comportamento institucional

## Direção aprovada

- A rota `/` apresenta o site institucional definitivo. Mantenha uma única experiência principal, sem páginas ou seletores de layouts alternativos.
- Preserve a composição aprovada, os conteúdos, a tipografia, as cores, os ativos oficiais, o comportamento responsivo e as animações. Faça mudanças visuais somente quando houver um pedido explícito.
- Mantenha a página clara, editorial, contemporânea e profissional, com azul institucional e dourado como acento.
- Use como referências geométricas 12px para controles, 16px para cartões e 20px para fotografias.
- Defina cores, superfícies, bordas, fontes, espaçamentos e raios como tokens semânticos. Garanta contraste legível em textos e controles.
- Avaliações só são prova social quando vêm de um snapshot recente e validado do Google. Não invente depoimentos, notas, quantidades ou promessas comerciais.

## Identidade e ativos oficiais

- Cores institucionais: azul `#041D42`, cinza `#808A8E`, branco `#FFFFFF`, dourado profundo `#69481D` e dourado claro `#FFF8E5`.
- O degradê metálico do símbolo segue os pontos originais do vetor: `#A8844F`, `#D8BE8A`, `#A9844B` e `#E7D2A3`, nas posições 0%, 35%, 65% e 100%. Não altere sua forma ou seus pontos de cor.
- `public/logo_only_dourado.svg` e `public/logo_only_white.svg` são os símbolos vetoriais usados pelo site. `public/golden-contadores-enhanced-transparent.svg` é a imagem social circular; não é uma assinatura horizontal.
- ONOMA é a fonte principal da marca e Montserrat é a secundária. O repositório contém a fonte variável Montserrat licenciada localmente. Não há fonte ONOMA nem arte oficial vetorial horizontal disponível; mantenha o nome da empresa como texto HTML acessível.
- Preserve a fotografia real da equipe e a proporção da imagem. A versão WebP local corresponde à fotografia fornecida e deve ser enquadrada sem alterar pessoas, rostos ou conteúdo.

## Cabeçalho e Hero

- O cabeçalho flutuante usa superfície clara quase opaca, borda fina, sombra leve e desfoque contido.
- No desktop e tablet, o símbolo vetorial de 48px aparece quando o Hero sai da área visível. Ele passa de escala 0,92 a 1 enquanto o nome se desloca 58px para sua posição final. Um único IntersectionObserver usa limites 0,42/0,58 para evitar alternâncias repetidas. As transições CSS permanecem interruptíveis e a navegação não se move.
- No celular, mantenha símbolo e nome visíveis juntos, caixa do símbolo de 40px e deslocamento do nome de 44px. O botão de menu tem alvo de pelo menos 44px e o cabeçalho conserva altura estável.
- A composição do Hero fica no fluxo normal do documento. Não reduza, clone, sobreponha ou transporte o conjunto orbital para o cabeçalho. Preserve a geometria aprovada dos três caminhos SVG, as fases e os ciclos de 21 a 33 segundos; pause-os somente quando o visual do Hero estiver fora da tela.
- Preserve os 360ms de continuidade visual, os tamanhos responsivos e o acabamento do cabeçalho. Não faça o símbolo do Hero viajar fisicamente até o cabeçalho.
- A mensagem institucional é “Cuidando da contabilidade com excelência, transparência e proximidade, todos os dias.” O título visual percorre continuamente “com excelência.”, “com transparência.”, “com proximidade.” e “todos os dias.” nessa ordem.
- Mantenha a frase inicial completa no HTML renderizado no servidor e a mensagem integral acessível semanticamente. O trecho visual alternado fica oculto para tecnologias assistivas e não usa `aria-live`.
- Preserve velocidades de digitação e apagamento de 85ms e 45ms por caractere, pausa de 2.200ms, intervalo de 220ms, largura reservada para “com transparência.” e o cursor aprovado. Pause a digitação quando o Hero sair da tela ou a aba ficar inativa; retome automaticamente. Sob movimento reduzido, mostre a primeira frase completa, sem digitação nem piscar do cursor, e pare as órbitas.
- Os indicadores atuais são `+250`, `98%`, `24h` e `100%`; permanecem pendentes de revisão interna e confirmação da Golden antes do lançamento oficial em produção. Não apresente seu caráter provisório na interface pública. Em produção, oculte-os até que a constante `INSTITUTIONAL_METRICS_CONFIRMED` seja aprovada e alterada no código.
- Preserve a linha editorial dos indicadores sobre o fundo `#FBFAF6`: uma regra dourada sutil, quatro colunas alinhadas à esquerda no desktop e grade 2×2 em telas menores. Não adicione cartões, divisores verticais ou título acima.
- Preserve a contagem única na entrada em tela, duração aproximada de 1.400ms, atrasos de 80/100/120ms, entrada de 8px em 300ms, largura estável dos números e conteúdo final sem JavaScript. Não anime os indicadores continuamente.
- A navegação usa texto de 14px no desktop amplo e 13px no desktop médio. O estado padrão é neutro; hover em dispositivos compatíveis usa dourado e elevação de 1px. Marque a seção ativa com azul, largura estável e `aria-current="location"`. No CTA, mova somente a seta diagonal.
- No celular e tablet, o menu é um painel flutuante logo abaixo do header, com 8px de separação. As bordas externas do painel acompanham as do header e ambos usam raio de 18px, contorno sutil e sombra leve. O painel continua alinhado ao header sticky durante a rolagem.
- Mantenha alvos de toque de ao menos 44×44px. Use linhas de navegação com alinhamento e divisores consistentes; os três links sociais devem ser círculos reais de 44×44px, com SVGs centralizados e espaço uniforme. Regras de linhas da navegação se aplicam somente aos links diretos do painel.
- O painel usa altura máxima baseada em `dvh`, respeita safe areas e rola internamente quando faltar espaço, sem bloquear a rolagem geral da página. Fecha ao selecionar um link, pressionar Escape ou tocar fora. O foco vai para o primeiro link ao abrir, segue a seção escolhida ao navegar por âncora, retorna ao botão ao pressionar Escape e o conteúdo fechado fica inerte para teclado e leitores de tela.
- Enquanto o menu estiver aberto, o atalho flutuante do WhatsApp fica oculto; ele reaparece ao fechar. Preserve o logo oficial, a ordem dos itens e o comportamento do botão de contato. Use somente animação CSS curta e respeite `prefers-reduced-motion`. Não use backdrop escurecido.

## Ordem e conteúdo das seções

Mantenha a narrativa nesta ordem: Hero e indicadores, Atendimento e Tecnologia, Sobre a Golden, Avaliações, Soluções, especialização em Odontologia, Contato e rodapé.

### Atendimento e Tecnologia

- Fica logo após o Hero e os indicadores, antes de Sobre a Golden. Use o título editorial “CONECTADOS COM VOCÊ”, o texto “Mais facilidade. / Mais perto de você.” e a frase de apoio aprovada.
- Mantenha a composição compacta e clara com grade Bento assimétrica: cartão do aplicativo azul ocupando duas linhas, WhatsApp em verde suave `#E9F0E9` e área do cliente em `#F0EBDF`.
- URLs aprovadas: App Store `https://apps.apple.com/br/app/golden-contadores/id6762212886`, Google Play `https://play.google.com/store/apps/details?id=br.com.nibo.customer.golden.app&hl=pt_BR`, área do cliente `https://passport.nibo.com.br/Account/Login` e WhatsApp `https://wa.me/5598981790800`. A área do cliente aponta diretamente para o login.
- Mantenha as URLs institucionais em `components/site-data.ts`. Use os selos locais oficiais das lojas sem alterar arte, proporção ou área de respiro.
- A mensagem de WhatsApp é uma representação conceitual. Não acrescente status, horário, avatar, equipe, tempo de resposta ou recursos da plataforma que não foram confirmados. O sistema Controle Fiscal interno não é um produto para clientes.
- Faça a entrada única de título, cartões e telefone com opacidade e transformação. Respeite movimento reduzido e mantenha conteúdo visível sem JavaScript.

### Sobre a Golden

- Use a grade principal: título “SOBRE A GOLDEN” e “Mais que números. / Pessoas que cuidam.” à esquerda no desktop; empilhe o conteúdo em telas estreitas.
- Preserve os valores simples, sem numeração ou cartões: Proximidade — “Entendemos a realidade da sua empresa.”; Excelência — “Responsabilidade em cada entrega.”; Transparência — “Clareza para decisões mais seguras.”
- Use ícones de linha nativos, títulos azuis e descrições neutras legíveis. Preserve a fotografia fornecida e seu enquadramento não destrutivo: cerca de 2,4:1 no desktop, 16:9 no tablet e a proporção original próxima de 4:3 no celular, mantendo todos os rostos visíveis.
- A seção permanece branca. A transição suave do Hero para branco acontece no início de Atendimento e Tecnologia. Não adicione separadores.
- Mantenha próxima e suave a transição entre os valores institucionais e Avaliações. Use `--golden-about-reviews-clearance` para o respiro responsivo dessa relação e `--golden-heading-description-gap` para o espaço entre título e descrição das avaliações. Limite `--golden-reviews-overlap` ao padding inferior de Sobre para a superfície das avaliações nunca encobrir o conteúdo dos pilares. Preserve o degradê existente da superfície de avaliações.
- Anime título, fotografia e valores uma única vez com opacidade e deslocamento de 8px. Respeite movimento reduzido e mantenha o conteúdo disponível sem JavaScript.

### Avaliações

- O proprietário decidiu preservar a integração Google Business Profile existente, com a mesma finalidade institucional e o mesmo estabelecimento. A incerteza contratual permanece em `docs/google-reviews.md`; a migração técnica para cache temporário PostgreSQL e worker não a resolve nem cria autorização adicional. Não transforme essa ressalva em bloqueio genérico da evolução local.
- Posicione as avaliações após Sobre a Golden. Mantenha `#avaliacoes` como âncora direta, fora do menu principal. Durante essa seção, preserve como ativa a seção anterior até Soluções.
- Use a superfície editorial clara aprovada: fundo `#F8F6F0`, cartões brancos, títulos e autores em `#041D42`, destaque em `#69481D`, estrelas em `#B18A45` e bordas `#E6E0D5`.
- Leia somente um snapshot temporário recente e validado. Nunca use dados de demonstração como fallback público. Preserve textos, nomes e notas originais retornados, a atribuição existente e a distinção entre o total do perfil e os comentários retornados.
- Se o snapshot estiver ausente, inválido ou expirado, mostre um estado vazio elegante. Exemplos sintéticos só podem aparecer em desenvolvimento, claramente identificados como demonstração, sem notas ou quantidades inventadas apresentadas como reais.
- Não exiba conteúdo vencido ou indisponível. O snapshot tem validade configurada de 29 dias, com margem abaixo do teto de até 30 dias descrito na política consultada e não forma histórico; o conteúdo é substituído integralmente a cada sincronização bem-sucedida. Renderize textos como texto, valide campos e links e omita autor, foto ou nota ausentes. Use somente a fotografia oficial do autor fornecida pela API; não invente links ou fotos nem baixe cópias. Consulte `docs/google-reviews.md` para as fontes oficiais e a ressalva contratual ainda não resolvida.
- Apresente a foto do autor em avatar circular de 36–40px ao lado do nome, com dimensões reservadas desde a renderização inicial. O avatar não altera a altura definida pelo conteúdo do cartão nem reinicia ou pausa o movimento do mural.
- O worker solicita até 24 avaliações ordenadas por atualização. A página só apresenta registros retornados pelo snapshot; não fabrique nem reordene avaliações para preencher uma linha.
- Use duas linhas em movimento oposto somente quando existirem avaliações distintas e largura medida suficiente para um ciclo contínuo sem repetição simultânea. Cópias visuais são inertes e ficam ocultas para tecnologia assistiva. Pause ao passar o cursor, ao focar e quando um detalhe estiver aberto; suspenda fora da tela ou com a aba inativa e retome sem reiniciar o movimento.
- Preserve velocidades de 132s e 144s, máscara, movimento de entrada, pausas de leitura e ciclos contínuos. Em movimento reduzido e em telas móveis, ofereça conteúdo estático, rolável manualmente e em ordem. O celular usa uma única linha com encaixe de rolagem. Texto longo abre em diálogo acessível sem alterar a altura do cartão.
- O botão final leva ao endereço atual do Google Maps; não adicione convite para solicitar avaliações.
- Faça a passagem da superfície branca para a seção quente e de volta para Soluções com degradês suaves dentro dos espaçamentos existentes. Não use faixa azul ou divisor decorativo.

### Soluções e Odontologia

- Mantenha quatro categorias editoriais de navegação: Começar, Crescer, Gerenciar e Regularizar. Preserve os dez serviços e todos os dados compartilhados em `components/solutions/solution-data.ts`.
- O painel de detalhes tem duas colunas e mostra um serviço expandido por vez. Preserve resumos visíveis e a altura natural do conteúdo; faça uma transição curta ao alternar categorias.
- Mantenha a especialização em Odontologia logo após Soluções. Ela é parte do atendimento a empresas de vários setores e não deve sugerir que a Golden atende somente clínicas odontológicas.
- Use o título azul e dourado, composição em duas colunas no desktop, imagem local quadrada, benefícios compactos, CTA contextual e três diferenciais integrados. A fotografia é ilustrativa, não deve ser descrita como clínica cliente da Golden.
- Os benefícios e descrições comerciais permanecem sujeitos à confirmação da Golden. Não acrescente clientes, credenciais, economia, depoimentos ou garantias de resultado tributário.
- Use quatro ilustrações SVG locais distintas para Começar, Crescer, Gerenciar e Regularizar. O Hero é a única composição orbital. Anime cada ilustração quando sua categoria for selecionada e desative o movimento sob preferência reduzida.
- Preserve ícones Lucide locais em `public/icons/lucide/`, com viewBox 24×24, traço nativo de 2px, junções e extremidades arredondadas e cor herdada. Mantenha o aviso ISC junto aos arquivos.

### Contato e rodapé

- Use um único diálogo de contato em `components/contact/ContactDialog.tsx` para cabeçalho, Hero, serviços e demais CTAs. Mantenha `components/contact/contact-flow.ts` e os dados dos serviços como fonte comum de contexto e motivos.
- O formulário público permanece desativado até aprovação explícita de privacidade e configuração operacional. A rota de backend existe e falha fechada; não apresente confirmações reais nem habilite captação nesta etapa. A ativação futura exige que aviso, finalidade, base legal, retenção, canal de titulares e política pública estejam definidos pelo responsável.
- Não invente URL para política de privacidade. Uma URL confirmada deve existir antes de qualquer captação real.
- Use somente o número institucional configurado em `components/site-data.ts`; confirme-o antes da publicação oficial. O contato direto por WhatsApp permanece separado do formulário.
- Cabeçalho e rodapé usam destinos oficiais de redes sociais em links externos acessíveis, abertos com proteção de nova aba. Não incorpore feeds ou outras integrações externas pendentes.
- A seção final “Grandes parcerias começam com uma conversa” oferece duas ações: diálogo de contato e WhatsApp. Preserve o espaço entre os botões e o rodapé usando o token responsivo `--golden-section-gap`, com um mínimo confortável em telas estreitas. O rodapé mantém seu próprio espaçamento interno superior pelo mesmo token.
- O fechamento do contato termina na cor de fundo natural da seção. O rodapé começa diretamente em azul institucional sólido `#041D42`, sem degradê, sombra, linha ou faixa entre eles. Preserve os degradês suaves já aprovados entre seções claras.
- No rodapé, mantenha símbolo branco, links confirmados de redes, contato, navegação, área do cliente e aplicativos. Atualize o ano automaticamente e omita dados legais ou de contato sem destino ou valor confirmado.

## Movimento, acessibilidade e desempenho

- Use movimento para explicar continuidade ou estado. Mantenha o símbolo estável, órbitas discretas e texto legível.
- Respeite foco de teclado, alvos de toque, áreas seguras e movimento reduzido. SVGs decorativos e composição móvel ficam ocultos para tecnologias assistivas; o link do cabeçalho identifica a empresa.
- Prefira CSS, SVG, `transform`, opacidade e observadores do navegador. Não adicione dependências de animação, atualizações de estado React por quadro ou animações de dimensões de layout.
- Sob `prefers-reduced-motion`, pare órbitas contínuas, remova transições de escala e posição do cabeçalho e preserve os estados funcionais. Sob transparência reduzida, torne a superfície opaca.
- O mural pausa automaticamente ao foco e hover, quando o diálogo de detalhe abre, fora da tela ou quando a aba está oculta; retoma suavemente sem reiniciar o ciclo. Não adicione botões ou controles visuais de pausa. Em dispositivos sem movimento e sob movimento reduzido, use apresentação estática. O celular usa uma única linha com encaixe de rolagem.
- Mantenha rolagem e comportamento sticky suaves no celular. Emulação de navegador valida o layout; o comportamento tátil e de área segura deve ser conferido em aparelho físico antes de ser considerado final.

## Estrutura e publicação

- Componentes institucionais ficam em `components/site`, `hero`, `sections`, `contact`, `motion`, `icons`, `solutions` e `ui`. Estilos da página ficam em `app/site.css`; estilos globais básicos ficam em `app/globals.css`.
- Mantenha Next.js App Router e React como a aplicação institucional. Use Server Components por padrão e reserve Client Components para interações reais. A página inicial deve ser pré-renderizada; o mural consulta uma rota dinâmica ao entrar em tela, sem bloquear o HTML institucional.
- A rota de avaliações lê somente o snapshot temporário validado no PostgreSQL, retorna os campos públicos e envia `Cache-Control: private, no-store`. O navegador nunca chama a API do Google. A sincronização diária fica fora do ciclo de requisição, no worker unificado, e não é criada por visitantes; mantenha a ressalva contratual em `docs/google-reviews.md`.
- Use CSS e APIs nativas antes de adicionar pacotes. Mantenha dependências de runtime limitadas ao framework e bibliotecas indispensáveis; ferramentas de script usadas apenas por desenvolvimento ficam em dependências de desenvolvimento.
- A direção de médio prazo é um monólito modular com worker Node.js independente, PostgreSQL existente, Prisma e Zod. A fila persistente usa tarefas no PostgreSQL; `LISTEN/NOTIFY` serve apenas como sinal de despertar e usa conexão que preserve a sessão. O worker também consulta a fila ao iniciar, após reconexões e em intervalos de segurança.
- Contatos futuros serão persistidos antes da confirmação, com criação da tarefa de notificação na mesma transação. Brevo será o provedor principal e Resend o fallback controlado. Segredos permanecem server-side e staging/produção usam bancos, credenciais e migrações isolados. Essas integrações não estão implementadas nesta etapa.
- O worker unificado processa notificações e sincronização diária de avaliações. Prisma mantém o snapshot temporário e o agendamento persistente; atualizações são atômicas, a apresentação expira em 29 dias e não acumula histórico. Backups físicos e restauração ainda exigem validação operacional antes de habilitar o sync Google em produção. O sync fica desabilitado por padrão em ambiente local/teste e as credenciais são exclusivas do worker.
- Não adicione dependências ou infraestrutura sem necessidade demonstrada. Não introduza Redis, RabbitMQ, Fastify, proxy de imagem, Vercel obrigatório, Zappy ou Instagram.
- Para avaliação em staging, configure `SITE_URL` no build e no runtime com a origem HTTPS de staging. Apenas o domínio oficial em build de produção pode indexar; as demais origens recebem `X-Robots-Tag: noindex, nofollow`.
- Para produção, habilite indexação somente após confirmar domínio e conteúdo institucional. Mantenha indicadores ocultos até serem verificados.
- Credenciais Google pertencem somente ao ambiente protegido do worker e nunca a variáveis `NEXT_PUBLIC_*` ou ao código entregue ao navegador.
- Screenshots, métricas de build, resultados de testes, relatórios pontuais e traces permanecem em diretórios ignorados, fora do Git.
