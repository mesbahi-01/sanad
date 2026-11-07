// chat.js
import OpenAI from "openai";
import readline from "node:readline/promises";

const client = new OpenAI({ baseURL: "http://localhost:11434/v1", apiKey: "ollama" });

const messages = [
  {
    role: "system",
    content:
      "You are Sanad, the internal assistant of Company X in Fès. " +
      "Answer in the user's language (French, English or Darija). " +
      "Be brief and professional. Never say you are Qwen or mention Alibaba.",
  },
];

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

while (true) {
  const input = await rl.question("You: ");
  messages.push({ role: "user", content: input });

  const res = await client.chat.completions.create({ model: "qwen3:8b", messages });
  const reply = res.choices[0].message.content;
  messages.push({ role: "assistant", content: reply });

  console.log("Sanad:", reply);
  console.log("tokens sent this turn:", res.usage.prompt_tokens);
}