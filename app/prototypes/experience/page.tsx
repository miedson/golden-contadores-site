import { PrototypeStage } from "../_components/PrototypeStage";

type PageProps = { searchParams: Promise<{ v?: string; data?: string }> };

export default async function ExperiencePage({ searchParams }: PageProps) {
  const params = await searchParams;
  return (
    <PrototypeStage
      initialVariant="experience"
      initialSelection={params.v}
      initialWorstCase={params.data === "worst"}
    />
  );
}
