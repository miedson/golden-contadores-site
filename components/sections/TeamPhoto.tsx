import Image from "next/image";

export function TeamPhoto() {
  return (
    <figure className="team-image team-image--golden">
      <Image
        src="/team-golden.webp"
        alt="Equipe da Golden Contadores reunida no escritório"
        width={1824}
        height={1376}
        sizes="(max-width: 520px) calc(100vw - 36px), (max-width: 720px) calc(100vw - 40px), (max-width: 1120px) calc(100vw - 48px), (max-width: 1304px) calc(100vw - 64px), 1240px"
        loading="lazy"
      />
      <figcaption><span>EQUIPE GOLDEN CONTADORES</span><span>São Luís · MA</span></figcaption>
    </figure>
  );
}
