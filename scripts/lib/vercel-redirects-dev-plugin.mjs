import {
  loadVercelRedirectRoutes,
  matchVercelRedirect,
} from './vercel-json-redirects.mjs';

/**
 * Dev/preview only: mirror vercel.json redirects so local URLs match production.
 * Production continues to use vercel.json on Vercel — this does not touch the build output.
 */
export function vercelRedirectsDevPlugin() {
  /** @type {import('@vercel/routing-utils').Route[] | undefined} */
  let routes;

  const getRoutes = () => {
    if (!routes) {
      routes = loadVercelRedirectRoutes();
    }
    return routes;
  };

  /**
   * @param {import('vite').Connect.Server} server
   */
  const attach = (server) => {
    const handler = (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }

      const url = req.url?.split('?')[0];
      if (!url) {
        next();
        return;
      }

      const hit = matchVercelRedirect(url, getRoutes());
      if (!hit) {
        next();
        return;
      }

      res.statusCode = hit.status;
      res.setHeader('Location', hit.location);
      res.end();
    };

    return () => {
      server.middlewares.stack.unshift({ route: '', handle: handler });
    };
  };

  return {
    name: 'vercel-json-redirects-dev',
    apply: 'serve',
    configureServer(server) {
      return attach(server);
    },
    configurePreviewServer(server) {
      return attach(server);
    },
  };
}