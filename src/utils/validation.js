export class ApiError extends Error {
  constructor(message, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function getString(value, name, options = {}) {
  const {
    required = true,
    min = 1,
    max = 255
  } = options;

  if (value === undefined || value === null || value === "") {
    if (!required) return "";
    throw new ApiError(`${name} is required`);
  }

  if (typeof value !== "string") {
    throw new ApiError(`${name} must be a string`);
  }

  const result = value.trim();

  if (result.length < min || result.length > max) {
    throw new ApiError(
      `${name} must be between ${min} and ${max} characters`
    );
  }

  return result;
}

export function getLanguage(value = "en") {
  const lang = String(value).trim().toLowerCase();

  if (!/^[a-z0-9-]{2,20}$/.test(lang)) {
    throw new ApiError("Invalid Wikipedia language code");
  }

  return lang;
}

export function getLimit(value, defaultValue = 10, max = 20) {
  const limit = Number(value ?? defaultValue);

  if (!Number.isInteger(limit) || limit < 1) {
    throw new ApiError("limit must be a positive integer");
  }

  return Math.min(limit, max);
}

export function getTitle(value) {
  const title = getString(value, "title", {
    min: 1,
    max: 255
  });

  if (/[\u0000-\u001f]/.test(title)) {
    throw new ApiError("Invalid article title");
  }

  return title.replace(/_/g, " ");
}

export function getEntityId(value) {
  const id = String(value || "").trim().toUpperCase();

  if (!/^Q[1-9]\d*$/.test(id)) {
    throw new ApiError("Invalid Wikidata entity ID");
  }

  return id;
}

export function getFileTitle(value) {
  const title = getString(value, "file", {
    min: 1,
    max: 255
  });

  return title.replace(/^File:/i, "");
}

export function getDate(value, name = "date") {
  if (!value) return null;

  const date = String(value).trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ApiError(`${name} must use YYYY-MM-DD format`);
  }

  const parsed = new Date(`${date}T00:00:00.000Z`);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new ApiError(`${name} is not a valid calendar date`);
  }

  return date;
}

export function getDateRange(startValue, endValue) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setUTCDate(today.getUTCDate() - 1);

  const defaultEnd = yesterday.toISOString().slice(0, 10);

  const defaultStartDate = new Date(yesterday);
  defaultStartDate.setUTCDate(yesterday.getUTCDate() - 29);

  const start = getDate(
    startValue,
    "start"
  ) || defaultStartDate.toISOString().slice(0, 10);

  const end = getDate(
    endValue,
    "end"
  ) || defaultEnd;

  if (start > end) {
    throw new ApiError("start must be before or equal to end");
  }

  const difference =
    (Date.parse(end) - Date.parse(start)) / 86400000;

  if (difference > 365) {
    throw new ApiError("Date range cannot exceed 365 days");
  }

  if (end > defaultEnd) {
    throw new ApiError("Future or current dates are not supported");
  }

  return { start, end };
}

export function dateToCompact(date) {
  return date.replaceAll("-", "");
}
