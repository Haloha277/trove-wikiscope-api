import { config } from "../config/index.js";

let activeRequests = 0;
const waitingRequests = [];

function acquireSlot() {
  if (activeRequests < config.wikimedia.maxConcurrentRequests) {
    activeRequests++;
    return Promise.resolve();
  }

  return new Promise(resolve => {
    waitingRequests.push(resolve);
  });
}

function releaseSlot() {
  const next = waitingRequests.shift();

  if (next) {
    next();
  } else {
    activeRequests = Math.max(0, activeRequests - 1);
  }
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function retryDelay(response, attempt) {
  const header = response?.headers?.get("retry-after");

  if (header) {
    const seconds = Number(header);

    if (Number.isFinite(seconds)) {
      return Math.min(seconds * 1000, 30000);
    }

    const date = Date.parse(header);

    if (Number.isFinite(date)) {
      return Math.min(Math.max(0, date - Date.now()), 30000);
    }
  }

  return Math.min(5000 * (2 ** attempt), 30000);
}

export async function fetchJson(url, options = {}) {
  await acquireSlot();

  try {
    let lastError;

    for (
      let attempt = 0;
      attempt <= config.wikimedia.maxRetries;
      attempt++
    ) {
      let response;

      try {
        response = await fetch(url, {
          ...options,
          headers: {
            "User-Agent": config.wikimedia.userAgent,
            "Api-User-Agent": config.wikimedia.userAgent,
            "Accept": "application/json",
            ...options.headers
          },
          signal: AbortSignal.timeout(
            config.wikimedia.timeoutMs
          )
        });

        if (
          response.status === 429 ||
          response.status === 503
        ) {
          if (attempt < config.wikimedia.maxRetries) {
            const delay = retryDelay(response, attempt);
            await response.body?.cancel().catch(() => {});
            await wait(delay);
            continue;
          }
        }

        if (!response.ok) {
          const body = await response.text().catch(() => "");

          throw new Error(
            `Wikimedia returned HTTP ${response.status}: ${body.slice(0, 200)}`
          );
        }

        return await response.json();

      } catch (error) {
        lastError = error;

        const retryable =
          error.name === "TimeoutError" ||
          error.name === "AbortError" ||
          error.name === "TypeError";

        if (
          !retryable ||
          attempt >= config.wikimedia.maxRetries
        ) {
          throw error;
        }

        await wait(1000 * (2 ** attempt));
      }
    }

    throw lastError || new Error("Wikimedia request failed");

  } finally {
    releaseSlot();
  }
}

export function buildUrl(base, params = {}) {
  const url = new URL(base);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  }

  return url.toString();
}
