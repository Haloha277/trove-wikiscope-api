import sanitizeHtml from "sanitize-html";

import { config } from "../config/index.js";
import { cacheRemember } from "../utils/cache.js";
import { fetchJson, buildUrl } from "../utils/http.js";

import {
  getDateRange,
  dateToCompact
} from "../utils/validation.js";

const wikiBase = lang => `https://${lang}.wikipedia.org`;

const actionApi = lang => `${wikiBase(lang)}/w/api.php`;

const cacheKey = (name, params) =>
  `wikiscope:${name}:${JSON.stringify(params)}`;

function cleanArticleHtml(html = "") {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "div", "span", "br", "hr",
      "h1", "h2", "h3", "h4", "h5", "h6",
      "ul", "ol", "li",
      "table", "thead", "tbody", "tfoot",
      "tr", "th", "td", "caption",
      "b", "strong", "i", "em", "small",
      "blockquote", "sup", "sub",
      "a", "img", "figure", "figcaption",
      "dl", "dt", "dd"
    ],

    allowedAttributes: {
      a: ["href", "title", "rel"],
      img: ["src", "alt", "width", "height"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan", "scope"],
      "*": ["class"]
    },

    allowedSchemes: ["http", "https", "mailto"],

    allowedSchemesByTag: {
      img: ["https"]
    },

    transformTags: {
      a: sanitizeHtml.simpleTransform("a", {
        rel: "noopener noreferrer",
        target: "_blank"
      })
    },

    disallowedTagsMode: "discard"
  });
}

async function actionRequest(lang, params) {
  const url = buildUrl(actionApi(lang), {
    ...params,
    format: "json",
    formatversion: 2,
    origin: "*"
  });

  return fetchJson(url);
}

function assertWikiResponse(data) {
  if (data?.error) {
    const upstreamCode = String(data.error.code || "WIKIMEDIA_ERROR");
    const notFoundCodes = new Set([
      "missingtitle",
      "nosuchpageid",
      "missingcontent"
    ]);
    const isNotFound = notFoundCodes.has(upstreamCode);

    const error = new Error(
      isNotFound
        ? "The requested Wikimedia resource was not found."
        : "The Wikimedia data source could not complete the request."
    );

    error.status = isNotFound ? 404 : 502;
    error.code = isNotFound ? "NOT_FOUND" : "WIKIMEDIA_ERROR";
    throw error;
  }

  return data;
}

// --------------------------------------------------
// LANGUAGES
// --------------------------------------------------

export async function getLanguages() {
  return cacheRemember(
    "wikiscope:languages",
    config.cache.languagesTtl,
    async () => {
      const data = await fetchJson(
        buildUrl(config.wikimedia.metaEndpoint, {
          action: "sitematrix",
          format: "json"
        })
      );

      const matrix = data.sitematrix || {};
      const languages = [];

      for (const group of Object.values(matrix)) {
        if (
          !group ||
          typeof group !== "object" ||
          typeof group.code !== "string" ||
          !Array.isArray(group.site)
        ) {
          continue;
        }

        const wikipediaSite = group.site.find(site =>
          site &&
          site.code === "wiki" &&
          typeof site.url === "string" &&
          /^https:\/\/[a-z0-9-]+\.wikipedia\.org$/i.test(site.url) &&
          site.closed === undefined
        );

        if (!wikipediaSite) continue;

        languages.push({
          code: group.code,
          url: wikipediaSite.url,
          name: group.name || group.code,
          project: "wikipedia"
        });
      }

      const unique = [
        ...new Map(
          languages.map(item => [item.code, item])
        ).values()
      ];

      return {
        total: unique.length,
        languages: unique.sort((a, b) =>
          a.code.localeCompare(b.code)
        )
      };
    }
  );
}

// --------------------------------------------------
// SEARCH
// --------------------------------------------------

export async function searchArticles(lang, query, limit = 10) {
  return cacheRemember(
    cacheKey("search", { lang, query, limit }),
    config.cache.searchTtl,
    async () => {
      const data = assertWikiResponse(
        await actionRequest(lang, {
          action: "query",
          list: "search",
          srsearch: query,
          srnamespace: 0,
          srlimit: limit,
          srprop: "snippet|timestamp|wordcount|size"
        })
      );

      return {
        query,
        language: lang,
        total: data.query?.searchinfo?.totalhits || 0,
        results: (data.query?.search || []).map(item => ({
          pageId: item.pageid,
          title: item.title,
          snippet: item.snippet,
          timestamp: item.timestamp,
          wordCount: item.wordcount,
          size: item.size,
          url: `${wikiBase(lang)}/wiki/${encodeURIComponent(
            item.title.replace(/ /g, "_")
          )}`
        }))
      };
    }
  );
}

