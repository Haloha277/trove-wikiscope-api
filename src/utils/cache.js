import { Redis } from "@upstash/redis";

const memory = new Map();

let redisClient = null;
let redisInitialized = false;

async function getRedis() {
  if (redisInitialized) return redisClient;

  redisInitialized = true;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) return null;

  try {
    redisClient = new Redis({ url, token });
  } catch (error) {
    console.error("Redis initialization failed:", error.message);
    redisClient = null;
  }

  return redisClient;
}

export async function cacheGet(key) {
  try {
    const redis = await getRedis();

    if (redis) {
      const value = await redis.get(key);
      if (value !== null && value !== undefined) return value;
    }
  } catch (error) {
    console.error("Redis read failed:", error.message);
  }

  const entry = memory.get(key);

  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }

  return entry.value;
}

export async function cacheSet(key, value, ttl = 300) {
  const safeTtl = Math.max(1, Number(ttl) || 300);

  memory.set(key, {
    value,
    expiresAt: Date.now() + safeTtl * 1000
  });

  try {
    const redis = await getRedis();

    if (redis) {
      await redis.set(key, value, { ex: safeTtl });
    }
  } catch (error) {
    console.error("Redis write failed:", error.message);
  }

  return value;
}

export async function cacheRemember(key, ttl, callback) {
  const cached = await cacheGet(key);

  if (cached !== null) return cached;

  const value = await callback();

  await cacheSet(key, value, ttl);

  return value;
}

export function cacheStatus() {
  return {
    memory: "available",
    redisConfigured: Boolean(
      process.env.UPSTASH_REDIS_REST_URL &&
      process.env.UPSTASH_REDIS_REST_TOKEN
    ),
    memoryEntries: memory.size
  };
}
