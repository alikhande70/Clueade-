# ALI Gemini MCP

**Remote MCP server for delegating selected tasks from Claude to Google Gemini.**

This project runs on Cloudflare Workers and exposes an authenticated Streamable HTTP MCP endpoint.

## Tools

| Tool | Purpose |
|---|---|
| `gemini_generate_text` | Delegates a bounded text, analysis, or reasoning task to Gemini |
| `gemini_analyze_image` | Sends a user-provided image and prompt to Gemini |
| `gemini_list_models` | Lists model IDs available to the configured Google AI Studio key |

`GET /health` is a basic health check. `POST /mcp` is the MCP endpoint.

## Important limitation

This server does **not** replace Claude's underlying model. Claude can remain the coordinator, select Skills, call this MCP server, and review Gemini's result. Only tasks actually sent through these tools are processed by Gemini. Claude's own conversation and orchestration may still use Claude usage limits or credits. Google AI Studio quota is separate.

## Deploy to Cloudflare Workers

1. Connect this GitHub repository to a Cloudflare Worker.
2. Add these as **Worker Secrets**, not regular text files or committed variables:
   - `GEMINI_API_KEY`: Google AI Studio API key.
   - `MCP_BEARER_TOKEN`: a long, random token used to protect the MCP endpoint.
3. Optional Worker variable:
   - `GEMINI_MODEL`: defaults to `gemini-3.8-flash`.
4. Deploy the Worker.
5. Verify `https://YOUR-WORKER.workers.dev/health` returns `{"status":"ok", ...}`.
6. Configure the MCP client to connect to `https://YOUR-WORKER.workers.dev/mcp` and send `Authorization: Bearer YOUR_TOKEN`.

Never put real keys or tokens in GitHub, screenshots, prompts, or chat messages. Do not disable endpoint authentication to make a client connect; use an appropriate OAuth setup if that client cannot send a bearer token.

## Local development

```bash
npm install
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put MCP_BEARER_TOKEN
npm run typecheck
npm run dev
```

For local testing, place local-only values in `.dev.vars` and never commit that file.

## Notes

- The MCP handler uses Cloudflare Agents SDK's stateless MCP handler.
- `nodejs_compat` is enabled for the Agents SDK runtime requirements.
- The server does not automatically transfer the full Claude conversation or hidden reasoning to Gemini. Only the explicit tool arguments are sent.
