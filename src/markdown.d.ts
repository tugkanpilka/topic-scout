/** The shared placement instruction, bundled as plain text (esbuild `text` loader). */
declare module '*.md' {
  const text: string;
  export default text;
}
