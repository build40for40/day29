/**
 * A pasted answer arrives as many lines at once. Each one used to count as its own turn,
 * so a three paragraph answer turned into a dozen questions.
 */

const COMMANDS = new Set(["/score", "/file", "/position", "/save", "/quit"]);

/** How long to wait for the rest of a paste before treating the lines so far as the whole answer. */
export const PASTE_GAP_MS = 60;

const isCommand = (line: string) => COMMANDS.has(line.trim().split(" ")[0] ?? "");

/** Lines that arrived together become one message. A command on its own line stays its own entry. */
export function groupLines(lines: string[]): string[] {
  const out: string[] = [];
  let text: string[] = [];
  const flush = () => {
    const joined = text.join("\n").trim();
    if (joined) out.push(joined);
    text = [];
  };
  for (const line of lines) {
    if (isCommand(line)) {
      flush();
      out.push(line.trim());
    } else text.push(line);
  }
  flush();
  return out;
}
