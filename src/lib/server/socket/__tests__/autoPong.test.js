import { describe, it, expect, afterAll } from "vitest";
import { createServer } from "http";
import { connect } from "net";
import { Server } from "socket.io";

// GHSA-37g9-w4hg-h9qr : un client qui envoie des pings sans lire les pongs
// faisait grossir sans limite la mémoire du serveur (ws < 8.23)
describe("pings sans lecture des pongs", () => {
  const server = createServer();
  const io = new Server(server, { transports: ["websocket"] });
  afterAll(() => io.close());

  it("le serveur coupe la connexion au lieu d'empiler les pongs", async () => {
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const opened = new Promise((r) => io.engine.once("connection", r));
    const client = connect(server.address().port, "127.0.0.1");
    client.on("error", () => {});
    await new Promise((r) => client.once("connect", r));
    client.write(
      "GET /socket.io/?EIO=4&transport=websocket HTTP/1.1\r\nHost: localhost\r\n" +
        "Upgrade: websocket\r\nConnection: Upgrade\r\n" +
        "Sec-WebSocket-Version: 13\r\n" +
        "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n",
    );
    const engineSocket = await opened;
    client.pause();
    const closed = new Promise((r) =>
      engineSocket.once("close", () => r(true)),
    );

    const ping = Buffer.concat([
      Buffer.from([0x89, 0xfd, 0, 0, 0, 0]),
      Buffer.alloc(125),
    ]);
    const burst = Buffer.concat(Array(2000).fill(ping));
    for (let i = 0; i < 100 && client.writable; i++) {
      if (!client.write(burst)) await new Promise((r) => setImmediate(r));
    }

    const result = await Promise.race([
      closed,
      new Promise((r) => setTimeout(() => r(false), 3000)),
    ]);
    client.destroy();
    expect(result).toBe(true);
  }, 10000);
});
