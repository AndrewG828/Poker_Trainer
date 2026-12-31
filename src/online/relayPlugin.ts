/** Brings the relay for tables with friends along, both while developing and when the finished build is served. */
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';
import { attachRelay } from './relay.ts';

function attach({ httpServer, middlewares }: ViteDevServer | PreviewServer): void {
  if (httpServer) middlewares.use(attachRelay(httpServer).answer);
}

export function relay(): Plugin {
  return { name: 'relay', configureServer: attach, configurePreviewServer: attach };
}
