import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";
import { Server } from "socket.io";
import { withMinifiedCss } from "./scripts/minify-css.mjs";

/** @type {import('vite').Plugin} */
const webSocketServer = {
  name: "webSocketServer",
  configureServer(server) {
    if (!server.httpServer) return;
    // Dynamically import to support ESM modules with top-level await
    Promise.all([
      import("./src/lib/server/socket/game/index.js"),
      import("./src/lib/server/socket/salon/index.js"),
      import("./src/lib/server/socket/presence.js"),
      import("./src/lib/server/services/analytics/buffer.js"),
      import("./src/lib/server/services/journal/buffer.js"),
    ]).then(([{ register }, { registerSalon }, { registerPresence }, a, j]) => {
      const io = new Server(server.httpServer, {
        transports: ["websocket", "polling"],
        perMessageDeflate: { threshold: 1024 },
      });
      register(io);
      registerSalon(io);
      registerPresence(io);
      a.startAnalytics();
      j.startJournal();
      console.log("[ZIK] Socket.IO attache au serveur Vite");
    });
  },
};

/** @type {import('vite').UserConfig} */
export default {
  plugins: [
    sveltekit({
      adapter: withMinifiedCss(adapter({ out: "build" })),
    }),
    webSocketServer,
  ],
  build: { target: "es2020" },
};
