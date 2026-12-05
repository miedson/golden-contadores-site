import { services } from "@/components/site-data";

export type ModernServiceId = (typeof services)[number]["id"];

export type ModernSolutionCategory = {
  id: "start" | "grow" | "manage" | "regularize";
  number: "01" | "02" | "03" | "04";
  label: string;
  tabDescription: string;
  concept: string;
  description: string;
  serviceIds: readonly ModernServiceId[];
};

export const modernSolutionCategories: readonly ModernSolutionCategory[] = [
  {
    id: "start",
    number: "01",
    label: "Começar",
    tabDescription: "Estruture seu negócio",
    concept: "O primeiro passo para grandes conquistas.",
    description: "Comece sua jornada empresarial com uma estrutura preparada para crescer.",
    serviceIds: ["business-opening", "fiscal-address", "mei-migration"]
  },
  {
    id: "grow",
    number: "02",
    label: "Crescer",
    tabDescription: "Evolua com estratégia",
    concept: "Cresça com estratégia e segurança.",
    description: "Transforme decisões tributárias em oportunidades para sua empresa.",
    serviceIds: ["tax-planning", "tax-benefits"]
  },
  {
    id: "manage",
    number: "03",
    label: "Gerenciar",
    tabDescription: "Simplifique sua rotina",
    concept: "Mais controle. Menos complexidade.",
    description: "Organize as obrigações que fazem parte da rotina empresarial.",
    serviceIds: ["tax-analysis", "payroll", "digital-obligations"]
  },
  {
    id: "regularize",
    number: "04",
    label: "Regularizar",
    tabDescription: "Avance com segurança",
    concept: "Tranquilidade para seguir em frente.",
    description: "Organize pendências e mantenha sua empresa preparada para o futuro.",
    serviceIds: ["income-tax", "company-regularization"]
  }
];

export const generalContactReasons = [
  {
    value: "service:business-opening",
    label: "Quero abrir uma empresa — Abertura de Empresa"
  },
  { value: "topic:change-accountant", label: "Quero trocar de contador" },
  { value: "topic:health-accounting", label: "Contabilidade para dentistas e clínicas" },
  { value: "topic:existing-client", label: "Já sou cliente Golden" },
  { value: "topic:other", label: "Outros assuntos" }
] as const;

export const contactServiceReasons = services
  .filter((service) => service.id !== "business-opening")
  .map((service) => ({
    value: `service:${service.id}`,
    label: service.title
  }));

export const getServiceById = (serviceId: ModernServiceId) =>
  services.find((service) => service.id === serviceId);

export const isModernServiceId = (value: string): value is ModernServiceId =>
  services.some((service) => service.id === value);