// --------------------------------------------------
// ARTICLE SUMMARY
// --------------------------------------------------

export async function getArticleSummary(lang, title) {
  return cacheRemember(
    cacheKey("summary", { lang, title }),
    config.cache.articleTtl,
    async () => {
      const url = `${wikiBase(lang)}/api/rest_v1/page/summary/${encodeURIComponent(title)}`;

      const data = await fetchJson(url);

      return {
        title: data.title,
        displayTitle: data.displaytitle,
        description: data.description || null,
        extract: data.extract || "",
        thumbnail: data.thumbnail?.source || null,
        originalImage: data.originalimage?.source || null,
        pageUrl: data.content_urls?.desktop?.page || null,
        wikibaseItem: data.wikibase_item || null,
        language: lang,
        type: data.type || "standard"
      };
    }
  );
}

// --------------------------------------------------
// FULL ARTICLE
// --------------------------------------------------

export async function getArticle(lang, title) {
  return cacheRemember(
    cacheKey("article", { lang, title }),
    config.cache.articleTtl,
    async () => {
      const data = assertWikiResponse(
        await actionRequest(lang, {
          action: "parse",
          page: title,
          prop: "text|sections|categories|links|displaytitle|revid"
        })
      );

      const article = data.parse;

      if (!article) {
        const error = new Error("Article not found");
        error.status = 404;
        throw error;
      }

      return {
        title: article.title,
        displayTitle: article.displaytitle || article.title,
        pageId: article.pageid,
        revisionId: article.revid,
        html: cleanArticleHtml(article.text || ""),
        htmlSanitized: true,
        sections: article.sections || [],
        categories: article.categories || [],
        links: article.links || [],
        source: `${wikiBase(lang)}/wiki/${encodeURIComponent(
          article.title.replace(/ /g, "_")
        )}`,
        language: lang
      };
    }
  );
}

// --------------------------------------------------
// ARTICLE SECTIONS
// --------------------------------------------------

export async function getArticleSections(lang, title) {
  return cacheRemember(
    cacheKey("sections", { lang, title }),
    config.cache.articleTtl,
    async () => {
      const data = assertWikiResponse(
        await actionRequest(lang, {
          action: "parse",
          page: title,
          prop: "sections"
        })
      );

      return {
        title: data.parse?.title || title,
        sections: data.parse?.sections || []
      };
    }
  );
}

// --------------------------------------------------
// ARTICLE CATEGORIES
// --------------------------------------------------

export async function getArticleCategories(lang, title) {
  return cacheRemember(
    cacheKey("categories", { lang, title }),
    config.cache.articleTtl,
    async () => {
      const data = assertWikiResponse(
        await actionRequest(lang, {
          action: "query",
          titles: title,
          prop: "categories",
          cllimit: 50
        })
      );

      const page = data.query?.pages?.[0];

      return {
        title: page?.title || title,
        categories: page?.categories || []
      };
    }
  );
}

// --------------------------------------------------
// RELATED ARTICLES
// --------------------------------------------------

export async function getRelatedArticles(lang, title, limit = 20) {
  return cacheRemember(
    cacheKey("related", { lang, title, limit }),
    config.cache.searchTtl,
    async () => {
      const data = assertWikiResponse(
        await actionRequest(lang, {
          action: "parse",
          page: title,
          prop: "links"
        })
      );

      const links = (data.parse?.links || [])
        .filter(item => item.ns === 0)
        .slice(0, limit)
        .map(item => ({
          title: item.title,
          url: `${wikiBase(lang)}/wiki/${encodeURIComponent(
            item.title.replace(/ /g, "_")
          )}`
        }));

      return {
        title: data.parse?.title || title,
        total: links.length,
        related: links
      };
    }
  );
}

// --------------------------------------------------
// ARTICLE HISTORY
// --------------------------------------------------

export async function getArticleHistory(lang, title, limit = 20) {
  return cacheRemember(
    cacheKey("history", { lang, title, limit }),
    120,
    async () => {
      const data = assertWikiResponse(
        await actionRequest(lang, {
          action: "query",
          titles: title,
          prop: "revisions",
          rvprop: "ids|timestamp|user|comment|size",
          rvlimit: limit,
          rvdir: "older"
        })
      );

      const page = data.query?.pages?.[0];

      return {
        title: page?.title || title,
        revisions: (page?.revisions || []).map(item => ({
          revisionId: item.revid,
          parentId: item.parentid,
          timestamp: item.timestamp,
          user: item.user,
          comment: item.comment || "",
          size: item.size
        }))
      };
    }
  );
}

// --------------------------------------------------
// PAGEVIEWS
// --------------------------------------------------

