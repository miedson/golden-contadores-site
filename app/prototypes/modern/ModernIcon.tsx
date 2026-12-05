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
  | "message-circle"
  | "messages-square"
  | "handshake"
  | "eye"
  | "award"
  | "building"
  | "building-2"
  | "trend-up"
  | "chart-no-axes-combined"
  | "chart-pie"
  | "file-check"
  | "calculator"
  | "heart-pulse"
  | "shopping-bag"
  | "briefcase-business"
  | "truck"
  | "check"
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
      <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H6l-3 2v-6.5a8.5 8.5 0 1 1 18-4Z" />
      <path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" />
    </>
  ),
  "message-circle": (
    <>
      <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H6l-3 2v-6.5a8.5 8.5 0 1 1 18-4Z" />
      <path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" />
    </>
  ),
  "messages-square": (
    <>
      <path d="M20 14a2 2 0 0 1-2 2h-4l-4 4v-4H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2z" />
      <path d="M5 8H4a2 2 0 0 0-2 2v8l4-4" />
      <path d="M9 9h6M9 12h5" />
    </>
  ),
  handshake: (
    <>
      <path d="m8 12 2.3 2.3a2.4 2.4 0 0 0 3.4 0l3.8-3.8" />
      <path d="m7 7 2-2h4l2 2 2-1 4 4-4 4-2-1m-8-6-4 4 4 4 2-1" />
      <path d="m6 16 2 2m8-2 2 2" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="8" r="5" />
      <path d="m8.2 12.2-1.1 9 4.9-2.7 4.9 2.7-1.1-9" />
      <path d="m10.2 8 1.2 1.2 2.5-2.5" />
    </>
  ),
  building: (
    <>
      <path d="M4 20V7l8-4 8 4v13M2 20h20M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M10 20v-3h4v3" />
    </>
  ),
  "building-2": (
    <>
      <path d="M4 22V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v17M2 22h20M17 9h3a2 2 0 0 1 2 2v11" />
      <path d="M8 7h.01M13 7h.01M8 11h.01M13 11h.01M8 15h.01M13 15h.01M10 22v-3h3v3" />
    </>
  ),
  "trend-up": (
    <>
      <path d="M4 19V5M4 19h16M7 15l4-4 3 2 5-7" />
      <path d="M15 6h4v4" />
    </>
  ),
  "chart-no-axes-combined": (
    <>
      <path d="M3 3v18h18" />
      <path d="m7 14 4-4 4 4 6-7" />
      <path d="M17 7h4v4" />
    </>
  ),
  "chart-pie": (
    <>
      <path d="M12 3v9h9A9 9 0 1 1 12 3Z" />
      <path d="M16 3.7A9 9 0 0 1 21.3 9H16V3.7Z" />
    </>
  ),
  "file-check": (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 15l2.5 2.5L16 12" />
    </>
  ),
  calculator: (
    <>
      <rect x="5" y="2.5" width="14" height="19" rx="2" />
      <path d="M8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" />
    </>
  ),
  "heart-pulse": (
    <>
      <path d="M20.8 8.6c0 5-8.8 11.4-8.8 11.4S3.2 13.6 3.2 8.6A4.6 4.6 0 0 1 12 6.3a4.6 4.6 0 0 1 8.8 2.3Z" />
      <path d="M4 12h4l2-3 3 6 2-3h5" />
    </>
  ),
  "shopping-bag": (
    <>
      <path d="M5 8h14l1 13H4L5 8Z" />
      <path d="M9 9V6a3 3 0 0 1 6 0v3" />
    </>
  ),
  "briefcase-business": (
    <>
      <rect x="3" y="7" width="18" height="14" rx="2" />
      <path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2" />
    </>
  ),
  truck: (
    <>
      <path d="M3 6h11v12H3zM14 10h4l3 4v4h-7" />
      <circle cx="7.5" cy="18" r="2" />
      <circle cx="17.5" cy="18" r="2" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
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
