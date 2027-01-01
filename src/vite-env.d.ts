/// <reference types="vite/client" />

/** src/core/embed.ts bundled into one minified script; see vite.config.ts. */
declare module 'virtual:engine-source' {
  const source: string;
  export default source;
}
