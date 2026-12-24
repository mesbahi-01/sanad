// agent.js — the terminal interface. All the logic lives in sanad.js.
import readline from "node:readline/promises";
import { init, createSession } from "./sanad.js";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

// --- Login: simulates the company's identity provider ---
const users = {
  mohammed: { password: "1234", role: "employee" },
  karim:    { password: "1234", role: "manager" },
  salma:    { password: "1234", role: "hr" },
};
const username = "mohammed"; // await rl.question("Login: ");
const password = "1234";     // await rl.question("Password: ");
if (users[username]?.password !== password) { console.log("Wrong credentials"); process.exit(1); }

await init({ reindex: process.argv.includes("--reindex") });
const s = await createSession(username, users[username].role);

while (true) {
  const r = await s.handle(await rl.question("\nYou: "));
  const tokens = r.spans.reduce((n, sp) => n + (sp.tokens ?? 0), 0);
  for (const t of r.tools) console.log(`  🔧 ${t}`);
  if (r.path === "cache") console.log(`  🔎 cache ${r.cacheScore.toFixed(3)} "${r.cachedQuestion}"`);
  console.log(`\nSanad: ${r.answer}`);
  console.log(`  💰 ${r.path.toUpperCase()} | ${tokens} tokens | ${r.ms} ms | trace ${r.traceId.slice(0, 8)}`);
}
