import type { ModernIconName } from "./ModernIcon";

export const dentistryContent = {
  anchor: "especialidades",
  eyebrow: "ESPECIALIZAÇÃO EM ODONTOLOGIA",
  title: ["Você cuida de sorrisos.", "Nós cuidamos do seu negócio."],
  introduction:
    "Contabilidade especializada para dentistas e clínicas odontológicas. Mais tranquilidade para cuidar dos seus pacientes e mais clareza para desenvolver seu negócio.",
  image: {
    src: "/images/odontologia-clinica-ilustrativa.webp",
    alt: "Ambiente odontológico ilustrativo, com cadeira clínica e acabamentos em madeira e tons claros.",
    width: 1254,
    height: 1254,
  },
  benefits: [
    { icon: "calculator", title: "Planejamento tributário especializado" },
    { icon: "chart-pie", title: "Gestão financeira e empresarial" },
    { icon: "file-check", title: "Estruturação e regularização de clínicas" },
  ] satisfies Array<{ icon: ModernIconName; title: string }>,
  differentiators: [
    {
      icon: "heart-pulse",
      title: "Conhecimento do segmento",
      text: "Entendemos as particularidades da rotina odontológica.",
    },
    {
      icon: "chart-no-axes-combined",
      title: "Estratégia para crescer",
      text: "Contabilidade alinhada à evolução da sua clínica.",
    },
    {
      icon: "handshake",
      title: "Parceria próxima",
      text: "Acompanhamento em cada etapa do seu negócio.",
    },
  ] satisfies Array<{ icon: ModernIconName; title: string; text: string }>,
} as const;
