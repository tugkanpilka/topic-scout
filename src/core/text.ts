/** The words of a text on one line, runs of white space made one space. */
export function oneLine(text: string): string {
  return text.split(/\s+/).filter(Boolean).join(' ');
}
