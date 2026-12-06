// @ts-check
import { setIO } from "../../state.js";
import { registerSupport } from "./support.js";
import { registerJoin } from "./join.js";
import { registerLeave } from "./leave.js";
import { registerControl } from "./control.js";
import { registerLaunch } from "./launch.js";
import { registerAnswers } from "./answers.js";
import { registerBuzzer } from "./buzzer.js";
import { registerEvening } from "./evening.js";
import { registerVolume } from "./volume.js";
import { registerReclaim } from "./reclaim.js";

export { createSalonRoom, changeSalonPlaylists } from "./rooms.js";

export function registerSalon(io) {
  setIO(io);
  io.on("connection", (socket) => {
    registerSupport(socket);
    registerJoin(socket, io);
    registerLeave(socket, io);
    registerControl(socket, io);
    registerLaunch(socket, io);
    registerAnswers(socket, io);
    registerBuzzer(socket, io);
    registerEvening(socket, io);
    registerVolume(socket, io);
    registerReclaim(socket, io);
  });
}
