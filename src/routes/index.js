import express from "express";

import { config } from "../config/index.js";
import { cacheStatus } from "../utils/cache.js";

import {
  ApiError,
  getString,
  getLanguage,
  getLimit,
  getTitle,
  getEntityId,
  getFileTitle
} from "../utils/validation.js";

import * as wiki from "../services/wikimedia.js";

const router = express.Router();

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function language(req) {
  return getLanguage(req.params.lang || req.query.lang || "en");
}

function title(req) {
  return getTitle(req.params.title);
}

function query(req) {
  return getString(req.query.q, "q", {
    min: 1,
    max: 200
  });
}

function send(res, data) {
  res.json({
    ok: true,
    data
  });
}

// --------------------------------------------------
// API INFORMATION
// --------------------------------------------------

router.get("/", (req, res) => {
  send(res, {
    name: config.app.name,
    version: config.app.version,
    status: "online",
    documentation: "/api",
    endpoints: {
      health: "/api/health",
      languages: "/api/languages",
      search: "/api/search?q=Einstein&lang=en",
      article: "/api/articles/en/Albert_Einstein",
      summary: "/api/articles/en/Albert_Einstein/summary",
      sections: "/api/articles/en/Albert_Einstein/sections",
      related: "/api/articles/en/Albert_Einstein/related",
      categories: "/api/articles/en/Albert_Einstein/categories",
      history: "/api/articles/en/Albert_Einstein/history",
      pageviews: "/api/articles/en/Albert_Einstein/pageviews",
      media: "/api/media/search?q=Earth",
      mediaMetadata: "/api/media/File_name.jpg/metadata",
      entitySearch: "/api/entities/search?q=Albert Einstein",
      entity: "/api/entities/Q937",
      relations: "/api/entities/Q937/relations",
      random: "/api/discover/random",
      featured: "/api/discover/featured",
      trending: "/api/trending"
    }
  });
});

// --------------------------------------------------
// HEALTH
// --------------------------------------------------

router.get("/health", (req, res) => {
  send(res, {
    name: config.app.name,
    version: config.app.version,
    status: "healthy",
    timestamp: new Date().toISOString(),
    cache: cacheStatus(),
    // This lightweight health check does not make upstream network calls.
    // "not_checked" avoids claiming that external services are currently reachable.
    sources: {
      wikipedia: "not_checked",
      commons: "not_checked",
      wikidata: "not_checked",
      analytics: "not_checked"
    }
  });
});

// --------------------------------------------------
// LANGUAGES
// --------------------------------------------------

router.get("/languages", asyncRoute(async (req, res) => {
  send(res, await wiki.getLanguages());
}));

// --------------------------------------------------
// SEARCH
// --------------------------------------------------

router.get("/search", asyncRoute(async (req, res) => {
  const lang = getLanguage(req.query.lang || "en");
  const q = query(req);
  const limit = getLimit(
    req.query.limit,
    10,
    config.limits.searchMax
  );

  send(res, await wiki.searchArticles(lang, q, limit));
}));

// --------------------------------------------------
// ARTICLE SUMMARY
// --------------------------------------------------

router.get(
  "/articles/:lang/:title/summary",
  asyncRoute(async (req, res) => {
    send(
      res,
      await wiki.getArticleSummary(language(req), title(req))
    );
  })
);

// --------------------------------------------------
// ARTICLE SECTIONS
// --------------------------------------------------

router.get(
  "/articles/:lang/:title/sections",
  asyncRoute(async (req, res) => {
    send(
      res,
      await wiki.getArticleSections(language(req), title(req))
    );
  })
);

// --------------------------------------------------
// ARTICLE CATEGORIES
// --------------------------------------------------

router.get(
  "/articles/:lang/:title/categories",
  asyncRoute(async (req, res) => {
    send(
      res,
      await wiki.getArticleCategories(language(req), title(req))
    );
  })
);

// --------------------------------------------------
// RELATED ARTICLES
// --------------------------------------------------

