import type { PluginContext, PluginExports } from '@hivekeep/sdk'
import { configuredContext, type PluginConfig } from './src/config.ts'
import { NanoGPTAPI } from './src/api.ts'
import { createBridgeRoutes, clientOptions } from './src/bridge.ts'
import { createProviders } from './src/providers.ts'
import { createTools } from './src/tools.ts'
import { ENDPOINTS } from './src/endpoints.ts'

export default function nanogptPlugin(context: PluginContext<PluginConfig>): PluginExports {
  const ctx = configuredContext(context)
  const api = new NanoGPTAPI(clientOptions(ctx))
  const providers = createProviders(ctx)
  const routes = createBridgeRoutes(ctx, api)
  return {
    providers,
    tools: createTools(ctx, api),
    routes,
    async activate() {
      ctx.log.info({ providers: providers.length, documentedOperations: ENDPOINTS.length, bridgeEnabled: routes.length > 0 }, 'NanoGPT plugin activated')
    },
    async deactivate() { ctx.log.info('NanoGPT plugin deactivated') },
  }
}

export { NanoGPTAPI } from './src/api.ts'
export { NanoGPTClient, NanoGPTError } from './src/client.ts'
export { ENDPOINTS, getEndpoint } from './src/endpoints.ts'
