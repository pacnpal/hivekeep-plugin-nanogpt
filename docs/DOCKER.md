# Install NanoGPT in Hivekeep Docker

This package targets **Hivekeep 1.10.x with SDK 0.13.x**. The `v1.10.0` source release contains the native provider and plugin route interfaces used here. The default image reference is `ghcr.io/marlburrow/hivekeep:1.10.0`; `HIVEKEEP_IMAGE` lets you select a compatible image or an immutable digest.

The registry manifest for the default `1.10.0` tag was reachable on 2026-12-09 and listed Linux `amd64` and `arm64` images. Its image-index digest was `sha256:3017d6b05b7bb780216e43f8d4f75a5ba42a745d021c4edf04f5d8023bc275f6`. To keep that exact base, set:

```dotenv
HIVEKEEP_IMAGE=ghcr.io/marlburrow/hivekeep@sha256:3017d6b05b7bb780216e43f8d4f75a5ba42a745d021c4edf04f5d8023bc275f6
```

The Docker files were checked against Hivekeep's release source. **An image build and running-container installation were not executed in the development environment**, because Docker was unavailable. The plugin's TypeScript and HTTP/provider contracts are covered by the included automated tests; those checks do not replace a container smoke test on your installation.

## Choose the installation path

| Your setup | Use |
| --- | --- |
| New Hivekeep installation | The included `docker/compose.yaml`, which builds an image containing this plugin. |
| Existing Hivekeep Compose installation | The mount-only override described below. Keep the existing deployment's data volume, image, ports, environment, and encryption settings. |
| You maintain a custom Hivekeep image | Build `docker/Dockerfile` with `HIVEKEEP_IMAGE` set to your compatible base image. |

Hivekeep scans **`/app/plugins/nanogpt`**. `/app/data/plugins` is not the plugin directory. Hivekeep's database, uploaded files, and generated encryption key belong in the persistent `/app/data` volume. These paths follow the upstream plugin loader and Docker configuration.[1][2]

## New installation

Start from the extracted source package, or extract the runtime npm archive into a new directory:

```bash
mkdir hivekeep-nanogpt

tar -xzf /path/to/hivekeep-plugin-nanogpt-1.0.0.tgz \
  -C hivekeep-nanogpt --strip-components=1

cd hivekeep-nanogpt
```

If you already extracted the source archive, change into its `hivekeep-plugin-nanogpt` directory instead.

Create a `.env` file in the package root. The API key is the only NanoGPT credential needed for the native providers and ordinary inference API. You can also leave it blank here and enter it in Hivekeep's encrypted plugin settings after startup.

```dotenv
PORT=3000
HIVEKEEP_IMAGE=ghcr.io/marlburrow/hivekeep:1.10.0
NANOGPT_API_KEY=
NANOGPT_MANAGEMENT_TOKEN=
NANOGPT_SESSION_TOKEN=
NANOGPT_BRIDGE_TOKEN=
ENCRYPTION_KEY=
LOG_LEVEL=info
```

Keep optional credentials empty until you need their endpoint families. `NANOGPT_SESSION_TOKEN` is the complete Cookie header from your own NanoGPT session, not an API key. The HTTP bridge requires a separate bridge credential; follow the main README's bridge configuration instructions.

The empty `ENCRYPTION_KEY` follows the upstream default: Hivekeep creates and stores a key in its data directory when no environment key is supplied. Keeping the named data volume preserves that key. If you provide an explicit encryption key, retain the same value across restarts and upgrades.[3]

Protect the environment file and start the service:

```bash
chmod 600 .env

docker compose --env-file .env -f docker/compose.yaml up -d --build
```

