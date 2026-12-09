import express from "express";
import cors from "cors";
import helmet from "helmet";

import { config } from "../src/config/index.js";
import routes from "../src/routes/index.js";

const app = express();

app.set("trust proxy", config.server.trustProxy);

app.use(helmet({
  crossOriginResourcePolicy: {
    policy: "cross-origin"
  }
}));

app.use(cors({
  origin: "*",
  methods: ["GET", "HEAD", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Accept"]
}));

app.use(express.json({
  limit: "100kb"
}));

// Basic per-instance request limiter.
const requestCounts = new Map();

app.use((req, res, next) => {
  const now = Date.now();
  const key = req.ip || "unknown";
  const windowMs = 60 * 1000;
  const maxRequests = 120;

  let entry = requestCounts.get(key);

  if (!entry || now - entry.startedAt >= windowMs) {
    entry = {
      startedAt: now,
      count: 0
    };
  }

  entry.count++;
  requestCounts.set(key, entry);

  if (entry.count > maxRequests) {
    return res.status(429).json({
      ok: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests. Please try again later."
      }
    });
  }

  next();
});

app.get("/", (req, res) => {
  res.json({
    ok: true,
    name: config.app.name,
    version: config.app.version,
    status: "online",
    documentation: "/api",
    health: "/api/health"
  });
});

app.use("/api", routes);

// Global error handler.
app.use((error, req, res, next) => {
  console.error("[WikiScope API]", error);

  const status =
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status < 600
      ? error.status
      : 502;

  res.status(status).json({
    ok: false,
    error: {
      code: error.code || "UPSTREAM_ERROR",
      message:
        status >= 500
          ? "The requested data source is temporarily unavailable."
          : error.message
    }
  });
});

export default app;
