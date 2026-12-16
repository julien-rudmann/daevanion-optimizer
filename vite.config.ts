import { defineConfig, type ProxyOptions } from 'vite';

// The official AION 2 site refuses requests sent from other websites, so the browser asks us and
// we forward (see src/official.ts). render.yaml has the same two rules for the deployed site.
function forward(target: string, prefix: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    rewrite: (path) => path.slice(prefix.length),
    // Send it like a plain server request, as the site expects.
    configure: (proxy) =>
      proxy.on('proxyReq', (req) => {
        req.removeHeader('origin');
        req.removeHeader('referer');
        req.removeHeader('cookie');
      }),
  };
}

const proxy = {
  '/official/site/': forward('https://aion2.plaync.com', '/official/site'),
  '/official/search/': forward('https://api-search.plaync.com', '/official/search'),
};

export default defineConfig({
  server: { proxy },
  preview: { proxy },
});
