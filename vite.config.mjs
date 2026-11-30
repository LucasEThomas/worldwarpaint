import { defineConfig } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));

// Phaser 2 stays a vendored global (script tags). Vite bundles the client
// modules and, in dev, proxies the Node server's lobby and match sockets.
export default defineConfig({
    root: path.join(root, 'client'),
    publicDir: path.join(root, 'app_server/public'),
    build: {
        outDir: path.join(root, 'app_server/dist'),
        emptyOutDir: true,
        rollupOptions: {
            output: {
                entryFileNames: 'assets/game.js',
                chunkFileNames: 'assets/[name].js',
                assetFileNames: 'assets/[name][extname]'
            }
        }
    },
    server: {
        port: 5173,
        proxy: {
            '/lobby': { target: 'http://127.0.0.1:8080', ws: true },
            '/game': { target: 'http://127.0.0.1:8080', ws: true },
            '/healthz': { target: 'http://127.0.0.1:8080' }
        }
    }
});
