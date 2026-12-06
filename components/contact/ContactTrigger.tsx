"use client";

import type { ReactNode } from "react";
import { requestContactDialog, type ContactOpenRequest } from "./contact-flow";

export function ContactTrigger({
  request,
  className,
  children
}: {
  request: ContactOpenRequest;
  className: string;
  children: ReactNode;
}) {
  return (
    <button className={className} type="button" onClick={() => requestContactDialog(request)}>
      {children}
    </button>
  );
}
