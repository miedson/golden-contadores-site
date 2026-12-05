import type { ReactNode, SVGProps } from "react";

export type ModernIconName =
  | "arrow-up-right"
  | "arrow-right"
  | "arrow-down"
  | "chevron-down"
  | "plus"
  | "close"
  | "people"
  | "shield-check"
  | "message"
  | "building"
  | "trend-up"
  | "workflow"
  | "star";

type ModernIconProps = Omit<SVGProps<SVGSVGElement>, "name"> & {
  name: ModernIconName;
  size?: number;
};

const iconPaths: Record<ModernIconName, ReactNode> = {
  "arrow-up-right": <path d="M7 17 17 7M8 7h9v9" />,
  "arrow-right": <path d="M4 12h15m-6-6 6 6-6 6" />,
  "arrow-down": <path d="M12 4v15m-6-6 6 6 6-6" />,
  "chevron-down": <path d="m6 9 6 6 6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  people: (
    <>
      <path d="M16 20v-1.4a3.2 3.2 0 0 0-3.2-3.2H6.2A3.2 3.2 0 0 0 3 18.6V20" />
      <circle cx="9.5" cy="7.5" r="3.5" />
      <path d="M16 4.2a3.5 3.5 0 0 1 0 6.7M17.8 15.4a3.2 3.2 0 0 1 3.2 3.2V20" />
    </>
  ),
  "shield-check": (
    <>
      <path d="m12 3 7 3v5.2c0 4.2-2.8 7.6-7 9.8-4.2-2.2-7-5.6-7-9.8V6l7-3Z" />
      <path d="m9 11.8 2 2 4-4" />
    </>
  ),
  message: (
    <>
      <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-1.5 2v-6.4a7.5 7.5 0 1 1 16.5-3.1Z" />
      <path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" />
    </>
  ),
  building: (
    <>
      <path d="M4 20V7l8-4 8 4v13M2 20h20M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M10 20v-3h4v3" />
    </>
  ),
  "trend-up": (
    <>
      <path d="M4 19V5M4 19h16M7 15l4-4 3 2 5-7" />
      <path d="M15 6h4v4" />
    </>
  ),
  workflow: (
    <>
      <rect x="3.5" y="4" width="7" height="6" rx="1.5" />
      <rect x="13.5" y="14" width="7" height="6" rx="1.5" />
      <path d="M10.5 7h3a2 2 0 0 1 2 2v5M13.5 17h-3a2 2 0 0 1-2-2v-5" />
    </>
  ),
  star: (
    <path
      d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"
      fill="currentColor"
      stroke="none"
    />
  ),
};

export function ModernIcon({
  name,
  size = 18,
  className,
  ...props
}: ModernIconProps) {
  return (
    <svg
      className={className ? `modern-icon ${className}` : "modern-icon"}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {iconPaths[name]}
    </svg>
  );
}

export function ModernSocialIcon({ name }: { name: string }) {
  if (name === "Instagram") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
        <rect
          className="proposal-social-outline"
          x="3.2"
          y="3.2"
          width="17.6"
          height="17.6"
          rx="5.2"
        />
        <circle className="proposal-social-outline" cx="12" cy="12" r="4.1" />
        <circle className="proposal-social-icon-dot" cx="17.7" cy="6.5" r="1" />
      </svg>
    );
  }

  if (name === "Facebook") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
        <path d="M13.4 21v-8h2.8l.4-3.1h-3.2v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.8-.1-1.7-.2-2.6-.2-2.6 0-4.2 1.5-4.2 4.3v2.2H7.1V13h2.8v8h3.5Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M6.5 8.6H3.2V21h3.3V8.6ZM4.9 3a1.9 1.9 0 1 0 0 3.8A1.9 1.9 0 0 0 4.9 3ZM20.8 13.9c0-3.7-2-5.5-4.7-5.5a4.1 4.1 0 0 0-3.7 2.1V8.6H9.1V21h3.3v-6.1c0-1.6.3-3.2 2.3-3.2s2 1.9 2 3.3V21h3.3l.8-7.1Z" />
    </svg>
  );
}
