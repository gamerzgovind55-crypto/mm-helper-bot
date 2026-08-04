import { createServer } from "node:http";
import { startDiscordBot } from "./discord.js";
import { error, info } from "./logger.js";

const port = Number(process.env.PORT ?? 10000);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error("PORT must be a positive integer.");
}

const server = createServer((request, response) => {
  if (request.url === "/healthz") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok" }));
    return;
  }
  response.writeHead(404);
  response.end("Not found");
});

server.listen(port, () => {
  info(`Health server listening on port ${port}.`);
});

startDiscordBot().catch((cause) => {
  error("Discord bot failed to start.", cause);
  server.close(() => process.exit(1));
});

process.on("SIGTERM", () => {
  server.close(() => process.exit(0));
});