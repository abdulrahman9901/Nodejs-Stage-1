const ALLOWED_SORT_FIELDS = new Set(["createdAt", "title", "priority", "status"]);
const ALLOWED_STATUSES = new Set(["TODO", "IN_PROGRESS", "DONE"]);
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;

/**
 * Sanitizes pagination and sorting query params:
 * - Prevents negative pages and `?limit=99999999` OOM DoS attacks (caps limit at 100).
 * - Whitelists `sortBy` so callers cannot probe hidden fields like `passwordHash`.
 */
export function parsePaginationParams({
  page = 1,
  limit = 10,
  sortBy = "createdAt",
  order = "desc",
} = {}) {
  const parsedPage = Number.parseInt(page, 10);
  const parsedLimit = Number.parseInt(limit, 10);

  const safePage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const safeLimit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(MAX_LIMIT, parsedLimit)
      : 10;
  const skip = (safePage - 1) * safeLimit;
  const safeSortBy = ALLOWED_SORT_FIELDS.has(sortBy) ? sortBy : "createdAt";
  const safeOrder = order === "asc" ? "asc" : "desc";

  return {
    page: safePage,
    limit: safeLimit,
    skip,
    take: safeLimit,
    sortBy: safeSortBy,
    order: safeOrder,
  };
}

/**
 * Sanitizes dynamic task filter & search query params:
 * - Whitelists `status` against `TODO | IN_PROGRESS | DONE`.
 * - Coerces `priority`, `minPriority`, `maxPriority` to finite integers.
 * - Trims and bounds `search` length to prevent oversized substring scans.
 */
export function parseTaskFilters({
  workspaceId,
  status,
  priority,
  minPriority,
  maxPriority,
  search,
} = {}) {
  const filters = {};

  if (typeof workspaceId === "string" && workspaceId.trim()) {
    filters.workspaceId = workspaceId.trim();
  }

  if (typeof status === "string" && ALLOWED_STATUSES.has(status.toUpperCase())) {
    filters.status = status.toUpperCase();
  }

  const parsedPriority = Number.parseInt(priority, 10);
  if (Number.isFinite(parsedPriority)) {
    filters.priority = parsedPriority;
  }

  const parsedMin = Number.parseInt(minPriority, 10);
  if (Number.isFinite(parsedMin)) {
    filters.minPriority = parsedMin;
  }

  const parsedMax = Number.parseInt(maxPriority, 10);
  if (Number.isFinite(parsedMax)) {
    filters.maxPriority = parsedMax;
  }

  if (typeof search === "string") {
    const trimmed = search.trim().slice(0, MAX_SEARCH_LENGTH);
    if (trimmed.length > 0) {
      filters.search = trimmed;
    }
  }

  return filters;
}

/**
 * Executes data fetch and total count IN PARALLEL via `Promise.all()`,
 * cutting DB round-trip latency in half compared to sequential `await`s.
 */
export async function runPaginatedQuery(findManyFn, countFn, params = {}) {
  const pagination = parsePaginationParams(params);
  const filters = parseTaskFilters(params);
  const queryArgs = { ...pagination, filters };

  const [items, totalDocs] = await Promise.all([
    findManyFn(queryArgs),
    countFn(queryArgs),
  ]);

  const totalPages = Math.ceil(totalDocs / pagination.limit) || 1;

  return {
    items,
    filters,
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      totalDocs,
      totalPages,
      hasNextPage: pagination.page < totalPages,
      hasPrevPage: pagination.page > 1,
    },
  };
}
