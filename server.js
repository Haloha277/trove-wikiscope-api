import app from "./api/index.js";
import { config } from "./src/config/index.js";

const server = app.listen(config.server.port, () => {
  console.log("----------------------------------");
  console.log("Trove WikiScope API");
  console.log("----------------------------------");
  console.log(`Local: http://localhost:${config.server.port}`);
  console.log(`API:   http://localhost:${config.server.port}/api`);
  console.log(`Health: http://localhost:${config.server.port}/api/health`);
  console.log("----------------------------------");
});

process.on("SIGTERM", () => {
  server.close(() => {
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  server.close(() => {
    process.exit(0);
  });
});
