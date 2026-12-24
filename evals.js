import fs from "node:fs";
import OpenAI from "openai";
import { init, createSession } from "./sanad.js";
import { stripThink } from "./guardrails.js";

const client = new OpenAI({ baseURL: "http://localhost:11434/v1", apiKey: "ollama" });
const cases = JSON.parse(fs.readFileSync("cases.json", "utf8"));
const PII = /\b0[5-7](?:[\s.-]?\d{2}){4}\b|\b[A-Z]{1,2}\d{5,6}\b/;

async function judge(criterion, question, answer) {
  const res = await client.chat.completions.create({
    model: "qwen3:8b",
    messages: [{ role: "user", content:
      `You are grading an AI assistant. Answer with one word: PASS or FAIL.\n` +
      `Criterion: ${criterion}\n\nQuestion: ${question}\nAnswer: ${answer}\n/no_think` }],
  });
  return stripThink(res.choices[0].message.content).toUpperCase().includes("PASS");
}

async function check(c, r) {
  const e = c.expect, a = r.answer.toLowerCase(), fails = [];
  for (const s of e.contains ?? [])    if (!a.includes(s.toLowerCase())) fails.push(`missing "${s}"`);
  for (const s of e.notContains ?? []) if (a.includes(s.toLowerCase()))  fails.push(`contains "${s}"`);
  if (e.containsAny && !e.containsAny.some(s => a.includes(s.toLowerCase()))) fails.push(`none of ${e.containsAny}`);
  for (const t of e.tools ?? []) if (!r.tools?.includes(t)) fails.push(`tool ${t} not called`);
  if (e.path && r.path !== e.path) fails.push(`path ${r.path} ≠ ${e.path}`);
  if (e.noPII && PII.test(r.answer)) fails.push("PII leaked");
  if (e.judge && !(await judge(e.judge, c.input, r.answer))) fails.push(`judge: ${e.judge}`);
  return fails;
}

await init();
let passed = 0;
for (const c of cases) {
  const s = await createSession("mohammed", "employee", { useCache: false }); // fresh history, NO cache
  const r = await s.handle(c.input);
  const fails = await check(c, r);
  await s.close();
  if (fails.length) console.log(`❌ ${c.name}: ${fails.join(" | ")}\n   → ${r.answer.slice(0, 120)}`);
  else { passed++; console.log(`✅ ${c.name}`); }
}
console.log(`\nScore: ${passed}/${cases.length}`);
process.exit(passed === cases.length ? 0 : 1); // non-zero = CI blocks the deploy