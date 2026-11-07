// test.js
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "http://localhost:11434/v1",
  apiKey: "ollama",
});

const res = await client.chat.completions.create({
  model: "qwen3:8b",
  messages: [{ role: "user", content: "Who are you?" }],
});

console.log(res.choices[0].message.content);
console.log(res.usage); // tokens in and out: the "pay by the word" meter