"use client";

import type { ReactNode } from "react";
import { requestModernContact, type ModernContactOpenRequest } from "./contact-flow";

export function ModernContactTrigger({
  request,
  className,
  children
}: {
  request: ModernContactOpenRequest;
  className: string;
  children: ReactNode;
}) {
  return (
    <button className={className} type="button" onClick={() => requestModernContact(request)}>
      {children}
    </button>
  );
}
