import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import vercel from '@astrojs/vercel';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { visualizer } from 'rollup-plugin-visualizer';
import { remarkImagePath } from './src/plugins/remarkImagePath.mjs';
import { syncPublicImages } from './scripts/lib/sync-public-images.mjs';
import { themeApplyMapPlugin } from './scripts/lib/theme-apply-map-plugin.mjs';
import { vercelRedirectsDevPlugin } from './scripts/lib/vercel-redirects-dev-plugin.mjs';
import { isIndexedSitemapPage } from './src/data/searchIndexConfig.ts';
import { resolveSitemapLastmod } from './src/utils/sitemapLastmod.ts';

const MANUAL_CHUNKS = [
  // Vendor packages first — keep them free of app-component cycles.
  ['react-vendor', ['node_modules/react/', 'node_modules/react-dom/', 'node_modules/scheduler/']],
  // careerOdysseyLazy anchors Vite's shared import() helper off career-components; keep chunk early.
  ['lcp-defer', ['src/utils/deferUntilAfterLcp.ts', 'src/utils/observerPool.ts', 'src/components/careerOdysseyLazy.ts']],
  // The chart and scene share positions without pulling the renderer into the chart.
  ['career-world', ['src/components/career-odyssey/archipelagoWorld.ts']],
  // The home, diorama and career scenes load the renderer via dynamic imports.
  ['homes-3d.engine', ['node_modules/three/']],
  ['homes-3d', ['node_modules/three-stdlib/', 'node_modules/@react-three/', 'src/components/homes/HomeScene.tsx', 'src/components/diorama/DioramaScene.tsx', 'src/components/career-odyssey/CareerArchipelagoScene.tsx']],
  // json-render + Zod for /daily-themes only — ThemesExplorerMount must stay out of this graph.
  [
    'themes-explorer',
    [
      'node_modules/@json-render/',
      'node_modules/zod/',
      'src/components/generative-ui/ThemesExplorer.tsx',
      'src/components/generative-ui/ThemeSpecRenderer.tsx',
      'src/components/generative-ui/catalog.ts',
      'src/components/generative-ui/registry.tsx',
      'src/components/generative-ui/themeExplorer.ts',
      'src/components/generative-ui/zodClientConfig.ts',
    ],
  ],
  ['motion', ['node_modules/motion/', 'node_modules/framer-motion/', 'node_modules/motion-dom/', 'node_modules/motion-utils/']],
  ['paper-shaders', ['node_modules/@paper-design/shaders-react/', 'node_modules/@paper-design/shaders/']],
  // Navigation and arcade listeners run on every page. Keep them out of the hero and motion bundles.
  ['viewport-capabilities', ['src/utils/viewport-capabilities.ts', 'src/utils/breakpoints.ts', 'src/utils/pageActivity.ts']],
  // Shared with the server preview and loaded before motion.
  ['hero-headline', ['src/components/hero/HeroTitle.tsx', 'src/components/hero/CardFace.tsx']],
  ['career-components', ['src/components/CareerOdysseyWrapper.tsx']],
  [
    'hero-components',
    [
      'src/components/CardStackHero.tsx',
      // CardStackHeroLazy stays out — island entry must not pull hero-components until after LCP.
      'src/components/hero/types.ts',
      'src/components/hero/CardBase.tsx',
      'src/components/hero/layouts/StackedFanLayout.tsx',
      // HeroImageShader stays out — heroImageShaderMount lazy-loads it and must not
      // pull CardStackHero / motion onto every page.
    ],
  ],
  [
    'shader-components',
    [
      'src/components/ShaderBackground.tsx',
      'src/components/HeroImageShader.tsx',
    ],
  ],
  // Lazy shader mounts on every layout — keep out of utils/career-components graph so
  // no-shader pages never static-import react-vendor (via shared Vite preload helper).
  ['shader-bootstrap', ['src/utils/shaderBootstrap.ts']],
  [
    'shader-mount',
    [
      'src/utils/shader-mount-entry.ts',
      'src/utils/shaderBackgroundMount.ts',
      'src/utils/heroImageShaderMount.ts',
    ],
  ],
  // Experimental WebMCP — lazy-loaded from MainLayout; keep out of site-wide utils chunk.
  ['webmcp', ['src/utils/webmcp.ts', 'src/scripts/webmcp.ts']],
  ['agent-experience', ['src/scripts/agent-experience.ts', 'src/utils/agentExperienceMetrics.ts']],
  ['utils', ['src/utils/', 'src/plugins/']],
  // Search easter egg — dynamic import from command-palette-bootstrap only.
  // After utils so pageInertLock stays in utils (nav mobile menu imports it).
  ['command-palette', ['src/scripts/command-palette.ts']],
];

