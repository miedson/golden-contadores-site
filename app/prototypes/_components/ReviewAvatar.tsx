"use client";

import Image from "next/image";
import { useState } from "react";

export function ReviewAvatar({ name, photo }: { name: string; photo?: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toLocaleUpperCase("pt-BR");

  if (photo && !failed) {
    return (
      <span className="review-avatar">
        <Image
          src={photo}
          alt={"Foto de " + name}
          width={44}
          height={44}
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  return <span className="review-avatar" aria-hidden="true">{initials || "G"}</span>;
}
