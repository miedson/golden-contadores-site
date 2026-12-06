import { services } from "@/components/site-data";

export type ModernServiceId = (typeof services)[number]["id"];

export type ModernSolutionCategoryId = "start" | "grow" | "manage" | "regularize";

export type ModernSolutionCategory = {
  id: ModernSolutionCategoryId;
  number: "01" | "02" | "03" | "04";
  label: string;
  tabDescription: string;
  concept: string;
  description: string;
  contactCta: string;
  contactReasonId: string;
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
    contactCta: "Quero abrir minha empresa",
    contactReasonId: "service:business-opening",
    serviceIds: ["business-opening", "fiscal-address", "mei-migration"]
  },
  {
    id: "grow",
    number: "02",
    label: "Crescer",
    tabDescription: "Evolua com estratégia",
    concept: "Cresça com estratégia e segurança.",
    description: "Transforme decisões tributárias em oportunidades para sua empresa.",
    contactCta: "Quero crescer com segurança",
    contactReasonId: "topic:business-growth",
    serviceIds: ["tax-planning", "tax-benefits"]
  },
  {
    id: "manage",
    number: "03",
    label: "Gerenciar",
    tabDescription: "Simplifique sua rotina",
    concept: "Mais controle. Menos complexidade.",
    description: "Organize as obrigações que fazem parte da rotina empresarial.",
    contactCta: "Quero simplificar minha gestão",
    contactReasonId: "topic:business-management",
    serviceIds: ["tax-analysis", "payroll", "digital-obligations"]
  },
  {
    id: "regularize",
    number: "04",
    label: "Regularizar",
    tabDescription: "Avance com segurança",
    concept: "Tranquilidade para seguir em frente.",
    description: "Organize pendências e mantenha sua empresa preparada para o futuro.",
    contactCta: "Quero regularizar minha empresa",
    contactReasonId: "service:company-regularization",
    serviceIds: ["income-tax", "company-regularization"]
  }
];

export const generalContactReasons = [
  {
    value: "service:business-opening",
    label: "Quero abrir uma empresa — Abertura de Empresa"
  },
  { value: "topic:change-accountant", label: "Quero trocar de contador" },
  { value: "topic:business-growth", label: "Crescimento empresarial" },
  { value: "topic:business-management", label: "Gestão empresarial" },
  {
    value: "topic:health-accounting",
    label: "Contabilidade para clínicas odontológicas"
  },
  { value: "topic:prospective-client", label: "Tenho interesse em ser cliente" },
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

export const isModernSolutionCategoryId = (
  value: string
): value is ModernSolutionCategoryId =>
  modernSolutionCategories.some((category) => category.id === value);

export const isModernContactReasonId = (value: string) =>
  generalContactReasons.some((reason) => reason.value === value) ||
  contactServiceReasons.some((reason) => reason.value === value);
