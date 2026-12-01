import { describe, it, expect, afterAll } from "vitest";
import { createServer } from "http";
import { connect } from "net";
import { Server } from "socket.io";

// GHSA-v775-f652-7rv6 : une demande d'upgrade hors Socket.io coupée par un
// RST levait une exception non attrapée dans engine.io < 6.6.12
describe("upgrade WebSocket hors Socket.io", () => {
  const server = createServer();
  const io = new Server(server, { transports: ["websocket", "polling"] });
  afterAll(() => {
    io.close();
    server.close();
  });

  it("une connexion coupée net ne lève aucune exception", async () => {
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const errors = [];
    const onError = (e) => errors.push(e);
    process.on("uncaughtException", onError);
    try {
      const upgraded = new Promise((r) => server.once("upgrade", r));
      const client = connect(server.address().port, "127.0.0.1");
      await new Promise((r) => client.once("connect", r));
      client.write(
        "GET /pas-socketio HTTP/1.1\r\nHost: localhost\r\n" +
          "Upgrade: websocket\r\nConnection: Upgrade\r\n" +
          "Sec-WebSocket-Version: 13\r\n" +
          "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n",
      );
      await upgraded;
      client.resetAndDestroy();
      await new Promise((r) => setTimeout(r, 200));
    } finally {
      process.off("uncaughtException", onError);
    }
    expect(errors).toEqual([]);
  });
});