// Explicit priority prevents a late-loading feature from capturing shared React
// dependencies and turning a dynamic import into a site-wide renderer download.
const chunkGroups = MANUAL_CHUNKS.map(([name, matchers], index) => ({
  name,
  priority: MANUAL_CHUNKS.length - index,
  test: (id) => matchers.some(matcher => id.replace(/\\/g, '/').includes(matcher)),
}));

/**
 * Dev-only: Astro's routeGuard 404s HTML navigations when a file exists at
 * repo root (`existsAtRootAsFile`). That shadows `src/pages/*.md.ts` routes.
 * Unshift after Astro installs the guard so those markdown files are served.
 */
function serveRootMarkdownRoutesPlugin() {
  return {
    name: 'serve-root-markdown-routes',
    enforce: 'post',
    configureServer(server) {
      const handler = (req, res, next) => {
        const url = req.url?.split('?')[0];
        /** @type {Record<string, string>} */
        const rootMarkdown = {
          '/design.md': 'design.md',
        };
        const markdownFile = url ? rootMarkdown[url] : undefined;
        if (!markdownFile) {
          next();
          return;
        }

        try {
          const markdown = readFileSync(join(process.cwd(), markdownFile), 'utf8');
          res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
          res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
          res.end(markdown);
        } catch {
          next();
        }
      };

      return () => {
        server.middlewares.stack.unshift({ route: '', handle: handler });
      };
    },
  };
}

/** Populate public/images from src/assets/images (single source of truth). */
function copyAssetsPlugin() {
  const sync = () => {
    const { copied } = syncPublicImages();
    if (copied) {
      console.log('✓ Synced src/assets/images → public/images');
    }
  };
  return {
    name: 'copy-assets-images',
    buildStart() {
      sync();
    },
    configureServer() {
      sync();
    },
  };
}

export default defineConfig({
  output: 'static',
  adapter: vercel(),
  site: 'https://www.davidhoang.com',
  trailingSlash: 'never',
  devToolbar: {
    enabled: false,
  },
  image: {
    layout: 'constrained',
    responsiveStyles: true,
  },
  markdown: {
    processor: unified({
      remarkPlugins: [remarkImagePath],
    }),
  },
  prefetch: {
    // Opt-in only — prefetchAll burns bandwidth on footer/long-tail links after LCP.
    // Primary nav links set data-astro-prefetch where needed.
    prefetchAll: false,
    defaultStrategy: 'hover',
  },
  integrations: [
    react(),
    sitemap({
      filter: isIndexedSitemapPage,
      serialize(item) {
        const lastmod = resolveSitemapLastmod(item.url);
        if (!lastmod) return item;
        return { ...item, lastmod };
      },
    }),
  ],
  vite: {
    resolve: {
      alias: {
        'three-core': fileURLToPath(
          new URL('./node_modules/three/build/three.module.js', import.meta.url),
        ),
        three: fileURLToPath(new URL('./src/shims/three.ts', import.meta.url)),
      },
    },
    plugins: [
      tailwindcss(),
      vercelRedirectsDevPlugin(),
      serveRootMarkdownRoutesPlugin(),
      copyAssetsPlugin(),
      themeApplyMapPlugin(),
      ...(process.env.ANALYZE ? [visualizer({
        filename: 'dist/bundle-stats.html',
        open: process.env.ANALYZE_OPEN === 'true',
        gzipSize: true,
        brotliSize: true,
      })] : []),
    ],
    // Disable caching in development to prevent stale module issues
    server: {
      hmr: {
        overlay: true,
      },
      allowedHosts: [
        '.vibepocket.link',
        'localhost',
      ],
    },
    build: {
      // Cache the shared contents navigation across About and Writing instead
      // of repeating its styles and scroll tracking in every article's HTML.
      assetsInlineLimit(file) {
        if (file.includes('/ContentsNav.')) return false;
      },
      // Enable minification with terser for better compression
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: true, // Remove console.logs in production
          drop_debugger: true,
          pure_funcs: ['console.info', 'console.debug', 'console.warn']
        },
        mangle: true, // Shorten variable names
        format: {
          comments: false // Remove comments
        }
      },
      // Add content hash to filenames for proper cache busting + bundle optimization
      rollupOptions: {
        output: {
          entryFileNames: 'assets/[name].[hash].js',
          chunkFileNames: 'assets/[name].[hash].js',
          assetFileNames: 'assets/[name].[hash].[ext]',
          // Manual chunks for heavy libraries and components.
          codeSplitting: { groups: chunkGroups },
        }
      },
      // Increase chunk size warnings threshold
      chunkSizeWarningLimit: 1000,
      // Additional optimizations
      cssCodeSplit: true, // Split CSS into separate files
      sourcemap: false, // Disable sourcemaps in production for smaller builds
    },
    // Optimize dependencies
    optimizeDeps: {
      include: ['react', 'react-dom'],
      exclude: ['@astrojs/react']
    },
  },
}); 