router.get(
  "/articles/:lang/:title/related",
  asyncRoute(async (req, res) => {
    const limit = getLimit(
      req.query.limit,
      20,
      config.limits.relatedMax
    );

    send(
      res,
      await wiki.getRelatedArticles(
        language(req),
        title(req),
        limit
      )
    );
  })
);

// --------------------------------------------------
// ARTICLE HISTORY
// --------------------------------------------------

router.get(
  "/articles/:lang/:title/history",
  asyncRoute(async (req, res) => {
    const limit = getLimit(
      req.query.limit,
      20,
      config.limits.historyMax
    );

    send(
      res,
      await wiki.getArticleHistory(
        language(req),
        title(req),
        limit
      )
    );
  })
);

// --------------------------------------------------
// ARTICLE PAGEVIEWS
// --------------------------------------------------

router.get(
  "/articles/:lang/:title/pageviews",
  asyncRoute(async (req, res) => {
    send(
      res,
      await wiki.getArticlePageviews(
        language(req),
        title(req),
        req.query.start,
        req.query.end
      )
    );
  })
);

// --------------------------------------------------
// FULL ARTICLE
// --------------------------------------------------

router.get(
  "/articles/:lang/:title",
  asyncRoute(async (req, res) => {
    send(
      res,
      await wiki.getArticle(language(req), title(req))
    );
  })
);

// --------------------------------------------------
// COMMONS MEDIA SEARCH
// --------------------------------------------------

router.get("/media/search", asyncRoute(async (req, res) => {
  const q = query(req);
  const limit = getLimit(
    req.query.limit,
    10,
    config.limits.mediaMax
  );

  send(res, await wiki.searchMedia(q, limit));
}));

// --------------------------------------------------
// COMMONS MEDIA METADATA
// --------------------------------------------------

router.get(
  "/media/:file/metadata",
  asyncRoute(async (req, res) => {
    const file = getFileTitle(req.params.file);

    send(res, await wiki.getMediaMetadata(file));
  })
);

// --------------------------------------------------
// WIKIDATA ENTITY SEARCH
// --------------------------------------------------

router.get(
  "/entities/search",
  asyncRoute(async (req, res) => {
    const q = query(req);
    const lang = getLanguage(req.query.lang || "en");

    const limit = getLimit(
      req.query.limit,
      10,
      config.limits.entityMax
    );

    send(
      res,
      await wiki.searchEntities(q, lang, limit)
    );
  })
);

// --------------------------------------------------
// WIKIDATA ENTITY RELATIONS
// --------------------------------------------------

router.get(
  "/entities/:qid/relations",
  asyncRoute(async (req, res) => {
    const id = getEntityId(req.params.qid);

    send(res, await wiki.getEntityRelations(id));
  })
);

// --------------------------------------------------
// WIKIDATA ENTITY DETAIL
// --------------------------------------------------

router.get(
  "/entities/:qid",
  asyncRoute(async (req, res) => {
    const id = getEntityId(req.params.qid);
    const lang = getLanguage(req.query.lang || "en");

    send(res, await wiki.getEntity(id, lang));
  })
);

// --------------------------------------------------
// RANDOM ARTICLE
// --------------------------------------------------

router.get(
  "/discover/random",
  asyncRoute(async (req, res) => {
    const lang = getLanguage(req.query.lang || "en");

    send(res, await wiki.getRandomArticle(lang));
  })
);

// --------------------------------------------------
// FEATURED CONTENT
// --------------------------------------------------

router.get(
  "/discover/featured",
  asyncRoute(async (req, res) => {
    const lang = getLanguage(req.query.lang || "en");

    send(
      res,
      await wiki.getFeaturedContent(lang, req.query.date)
    );
  })
);

// --------------------------------------------------
// TRENDING ARTICLES
// --------------------------------------------------

router.get("/trending", asyncRoute(async (req, res) => {
  const lang = getLanguage(req.query.lang || "en");

  send(
    res,
    await wiki.getTrendingArticles(lang, req.query.date)
  );
}));

// --------------------------------------------------
// UNKNOWN ENDPOINT
// --------------------------------------------------

router.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: {
      code: "NOT_FOUND",
      message: "API endpoint not found"
    }
  });
});

export default router;