Open [http://localhost:3000](http://localhost:3000), or the host port selected in `PORT`. The example uses the stable Compose project name `hivekeep-nanogpt` and publishes to `127.0.0.1` on the Docker host. Configure your existing reverse proxy or an intentional host binding if other machines need access.

The build copies only `index.ts`, `plugin.json`, `package.json`, `LICENSE`, and `src/` into the image. It keeps the upstream entrypoint, command, healthcheck, and privilege-dropping behavior. It does not install a second SDK or copy development `node_modules`. `Dockerfile.dockerignore` limits the transmitted build context to the runtime files.[2][4]

## Existing Compose installation

Use the **existing deployment directory containing its first Compose file**. Keep using the same Compose project name and original Compose file so its named data volume remains attached. Do not start the new-install Compose example against an existing deployment.

1. Extract the runtime archive into a dedicated plugin folder beside that Compose file:

   ```bash
   mkdir -p ./plugins/nanogpt

   tar -xzf /path/to/hivekeep-plugin-nanogpt-1.0.0.tgz \
     -C ./plugins/nanogpt --strip-components=1
   ```

2. Add an override named `compose.nanogpt.yaml`:

   ```yaml
   services:
     hivekeep:
       volumes:
         - type: bind
           source: ./plugins/nanogpt
           target: /app/plugins/nanogpt
           read_only: true
           bind:
             create_host_path: false
   ```

   Replace the `hivekeep` service key if your existing service has a different name. A ready-to-copy version is supplied at `docker/compose.override.example.yaml` inside the package. With multiple Compose files, bind-mount paths are resolved relative to the first Compose file.[5]

3. Recreate only that service using the same original file and project options as before:

   ```bash
   docker compose -f compose.yaml -f compose.nanogpt.yaml \
     up -d --no-deps hivekeep
   ```

   If your original file is `docker-compose.yml`, use that name instead. If your normal invocation includes `--project-name`, `--env-file`, or other original override files, keep those options and include the NanoGPT override last. This changes the plugin mount while keeping the original data-volume configuration.

4. Enable and configure the plugin in Hivekeep as described below.

Use the runtime archive for this mount. Do not mount a development checkout containing a plugin-local `node_modules/@hivekeep/sdk`, because the host must supply its own SDK module.[6] The plugin folder only needs to be readable by runtime UID/GID **1001**. If your host extraction produced restrictive modes, make the dedicated plugin folder readable:

```bash
chmod -R a+rX ./plugins/nanogpt
```

The mount is read-only, so update this manually managed plugin by replacing its host-side runtime files and reloading or recreating the service. The Hivekeep marketplace updater cannot modify this read-only directory. Keep the old runtime package available if you need to roll back the plugin.

## Enable native providers and tools

After Hivekeep starts:

1. Open **Settings → Plugins**, reload discovery if necessary, and enable **NanoGPT**.
2. Enter the NanoGPT key in the plugin settings unless you supplied `NANOGPT_API_KEY` through the container environment.
3. In **Settings → Providers**, add the **NanoGPT** provider. Its key field may override the plugin-wide key; leaving it empty uses the plugin key when one is configured.
4. Refresh model discovery. Select NanoGPT models or voices for the desired chat, embedding, image, speech, and transcription capabilities. The plugin also contributes a native search provider.
5. Enable the specific plugin tools for each agent that should use the broader NanoGPT API. Hivekeep keeps plugin tools disabled until the agent opts in.[6]

The shared provider type is `plugin:nanogpt:nanogpt`. The native providers share one configured provider row. Plugin-level API tools and the HTTP bridge use the plugin-wide credential configuration.

Environment variables are read when the plugin initializes. Changes to `.env` require recreating the container; changes to Hivekeep plugin settings reload the plugin through Hivekeep's normal configuration flow.

## Verify the container

These commands inspect the installation without making a paid NanoGPT generation request:

```bash
docker compose --env-file .env -f docker/compose.yaml ps

docker compose --env-file .env -f docker/compose.yaml logs --tail=100 hivekeep

docker compose --env-file .env -f docker/compose.yaml exec hivekeep \
  bun -e 'const m = await Bun.file("/app/plugins/nanogpt/plugin.json").json(); console.log({name:m.name,version:m.version})'

docker compose --env-file .env -f docker/compose.yaml exec hivekeep \
  bun -e 'const r=await fetch("http://127.0.0.1:3000/api/health"); console.log(r.status); process.exit(r.ok ? 0 : 1)'
```

For an existing deployment, substitute its original Compose files and options. A successful healthcheck proves Hivekeep is responding; it does not prove a NanoGPT key, model, or paid generation path works. Use the provider's credential check and a deliberate small generation request for those checks.

## Updates and data continuity

For an image-based installation, unpack the new plugin release, preserve your existing `.env`, and rebuild with the same Compose project and data volume:

```bash
docker compose --env-file .env -f docker/compose.yaml up -d --build
```

For a bind-mounted installation, replace the contents of the dedicated runtime plugin folder and reload the plugin in Hivekeep, or recreate the existing service using its normal Compose invocation. Retain `/app/data` and any explicit `ENCRYPTION_KEY`. `docker compose down -v` removes named volumes and is not an upgrade step.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| NanoGPT is missing from Plugins | The directory inside the container must be `/app/plugins/nanogpt`, with `plugin.json` directly inside it. Verify the mount, reload plugins, and inspect startup logs. |
| SDK/module import errors | The base must contain SDK 0.13.x. Remove plugin-local development dependencies from the runtime mount and use the supplied production package. |
| Permission denied reading the plugin | The runtime user is UID/GID 1001. The directory and source files need read/traverse permission. |
| An apparently empty/new Hivekeep installation | Check the Compose project name and original `/app/data` volume binding before proceeding. A different project can create a different named volume. |
| The plugin loads but no API tools appear for an agent | Opt in to the desired plugin tools in that agent's settings. |
| HTTP bridge returns an auth error | Use the separate configured bridge token. A NanoGPT API key is not the bridge token. |
| UI plugin update fails | A read-only bind-mounted plugin is updated through its host files, not the marketplace updater. |

## Sources

1. [Hivekeep v1.10.0 plugin loader — plugin directory and registration](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/src/server/services/plugins.ts)
2. [Hivekeep v1.10.0 Dockerfile](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/docker/Dockerfile) and [entrypoint](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/docker/entrypoint.sh)
3. [Hivekeep v1.10.0 configuration](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/src/server/config.ts) and [official Compose configuration](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/docker/docker-compose.yml)
4. [Docker: build context and Dockerfile-specific ignore files](https://docs.docker.com/build/concepts/context/)
5. [Docker: merge Compose files and relative paths](https://docs.docker.com/compose/how-tos/multiple-compose-files/merge/)
6. [Hivekeep plugin development and lifecycle](https://hivekeep.app/docs/plugins/developing/) and [provider plugin tutorial](https://hivekeep.app/docs/plugins/tutorial-mistral/)
