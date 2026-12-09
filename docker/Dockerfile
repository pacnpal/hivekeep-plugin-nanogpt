# The base supplies Bun, the matching @hivekeep/sdk, its entrypoint, and healthcheck.
# Override with an immutable digest or another compatible Hivekeep 1.x image.
ARG HIVEKEEP_IMAGE=ghcr.io/marlburrow/hivekeep:1.10.0
FROM ${HIVEKEEP_IMAGE}

LABEL org.opencontainers.image.title="Hivekeep with NanoGPT plugin" \
      org.opencontainers.image.description="Hivekeep with NanoGPT native providers and complete documented API access"

# Do not install the SDK again: its runtime module identity must match the host.
# The host scans /app/plugins, not /app/data/plugins.
COPY --chown=1001:1001 index.ts plugin.json package.json LICENSE /app/plugins/nanogpt/
COPY --chown=1001:1001 src/ /app/plugins/nanogpt/src/

# Retain the upstream WORKDIR, ENTRYPOINT, CMD, healthcheck and runtime user flow.
