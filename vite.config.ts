import {combinedHistory} from "./scripts/combined-history.mjs";
import {copyRuntimeAssets} from "./scripts/public-assets.ts";
import {defineConfig, type Plugin} from "vite";
import react from "@vitejs/plugin-react";
import {NodePackageImporter} from "sass-embedded";

const DEV_CONNECT = "connect-src 'self' https://bls.bindul.name https://api.github.com https://*.google-analytics.com https://*.analytics.google.com";
const DEV_CONNECT_WITH_HMR = DEV_CONNECT + " ws://localhost:* ws://127.0.0.1:*";

const localServerOptions = {
    host: "127.0.0.1",
    strictPort: true,
    cors: false,
    allowedHosts: ["localhost", "127.0.0.1"],
};

function historyPlugin(): Plugin {
  const prefix = "data/leaguesecretary-beer-history/";
  return {
    name: "bls-combined-history",
    generateBundle() {
      for (const [path, source] of combinedHistory()) {
        this.emitFile({type: "asset", fileName: prefix + path, source});
      }
    },
    configureServer(server) {
      const files = combinedHistory();
      server.middlewares.use(server.config.base + prefix, (req, res, next) => {
        const json = files.get((req.url ?? "").split("?")[0].slice(1));
        if (!json) {
          next();
          return;
        }
        res.setHeader("Content-Type", "application/json");
        res.end(json);
      });
    },
  };
}

function accountsPlugin(): Plugin {
  let enabled = false;
  return {
    name: "bls-accounts",
    config(_, {mode}) {
      enabled = mode === "production" || mode === "test-copy";
      return {define: {"import.meta.env.ACCOUNTS": JSON.stringify(enabled)}};
    },
    transformIndexHtml(html) {
      if (!enabled) return html;
      return html
        .replace("script-src 'self'", "script-src 'self' https://apis.google.com")
        .replace("frame-src 'none'", "frame-src https://boom-board-c5cc5.firebaseapp.com")
        .replace("connect-src 'self'", "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com");
    },
  };
}

export default defineConfig(({command}) => ({
  base: "/bls/",
  plugins: [
    react(),
    historyPlugin(),
    {name:"bls-runtime-assets",closeBundle(){if(command === "build")copyRuntimeAssets("public", "dist", true);}},
    {
      name: "bls-dev-csp",
      transformIndexHtml(html) {
        if (command !== "serve") return html;
        return html
          .replace(DEV_CONNECT, DEV_CONNECT_WITH_HMR)
          .replace("; upgrade-insecure-requests", "");
      },
    },
    accountsPlugin(),
  ],
  build: {
    copyPublicDir: false,
    minify: true,
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "router",
              includeDependenciesRecursively: false,
              test: /node_modules\/react-router\//,
            },
            {
              name: "apexcharts",
              // Keep shared React out of the chart chunk so the home page can skip it.
              includeDependenciesRecursively: false,
              test: /node_modules\/(react-apexcharts|apexcharts)/,
            },
          ],
        },
      },
    },
  },
  server: {
    ...localServerOptions,
    fs: {strict: true},
  },
  preview: localServerOptions,
  css: {
    postcss: {
      plugins: [{
        postcssPlugin: "remove-hover-styles",
        Rule(rule) {
          const selectors = rule.selectors.filter(selector => !/:hover\b/.test(selector));
          if (!selectors.length) rule.remove();
          else if (selectors.length !== rule.selectors.length) rule.selectors = selectors;
        },
      }],
    },
    preprocessorOptions: {
      scss: {
        importers: [new NodePackageImporter()],
        loadPaths: ["./node_modules/"],
        silenceDeprecations: [
          "import",
          "color-functions",
          "global-builtin",
          "if-function",
        ],
      },
    },
  },
}));