export async function getArticlePageviews(
  lang,
  title,
  startValue,
  endValue
) {
  const { start, end } = getDateRange(startValue, endValue);

  return cacheRemember(
    cacheKey("pageviews", { lang, title, start, end }),
    config.cache.analyticsTtl,
    async () => {
      const project = `${lang}.wikipedia`;
      const encodedTitle = encodeURIComponent(
        title.replace(/ /g, "_")
      );

      const url =
        `${config.wikimedia.analyticsEndpoint}` +
        `/pageviews/per-article/${project}/all-access/all-agents/` +
        `${encodedTitle}/daily/${dateToCompact(start)}/${dateToCompact(end)}`;

      const data = await fetchJson(url);

      return {
        title,
        language: lang,
        start,
        end,
        items: data.items || [],
        totalViews: (data.items || []).reduce(
          (sum, item) => sum + (item.views || 0),
          0
        )
      };
    }
  );
}

// --------------------------------------------------
// COMMONS MEDIA SEARCH
// --------------------------------------------------

export async function searchMedia(query, limit = 10) {
  return cacheRemember(
    cacheKey("media-search", { query, limit }),
    config.cache.mediaTtl,
    async () => {
      const data = assertWikiResponse(
        await fetchJson(
          buildUrl(config.wikimedia.commonsEndpoint, {
            action: "query",
            generator: "search",
            gsrsearch: `filetype:bitmap ${query}`,
            gsrnamespace: 6,
            gsrlimit: limit,
            prop: "imageinfo",
            iiprop: "url|size|mime|extmetadata",
            iiurlwidth: 800,
            format: "json",
            formatversion: 2
          })
        )
      );

      const pages = data.query?.pages || [];

      return {
        query,
        total: pages.length,
        results: pages.map(page => {
          const info = page.imageinfo?.[0] || {};
          const meta = info.extmetadata || {};

          return {
            title: page.title,
            url: info.url || null,
            thumbnail: info.thumburl || info.url || null,
            mime: info.mime || null,
            width: info.width || null,
            height: info.height || null,
            size: info.size || null,
            license: meta.LicenseShortName?.value || null,
            licenseUrl: meta.LicenseUrl?.value || null,
            artist: meta.Artist?.value || null,
            attribution: meta.Attribution?.value || null,
            description: meta.ImageDescription?.value || null,
            source: "Wikimedia Commons"
          };
        })
      };
    }
  );
}

// --------------------------------------------------
// COMMONS MEDIA METADATA
// --------------------------------------------------

export async function getMediaMetadata(file) {
  const title = `File:${file}`;

  return cacheRemember(
    cacheKey("media-metadata", { title }),
    config.cache.mediaTtl,
    async () => {
      const data = assertWikiResponse(
        await fetchJson(
          buildUrl(config.wikimedia.commonsEndpoint, {
            action: "query",
            titles: title,
            prop: "imageinfo",
            iiprop: "url|size|mime|extmetadata",
            iiurlwidth: 1200,
            format: "json",
            formatversion: 2
          })
        )
      );

      const page = data.query?.pages?.[0];

      if (!page || page.missing) {
        const error = new Error("Media file not found");
        error.status = 404;
        throw error;
      }

      const info = page.imageinfo?.[0] || {};
      const meta = info.extmetadata || {};

      return {
        title: page.title,
        url: info.url || null,
        thumbnail: info.thumburl || null,
        mime: info.mime || null,
        width: info.width || null,
        height: info.height || null,
        size: info.size || null,
        license: meta.LicenseShortName?.value || null,
        licenseUrl: meta.LicenseUrl?.value || null,
        artist: meta.Artist?.value || null,
        attribution: meta.Attribution?.value || null,
        description: meta.ImageDescription?.value || null,
        source: "Wikimedia Commons"
      };
    }
  );
}

// --------------------------------------------------
// WIKIDATA ENTITY SEARCH
// --------------------------------------------------

export async function searchEntities(query, lang = "en", limit = 10) {
  return cacheRemember(
    cacheKey("entity-search", { query, lang, limit }),
    config.cache.searchTtl,
    async () => {
      const data = await fetchJson(
        buildUrl("https://www.wikidata.org/w/api.php", {
          action: "wbsearchentities",
          search: query,
          language: lang,
          uselang: lang,
          type: "item",
          limit,
          format: "json"
        })
      );

      return {
        query,
        language: lang,
        total: data.search?.length || 0,
        results: (data.search || []).map(item => ({
          id: item.id,
          label: item.label || null,
          description: item.description || null,
          url: item.concepturi || null
        }))
      };
    }
  );
}

// --------------------------------------------------
// WIKIDATA ENTITY DETAILS
// --------------------------------------------------

