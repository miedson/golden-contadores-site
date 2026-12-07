import nextVitals from "eslint-config-next/core-web-vitals";

const config = [...nextVitals];

config.unshift({
  ignores: [
    "artifacts/**",
    "coverage/**",
    "dist/**",
    "playwright-report/**",
    "src/generated/prisma/**",
    "test-results/**"
  ]
});

export default config;
