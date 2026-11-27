import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { GoogleGenAI } from "@google/genai";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveAiClient } from "@/services/ai/client";

/**
 * Transport proof for `gemini-3.5-flash-lite` (Phases 2 and 8).
 *
 * A real Google call needs a key, which this repository must never hold. What can
 * be proven offline is everything up to Google's edge:
 *
 *  - the **official SDK** (`@google/genai`) accepts the model id and builds the
 *    documented `models/{id}:generateContent` path — so the id is not rewritten and
 *    no other model is substituted;
 *  - the request carries the key in the `x-goog-api-key` header and nowhere in the
 *    body, and the body contains only `systemInstruction` and
 *    `generationConfig.responseMimeType` — no `temperature`, `topP`, `topK`,
 *    `frequencyPenalty` or `presencePenalty`, which 3.5 Flash-Lite either ignores or
 *    rejects outright;
 *  - a JSON answer is parsed back through the SDK's `response.text`.
 *
 * The server below is a local stub; it is not Google and this is not a live call.
 */

interface Captured {
  url: string;
  method: string;
  apiKeyHeader: string | undefined;
  body: Record<string, unknown> | null;
}

const captured: Captured[] = [];
let server: Server;
let baseUrl = "";

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      let body: Record<string, unknown> | null = null;
      try {
        body = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        body = null;
      }
      captured.push({
        url: req.url ?? "",
        method: req.method ?? "",
        apiKeyHeader: req.headers["x-goog-api-key"] as string | undefined,
        body,
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '{"headline":"Move outdoor time to the cleaner window."}' }],
              },
              finishReason: "STOP",
            },
          ],
        }),
      );
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("Gemini transport for gemini-3.5-flash-lite", () => {
  it("sends the configured model id verbatim and parses a JSON answer", async () => {
    const state = resolveAiClient(
      {
        AI_ENABLED: true,
        GEMINI_API_KEY: "test-key-0123456789abcdef",
        GEMINI_MODEL: "gemini-3.5-flash-lite",
      },
      (apiKey) => new GoogleGenAI({ apiKey, httpOptions: { baseUrl } }),
    );
    expect(state.status).toBe("ready");
    if (state.status !== "ready") return;

    const answer = await state.client.models.generateContent({
      model: state.model,
      contents: JSON.stringify({ workflow: "briefing" }),
      config: {
        systemInstruction: "You narrate facts.",
        responseMimeType: "application/json",
        responseJsonSchema: {
          type: "object",
          additionalProperties: false,
          required: ["headline"],
          properties: { headline: { type: "string", minLength: 20 } },
        },
      },
    });

    expect(captured).toHaveLength(1);
    const request = captured[0]!;
    expect(request.method).toBe("POST");
    expect(request.url).toContain("/models/gemini-3.5-flash-lite:generateContent");
    expect(request.url).not.toContain("gemini-3.8-flash");
    expect(request.apiKeyHeader).toBe("test-key-0123456789abcdef");

    const text = typeof answer.text === "string" ? answer.text : "";
    expect(JSON.parse(text)).toEqual({
      headline: "Move outdoor time to the cleaner window.",
    });
  });

  it("sends only parameters gemini-3.5-flash-lite supports", async () => {
    const body = captured[0]!.body ?? {};
    const serialised = JSON.stringify(body);
    const generation = (body["generationConfig"] ?? {}) as Record<string, unknown>;

    expect(body["systemInstruction"]).toBeDefined();
    expect(generation["responseMimeType"]).toBe("application/json");
    // The documented structured-output pair: a mime type *and* a schema.
    expect(serialised).toContain("responseJsonSchema");
    expect(serialised).toContain("additionalProperties");
    // 3.5 Flash-Lite ignores custom sampling values and throws on penalties.
    for (const banned of [
      "temperature",
      "topP",
      "topK",
      "frequencyPenalty",
      "presencePenalty",
      "candidateCount",
      "thinkingConfig",
    ]) {
      expect(serialised).not.toContain(`"${banned}"`);
    }
  });

  it("keeps the key out of the request body", async () => {
    const serialised = JSON.stringify(captured[0]!.body ?? {});
    expect(serialised).not.toContain("test-key-0123456789abcdef");
  });
});
