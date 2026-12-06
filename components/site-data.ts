export const institutionalContact = {
  whatsappComercialNumber: "+55 98 98179-0800",
  whatsappServiceNumber: "559833047228"
};

const whatsappDigits = (whatsappNumber: string) => whatsappNumber.replace(/\D/g, "");

export const institutionalLinks = {
  whatsapp: `https://wa.me/${whatsappDigits(institutionalContact.whatsappComercialNumber)}`,
  whatsappService: `https://wa.me/${whatsappDigits(institutionalContact.whatsappServiceNumber)}`,
  appStore: "https://apps.apple.com/br/app/golden-contadores/id6762212886",
  googlePlay: "https://play.google.com/store/apps/details?id=br.com.nibo.customer.golden.app&hl=pt_BR",
  customerArea: "https://passport.nibo.com.br/Account/Login",
  googleReviews: "https://www.google.com/maps/search/?api=1&query=Golden%20Contadores%20S%C3%A3o%20Lu%C3%ADs%20MA"
};

export const site = {
  name: "Golden Contadores",
  phone: institutionalContact.whatsappComercialNumber,
  servicePhone: institutionalContact.whatsappServiceNumber,
  email: "atendimento@goldencontadores.com.br",
  whatsappHref: institutionalLinks.whatsapp,
  address: "São Luís - MA",
  ctaLabel: "Falar com um especialista"
};

export const socialLinks = [
  {
    name: "Instagram",
    href: "https://www.instagram.com/golden.contadores/"
  },
  {
    name: "Facebook",
    href: "https://www.facebook.com/golden.contadores/"
  }
];

export const modernSocialLinks = [
  ...socialLinks,
  {
    name: "LinkedIn",
    href: "https://www.linkedin.com/in/golden-contadores-013246339/"
  }
];

export const navItems = [
  { href: "#inicio", label: "Início" },
  { href: "#solucoes", label: "Soluções" },
  { href: "#diferenciais", label: "Diferenciais" },
  { href: "#equipe", label: "Equipe" },
  { href: "#contato", label: "Contato" }
];

export const services = [
  {
    id: "tax-analysis",
    title: "Análise Fiscal",
    summary: "Revise apurações, notas e retenções para identificar inconsistências e organizar ajustes.",
    text: "Revisão de apurações, notas e retenções para identificar inconsistências, reduzir riscos e organizar ajustes com mais previsibilidade.",
    icon: "01"
  },
  {
    id: "business-opening",
    title: "Abertura de Empresa",
    summary: "Defina a estrutura jurídica e organize os primeiros registros da sua empresa.",
    text: "Definição de natureza jurídica, CNAE, inscrições e alvarás, com implantação das rotinas iniciais para a empresa começar estruturada.",
    icon: "02"
  },
  {
    id: "tax-planning",
    title: "Planejamento Tributário",
    summary: "Compare enquadramentos e cenários para orientar decisões tributárias.",
    text: "Simulações de enquadramento, estrutura de pró-labore e distribuição de lucros para buscar economia com segurança e método.",
    icon: "03"
  },
  {
    id: "payroll",
    title: "Folha e Departamento Pessoal",
    summary: "Organize a folha, os encargos e as obrigações da rotina trabalhista.",
    text: "Gestão da rotina trabalhista com folha, encargos e obrigações acessórias para manter a operação em conformidade e bem acompanhada.",
    icon: "04"
  },
  {
    id: "fiscal-address",
    title: "Endereço Fiscal (Sede Virtual)",
    summary: "Estruture a presença fiscal da empresa com praticidade.",
    text: "Suporte para estruturar a presença fiscal da empresa com mais praticidade, especialmente em operações enxutas e digitais.",
    icon: "05"
  },
  {
    id: "mei-migration",
    title: "Migração de MEI para ME/EPP",
    summary: "Prepare a transição para outro porte e organize as novas obrigações.",
    text: "Acompanhamento da transição para um novo porte empresarial, com ajuste de enquadramento e organização das novas obrigações.",
    icon: "06"
  },
  {
    id: "tax-benefits",
    title: "Benefícios Fiscais",
    summary: "Identifique benefícios fiscais ligados à atividade e à localização da empresa.",
    text: "Levantamento de benefícios por atividade e município ou estado, com checklist de requisitos e apoio na implementação.",
    icon: "07"
  },
  {
    id: "income-tax",
    title: "Declaração de IR (PF e PJ)",
    summary: "Organize documentos e acompanhe a preparação e a entrega da declaração.",
    text: "Coleta guiada de documentos, conferência, entrega da declaração e apoio em retificações e notificações.",
    icon: "08"
  },
  {
    id: "company-regularization",
    title: "Regularizações e Alterações Contratuais",
    summary: "Mantenha dados cadastrais e contratos da empresa atualizados.",
    text: "Ajustes cadastrais, alterações societárias e regularizações para manter a empresa atualizada e segura.",
    icon: "09"
  },
  {
    id: "digital-obligations",
    title: "Obrigações Acessórias e SPED",
    summary: "Organize entregas e prazos das obrigações acessórias da empresa.",
    text: "Entrega e acompanhamento de obrigações acessórias com mais organização, prazo e conformidade fiscal.",
    icon: "10"
  }
] as const;

export const moreServicesCard = {
  title: "Outras soluções",
  text: "Entre em contato com a Golden e conheça outras soluções contábeis, fiscais e societárias desenhadas para a rotina da sua empresa."
};

export const stats = [
  { value: "+250", label: "empresas atendidas" },
  { value: "98%", label: "retenção de clientes" },
  { value: "24h", label: "prazo médio de retorno" },
  { value: "100%", label: "foco em conformidade" }
];

export const sectors = [
  "Comércio e varejo",
  "Serviços e agências",
  "Saúde e clínicas",
  "Tecnologia e infoprodutos",
  "Construção e engenharia",
  "Transportes e logística"
];

export const pillars = [
  {
    title: "Leitura real da operação",
    text: "Entendemos a rotina da empresa para organizar o que impacta caixa, tributos, folha e tomada de decisão."
  },
  {
    title: "Ritmo de atendimento próximo",
    text: "Acompanhamento frequente, retorno ágil e menos ruído entre empresário, financeiro e contabilidade."
  },
  {
    title: "Base para crescer com controle",
    text: "Processos, indicadores e disciplina operacional para a empresa evoluir sem perder clareza."
  }
];
