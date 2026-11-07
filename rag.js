import OpenAI from "openai";
import fs from "node:fs";
import readline from "node:readline/promises";

const client = new OpenAI({ baseURL: "http://localhost:11434/v1", apiKey: "ollama" });

// --- 1. Chunk: one paragraph = one card, with the doc title on top ---
const chunks = [];
for (const file of fs.readdirSync("docs")) {
  const text = fs.readFileSync(`docs/${file}`, "utf8");
  const [titleLine, ...rest] = text.split("\n");
  const title = titleLine.replace("# ", "");
  for (const para of rest.join("\n").split(/\n\s*\n/)) {
    if (para.trim()) chunks.push({ source: file, text: `${title}: ${para.trim()}` });
  }
}

// --- 2. Embed every card once ---
const emb = await client.embeddings.create({ model: "bge-m3", input: chunks.map(c => c.text) });
chunks.forEach((c, i) => (c.vector = emb.data[i].embedding));
console.log(`Indexed ${chunks.length} chunks`);

// --- 3. The librarian: cosine similarity ---
const cosine = (a, b) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
};

async function retrieve(question, k = 3) {
  const q = (await client.embeddings.create({ model: "bge-m3", input: question })).data[0].embedding;
  return chunks
    .map(c => ({ ...c, score: cosine(q, c.vector) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

// --- 4. Augment + generate ---
const messages = [{
  role: "system",
  content:
    "You are Sanad, the internal assistant of Company X. Answer in the user's language. " +
    "Answer ONLY from the CONTEXT provided. If the answer is not in it, say you don't know. " +
    "Cite the source file in brackets, e.g. [conges.md].",
}];

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
while (true) {
  const question = await rl.question("\nYou: ");
  const hits = await retrieve(question);

  console.log("\n--- librarian picked ---");
  hits.forEach(h => console.log(h.score.toFixed(3), h.source, "|", h.text.slice(0, 60)));

  const context = hits.map(h => `[${h.source}] ${h.text}`).join("\n");
  messages.push({ role: "user", content: `CONTEXT:\n${context}\n\nQUESTION: ${question}` });

  const res = await client.chat.completions.create({ model: "qwen3:8b", messages });
  const reply = res.choices[0].message.content;
  messages.push({ role: "assistant", content: reply });
  console.log("\nSanad:", reply);
}