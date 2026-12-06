// Utility glyphs are local Lucide SVG assets; keep their ISC notice in public/icons/lucide/NOTICE.txt.
export type ModernIconName =
  | "arrow-up-right"
  | "arrow-right"
  | "arrow-down"
  | "arrow-up"
  | "chevron-down"
  | "plus"
  | "close"
  | "people"
  | "users-round"
  | "user-round"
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
  | "mail"
  | "phone"
  | "map-pin"
  | "star";

type ModernIconProps = {
  name: ModernIconName;
  size?: number;
  className?: string;
};

const iconFiles: Record<Exclude<ModernIconName, "star">, string> = {
  "arrow-up-right": "arrow-up-right",
  "arrow-right": "arrow-right",
  "arrow-down": "arrow-down",
  "arrow-up": "arrow-up",
  "chevron-down": "chevron-down",
  plus: "plus",
  close: "x",
  people: "users-round",
  "users-round": "users-round",
  "user-round": "user-round",
  "shield-check": "shield-check",
  message: "message-circle",
  "message-circle": "message-circle",
  "messages-square": "messages-square",
  handshake: "handshake",
  eye: "eye",
  award: "award",
  building: "building",
  "building-2": "building",
  "trend-up": "trending-up",
  "chart-no-axes-combined": "chart-no-axes-combined",
  "chart-pie": "chart-pie",
  "file-check": "file-check",
  calculator: "calculator",
  "heart-pulse": "heart-pulse",
  "shopping-bag": "shopping-bag",
  "briefcase-business": "briefcase-business",
  truck: "truck",
  check: "check",
  workflow: "workflow",
  mail: "mail",
  phone: "phone",
  "map-pin": "map-pin",
};

export function ModernIcon({
  name,
  size = 18,
  className,
}: ModernIconProps) {
  const iconClassName = className ? `modern-icon ${className}` : "modern-icon";

  if (name === "star") {
    return (
      <svg
        className={iconClassName}
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
      </svg>
    );
  }

  const iconUrl = `url("/icons/lucide/${iconFiles[name]}.svg")`;
  return (
    <span
      className={iconClassName}
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        backgroundColor: "currentColor",
        maskImage: iconUrl,
        maskRepeat: "no-repeat",
        maskPosition: "center",
        maskSize: "contain",
        WebkitMaskImage: iconUrl,
        WebkitMaskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        WebkitMaskSize: "contain",
      }}
    />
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
