# Trove WikiScope API

Backend API for Trove WikiScope Full Knowledge Explorer.

## Overview

Trove WikiScope provides a unified API for accessing Wikimedia
knowledge sources.

### Data sources

- Wikipedia REST API
- MediaWiki Action API
- Wikimedia Commons API
- Wikidata SPARQL Query Service v2
- Wikimedia Analytics API
- Wikimedia Meta API

## Technology

- Node.js 22.12+
- Express
- Vercel Serverless Functions
- Upstash Redis (optional)
- In-memory cache fallback

## Installation

Clone the repository:

    git clone https://github.com/Haloha277/trove-wikiscope-api.git

Install dependencies:

    npm install

Run locally:

    npm start

Development mode:

    npm run dev

## Base URL

After deployment:

    https://YOUR-PROJECT.vercel.app

## API Endpoints

### General

- GET /
- GET /api
- GET /api/health
- GET /api/languages

### Search

- GET /api/search?q=Einstein&lang=en

Optional:
- limit

### Articles

- GET /api/articles/:lang/:title
- GET /api/articles/:lang/:title/summary
- GET /api/articles/:lang/:title/sections
- GET /api/articles/:lang/:title/related
- GET /api/articles/:lang/:title/categories
- GET /api/articles/:lang/:title/history
- GET /api/articles/:lang/:title/pageviews

Pageviews parameters:
- start=YYYY-MM-DD
- end=YYYY-MM-DD

### Wikimedia Commons

- GET /api/media/search?q=Earth
- GET /api/media/:file/metadata

### Wikidata

- GET /api/entities/search?q=Albert%20Einstein
- GET /api/entities/:qid
- GET /api/entities/:qid/relations

### Discovery

- GET /api/discover/random
- GET /api/discover/featured
- GET /api/trending

Discovery parameters:
- lang
- date=YYYY-MM-DD

## Health endpoint

`GET /api/health` checks the API process and reports cache configuration.
Its `sources` fields are `not_checked`: the endpoint does not actively
probe Wikipedia, Commons, Wikidata, or Wikimedia Analytics. A successful
health response therefore does not guarantee upstream availability.

## Cache

The API supports two cache modes:

1. In-memory cache (default).
2. Upstash Redis (optional).

Redis environment variables:

    UPSTASH_REDIS_REST_URL
    UPSTASH_REDIS_REST_TOKEN

If these variables are not configured, the API automatically
uses in-memory cache.

## Wikimedia User-Agent

Default:

    TroveWikiScope/1.0
    (https://github.com/Haloha277/trove-wikiscope-api)

An optional custom User-Agent can be supplied using:

    WIKIMEDIA_USER_AGENT

## Deployment

1. Push this repository to GitHub.
2. Import the repository into Vercel.
3. Select the Hobby plan.
4. Keep the project root directory at the repository root.
5. Deploy.
6. Test the health endpoint.

No API keys are required for the Wikimedia data sources
implemented in this project.

## Important notes

- Cache is not shared between serverless instances unless
  an external Redis service is configured.
- Wikimedia API responses may change or become temporarily
  unavailable.
- Rate limits and Retry-After responses must be respected.
- Media licenses must be checked individually.
- Article content must retain appropriate source attribution.
- Pageviews measure traffic, not article quality or accuracy.

## License

This project is an independent integration layer.

Wikipedia and Wikimedia data remain subject to their
respective licenses and terms of use.
