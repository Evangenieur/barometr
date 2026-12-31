/** @type {import('next').NextConfig} */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

// GitHub Pages, the only host with a base path, serves plain files: the link previews drawn on
// request (*.server.tsx) are left out there, and every link shows the general preview.
const isStaticExport = basePath !== '';

const serverConfig = {
  pageExtensions: ['server.tsx', 'tsx', 'ts'],
  experimental: {
    outputFileTracingIncludes: {
      '/og': ['./assets/fonts/*.{woff,ttf}', './node_modules/harfbuzzjs/dist/harfbuzz.wasm', './public/history/*.json'],
      '/view': ['./public/history/*.json'],
    },
    serverComponentsExternalPackages: ['@resvg/resvg-js', 'harfbuzzjs'],
  },
  // Only the links that hold a view are rendered on request; the bare home page stays static
  rewrites: async () => ({
    beforeFiles: ['country', 'card', 'domain', 'year', 'lang'].map((key) => ({
      source: '/',
      has: [{ type: 'query', key }],
      destination: '/view/',
    })),
  }),
};

const nextConfig = {
  ...(isStaticExport ? { output: 'export' } : serverConfig),
  basePath,
  assetPrefix: basePath,
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
  webpack: (config) => {
    // maplibre-gl v4 has "type":"module" in package.json but ships a UMD bundle.
    // Webpack 5 would try to parse it as ESM and fail. Force CJS/auto detection.
    config.module.rules.push({
      test: /node_modules[\\/]maplibre-gl[\\/]dist[\\/]maplibre-gl\.js$/,
      type: 'javascript/auto',
    });
    return config;
  },
};

export default nextConfig;
