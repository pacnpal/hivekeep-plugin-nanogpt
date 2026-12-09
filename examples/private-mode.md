# Private Mode with the official NanoGPT proxy

NanoGPT Private Mode requires its official local proxy to verify attestation and encrypt request bodies. Merely selecting a `private/*` model on the standard API does not provide Private Mode. This plugin's ordinary NanoGPT provider and bridge do not implement that encryption protocol.[1]

Use the official proxy with Hivekeep's existing **OpenAI-compatible** provider. That provider accepts a base URL including `/v1` and can discover models from the local proxy.[2]

## Docker topology

The proxy accepts local clients. A Docker companion service can share Hivekeep's network namespace, making its loopback listener reachable by Hivekeep without publishing the proxy port.[1][3]

The following is a deployment example, **not an executed or validated Private Mode deployment**. Select a supported Node.js image whose runtime satisfies NanoGPT's current minimum version; the documented release requires Node 22.23.4, 24.22.1, 26.12.1, or a later supported patch.[1]

Save this alongside your existing Compose files as `compose.private-mode.yaml`:

```yaml
services:
  nanogpt-private:
    image: ${NANOGPT_PRIVATE_NODE_IMAGE:?Set a supported Node.js runtime image}
    network_mode: "service:hivekeep"
    depends_on:
      - hivekeep
    environment:
      NANOGPT_API_KEY: ${NANOGPT_PRIVATE_API_KEY:?Set the proxy NanoGPT API key}
    command:
      - npx
      - --yes
      - "@nanogpt/private-mode@0.2.31"
      - --api-base
      - "https://api.nano-gpt.com"
    restart: unless-stopped
```

Replace `hivekeep` in both references if your existing service has another name. Set `NANOGPT_PRIVATE_NODE_IMAGE` to your selected supported Node image and `NANOGPT_PRIVATE_API_KEY` in the same environment file used by your normal Compose deployment. The companion needs `npx` and internet access to install the explicitly selected official package at startup.

Include the extra Compose file in your existing deployment command, preserving its original project name, data volume, and other options. Recreate the companion when replacing the Hivekeep container so it joins the current container's network namespace.

## Hivekeep settings

In **Settings → Providers**, add **OpenAI-compatible**:

| Field | Value |
| --- | --- |
| Base URL | `http://127.0.0.1:8787/v1` |
| API key | `unused` |

Refresh models and select a model returned by the proxy. Keep the real NanoGPT key in the proxy process. Account for long reasoning requests in the caller's timeout settings.[1]

Private Mode currently supports its documented Chat Completions workflow. Responses, batches, and web search are unavailable through that proxy. Hivekeep and any locally executed tools still process plaintext locally.[1] Use the official package's status and attestation endpoints when reviewing the running proxy; this guide does not claim a successful attestation or encrypted inference test.

## Sources

1. [NanoGPT Private Mode API and official proxy instructions](https://docs.nano-gpt.com/api-reference/miscellaneous/private-mode)
2. [Hivekeep v1.10.0 OpenAI-compatible provider](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/src/server/llm/llm/openai-compatible.ts)
3. [Docker Compose network_mode reference](https://docs.docker.com/reference/compose-file/container-spec/#network_mode)
