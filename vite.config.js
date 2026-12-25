// Minimal Vite config — this is a zero-build static site (plain index.html +
// vendored scripts + generated data bundle). Vite is used only as a dev server.
// /data/<file>.json is served from the database submodule (vendor/raschpetzer-database), as the
// built site has it (scripts/build.mjs copies it into dist/data/): the diorama reads /data/shafts.json.
import { existsSync, createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DB_DATA = fileURLToPath(new URL('./vendor/raschpetzer-database/data/', import.meta.url));
const databaseFacts = {
  name: 'raschpetzer-database-facts',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const m = /^\/data\/([a-z0-9-]+\.json)(?:\?.*)?$/.exec(req.url || '');
      if (!m || !existsSync(DB_DATA + m[1])) return next();
      res.setHeader('Content-Type', 'application/json');
      createReadStream(DB_DATA + m[1]).pipe(res);
    });
  },
};

export default {
  root: '.',
  plugins: [databaseFacts],
  server: { port: 5173, open: true },
  preview: { port: 5173 }
};
