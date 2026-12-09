const env = process.env;

export const config = {
  app: {
    name: "Trove WikiScope API",
    version: "1.0.0",
    environment: env.NODE_ENV || "production"
  },

  server: {
    port: Number(env.PORT || 3000),
    trustProxy: 1
  },

  wikimedia: {
    userAgent:
      env.WIKIMEDIA_USER_AGENT ||
      "TroveWikiScope/1.0 (https://github.com/Haloha277/trove-wikiscope-api)",

    maxConcurrentRequests: 3,
    maxRetries: 2,
    timeoutMs: 15000,

    wikidataEndpoint:
      "https://query-next.wikidata.org/sparql",

    metaEndpoint:
      "https://meta.wikimedia.org/w/api.php",

    analyticsEndpoint:
      "https://wikimedia.org/api/rest_v1/metrics",

    commonsEndpoint:
      "https://commons.wikimedia.org/w/api.php"
  },

  cache: {
    defaultTtl: 300,
    searchTtl: 180,
    articleTtl: 900,
    mediaTtl: 600,
    languagesTtl: 86400,
    analyticsTtl: 3600
  },

  limits: {
    searchMax: 20,
    historyMax: 50,
    mediaMax: 20,
    relatedMax: 30,
    entityMax: 15
  }
};
