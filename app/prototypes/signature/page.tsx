import { PrototypeStage } from "../_components/PrototypeStage";

type PageProps = { searchParams: Promise<{ v?: string; data?: string }> };

export default async function SignaturePage({ searchParams }: PageProps) {
  const params = await searchParams;
  return (
    <PrototypeStage
      initialVariant="signature"
      initialSelection={params.v}
      initialWorstCase={params.data === "worst"}
    />
  );
}
