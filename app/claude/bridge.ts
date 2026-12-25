// The extension in the Claude app: tells it which tools there are, and passes every question on to
// Asisten PoE2. Calculates and keeps nothing. Only the protocol may go to stdout.
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { ask } from "./pipe.ts";
import { INSTRUCTIONS, TOOLS } from "./tools.ts";

declare const VERSION: string;

const DATA_DIR = "--data-dir=";
/** The tests use another folder than the player's own. */
const dataDir = process.argv.find((arg) => arg.startsWith(DATA_DIR))?.slice(DATA_DIR.length) ?? join(process.env.APPDATA ?? "", "Asisten PoE2");

const server = new McpServer({ name: "asisten-poe2", title: "Asisten PoE2", version: VERSION }, { instructions: INSTRUCTIONS });
for (const { name, title, description, input } of TOOLS)
  server.registerTool(name, {
    title, description, inputSchema: input,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (args) => {
    const reply = await ask(dataDir, name, args);
    if (!reply.ok) return { isError: true, content: [{ type: "text" as const, text: reply.pesan }] };
    const { ok: _ok, ...answer } = reply;
    return { content: [{ type: "text" as const, text: JSON.stringify(answer) }] };
  });
await server.connect(new StdioServerTransport());
