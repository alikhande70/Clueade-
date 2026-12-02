import { GoogleGenAI } from "@google/genai";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

type Bindings = {
  GEMINI_API_KEY: string;
  GEMINI_MODEL?: string;
  MCP_BEARER_TOKEN: string;
};

const bindings = env as unknown as Bindings;
const DEFAULT_MODEL = "gemini-2.5-flash";
const MAX_IMAGE_BASE64_LENGTH = 10_000_000;

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown provider error";
}

function createServer() {
  const server = new McpServer({ name: "ALI Gemini MCP", version: "0.2.0" });
  const ai = new GoogleGenAI({ apiKey: bindings.GEMINI_API_KEY });
  const defaultModel = bindings.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

  server.registerTool(
    "gemini_generate_text",
    {
      description:
        "Delegate a bounded text, analysis, or reasoning task to Google Gemini. Claude remains the coordinator and should send only the specific task needed.",
      inputSchema: {
        prompt: z.string().trim().min(1).max(30_000),
        model: z.string().trim().min(1).max(120).optional(),
        system_instruction: z.string().max(8_000).optional()
      }
    },
    async ({ prompt, model, system_instruction }) => {
      try {
        const response = await ai.models.generateContent({
          model: model || defaultModel,
          contents: prompt,
          config: system_instruction
            ? { systemInstruction: system_instruction }
            : undefined
        });
        return {
          content: [
            { type: "text", text: response.text || "Gemini returned an empty response." }
          ]
        };
      } catch (error) {
        console.error("gemini_generate_text failed", errorText(error));
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Gemini could not complete this request. Check the model name, API key, and Google AI Studio quota."
            }
          ]
        };
      }
    }
  );

  server.registerTool(
    "gemini_analyze_image",
    {
      description:
        "Analyze an image explicitly supplied by the user. Send only images the user has permission to share.",
      inputSchema: {
        prompt: z.string().trim().min(1).max(10_000),
        mime_type: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
        image_base64: z
          .string()
          .min(1)
          .max(MAX_IMAGE_BASE64_LENGTH)
          .regex(/^[A-Za-z0-9+/]+={0,2}$/, "Expected raw base64 image data"),
        model: z.string().trim().min(1).max(120).optional()
      }
    },
    async ({ prompt, mime_type, image_base64, model }) => {
      try {
        const response = await ai.models.generateContent({
          model: model || defaultModel,
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                { inlineData: { mimeType: mime_type, data: image_base64 } }
              ]
            }
          ]
        });
        return {
          content: [
            { type: "text", text: response.text || "Gemini returned an empty response." }
          ]
        };
      } catch (error) {
        console.error("gemini_analyze_image failed", errorText(error));
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Gemini could not analyze this image. Check the image format, model, API key, and quota."
            }
          ]
        };
      }
    }
  );

  server.registerTool(
    "gemini_list_models",
    {
      description: "List Gemini model IDs visible to the configured Google AI Studio API key.",
      inputSchema: {}
    },
    async () => {
      try {
        const pager = await ai.models.list();
        const models: string[] = [];
        for await (const item of pager) {
          if (item.name) models.push(item.name);
          if (models.length >= 100) break;
        }
        return {
          content: [
            {
              type: "text",
              text: models.length ? models.join("\n") : "No models were returned."
            }
          ]
        };
      } catch (error) {
        console.error("gemini_list_models failed", errorText(error));
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Could not list Gemini models. Check the API key and Google AI Studio access."
            }
          ]
        };
      }
    }
  );

  return server;
}

const mcpHandler = createMcpHandler(createServer, { route: "/mcp" });

export default {
  async fetch(request: Request, _workerEnv: Bindings, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health" && request.method === "GET") {
      return Response.json({ status: "ok", service: "ALI Gemini MCP", version: "0.2.0" });
    }

    if (url.pathname !== "/mcp") {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    if (!bindings.GEMINI_API_KEY || !bindings.MCP_BEARER_TOKEN) {
      return Response.json({ error: "Server secrets are not configured." }, { status: 503 });
    }

    const authorization = request.headers.get("authorization") || "";
    if (authorization !== `Bearer ${bindings.MCP_BEARER_TOKEN}`) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    return mcpHandler(request, _workerEnv, ctx);
  }
};
