import nextVitals from "eslint-config-next/core-web-vitals";

const config = [...nextVitals];

config.unshift({
  ignores: ["artifacts/**", "coverage/**", "test-results/**", "playwright-report/**"]
});

export default config;
