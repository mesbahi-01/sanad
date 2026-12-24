import fs from "node:fs";
import crypto from "node:crypto";
import { redactPII } from "./guardrails.js";

const short = (o) => redactPII(typeof o === "string" ? o : JSON.stringify(o) ?? "").slice(0, 200);

export function startTrace(user, input) {
  const trace = { traceId: crypto.randomUUID(), at: new Date().toISOString(),
                  user, input: redactPII(input), spans: [] };
  const t0 = Date.now();
  return {
    async span(name, fn, meta = {}) {
      const s = Date.now();
      try {
        const out = await fn();
        trace.spans.push({ name, ms: Date.now() - s, tokens: out?.usage?.total_tokens, ...meta, out: short(out) });
        return out;
      } catch (e) {
        trace.spans.push({ name, ms: Date.now() - s, error: e.message });
        throw e;
      }
    },
    end(answer, extra = {}) {
      Object.assign(trace, { answer, ms: Date.now() - t0, ...extra });
      fs.appendFileSync("traces.jsonl", JSON.stringify(trace) + "\n");
      return trace;
    },
  };
}