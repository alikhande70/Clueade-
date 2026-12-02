# Security

- Never commit `.env`, `.dev.vars`, API keys, bearer tokens, or Cloudflare credentials.
- Store `GEMINI_API_KEY` and `MCP_BEARER_TOKEN` as Cloudflare Worker Secrets.
- Keep `/mcp` protected by bearer-token authentication. Do not expose it unauthenticated.
- Rotate secrets immediately if they are ever exposed.
- Do not send private or sensitive user data to Gemini unless the user has explicitly approved that transfer.
- Image analysis accepts only explicitly supplied base64 image data and limits input size.
- Provider error details are logged server-side; generic errors are returned to the MCP caller.