export async function getEntity(entityId, lang = "en") {
  return cacheRemember(
    cacheKey("entity", { entityId, lang }),
    config.cache.articleTtl,
    async () => {
      const data = await fetchJson(
        buildUrl("https://www.wikidata.org/w/api.php", {
          action: "wbgetentities",
          ids: entityId,
          languages: `${lang}|en`,
          props: "labels|descriptions|aliases|sitelinks",
          format: "json"
        })
      );

      const entity = data.entities?.[entityId];

      if (!entity || entity.missing !== undefined) {
        const error = new Error("Wikidata entity not found");
        error.status = 404;
        throw error;
      }

      const label =
        entity.labels?.[lang]?.value ||
        entity.labels?.en?.value ||
        null;

      const description =
        entity.descriptions?.[lang]?.value ||
        entity.descriptions?.en?.value ||
        null;

      const aliases =
        entity.aliases?.[lang] ||
        entity.aliases?.en ||
        [];

      const sitelinks = Object.entries(
        entity.sitelinks || {}
      ).map(([key, value]) => ({
        site: key,
        title: value.title,
        url: value.url
      }));

      return {
        id: entity.id,
        label,
        description,
        aliases: aliases.map(item => item.value),
        sitelinks,
        url: entity.id
          ? `https://www.wikidata.org/wiki/${entity.id}`
          : null
      };
    }
  );
}

// --------------------------------------------------
// WIKIDATA RELATIONS
// --------------------------------------------------

export async function getEntityRelations(entityId) {
  return cacheRemember(
    cacheKey("entity-relations", { entityId }),
    config.cache.articleTtl,
    async () => {
      const properties = [
        "P31", "P279", "P17", "P27", "P106",
        "P361", "P463", "P69", "P108", "P131"
      ];

      const values = properties
        .map(id => `wdt:${id}`)
        .join(" ");

      const query = `
        SELECT ?property ?value WHERE {
          VALUES ?property { ${values} }
          wd:${entityId} ?property ?value .
        }
        LIMIT 40
      `;

      const url = buildUrl(
        config.wikimedia.wikidataEndpoint,
        { query }
      );

      const data = await fetchJson(url, {
        headers: {
          "Accept": "application/sparql-results+json"
        }
      });

      const bindings = data.results?.bindings || [];

      return {
        entityId,
        total: bindings.length,
        relations: bindings.map(item => ({
          property: item.property?.value || null,
          value: item.value?.value || null
        }))
      };
    }
  );
}

// --------------------------------------------------
// RANDOM ARTICLE
// --------------------------------------------------

export async function getRandomArticle(lang = "en") {
  const data = assertWikiResponse(
    await actionRequest(lang, {
      action: "query",
      list: "random",
      rnnamespace: 0,
      rnlimit: 1
    })
  );

  const page = data.query?.random?.[0];

  if (!page) {
    throw new Error("Unable to retrieve random article");
  }

  return {
    title: page.title,
    pageId: page.id,
    language: lang,
    url: `${wikiBase(lang)}/wiki/${encodeURIComponent(
      page.title.replace(/ /g, "_")
    )}`
  };
}

// --------------------------------------------------
// FEATURED CONTENT
// --------------------------------------------------

export async function getFeaturedContent(lang = "en", date) {
  const selectedDate = date || new Date(
    Date.now() - 86400000
  ).toISOString().slice(0, 10);

  const { start } = getDateRange(selectedDate, selectedDate);

  return cacheRemember(
    cacheKey("featured", { lang, date: start }),
    config.cache.analyticsTtl,
    async () => {
      const [year, month, day] = start.split("-");

      const url =
        `https://api.wikimedia.org/feed/v1/wikipedia/${lang}` +
        `/featured/${year}/${month}/${day}`;

      return fetchJson(url);
    }
  );
}

// --------------------------------------------------
// TRENDING ARTICLES
// --------------------------------------------------

export async function getTrendingArticles(lang = "en", date) {
  const selectedDate = date || new Date(
    Date.now() - 86400000
  ).toISOString().slice(0, 10);

  const { start } = getDateRange(selectedDate, selectedDate);

  return cacheRemember(
    cacheKey("trending", { lang, date: start }),
    config.cache.analyticsTtl,
    async () => {
      const [year, month, day] = start.split("-");

      const url =
        `${config.wikimedia.analyticsEndpoint}` +
        `/pageviews/top/${lang}.wikipedia/all-access/` +
        `${year}/${month}/${day}`;

      const data = await fetchJson(url);

      const articles = data.items?.[0]?.articles || [];

      return {
        language: lang,
        date: start,
        total: articles.length,
        articles: articles
          .filter(item => !item.article.startsWith("Special:"))
          .slice(0, 50)
          .map(item => ({
            title: item.article,
            views: item.views,
            rank: item.rank,
            url: `${wikiBase(lang)}/wiki/${encodeURIComponent(
              item.article.replace(/ /g, "_")
            )}`
          }))
      };
    }
  );
}
