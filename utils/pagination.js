function listOptions(query, defaultSort) {
  const page = Math.max(Number(query.page) || 1, 1);
  const requestedLimit = Number(query.limit) || 10;
  const limit = Math.min(Math.max(requestedLimit, 1), 100);
  const order = String(query.order || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  return {
    page,
    limit,
    offset: (page - 1) * limit,
    sort: query.sortBy || query.sort || defaultSort,
    order,
    search: query.search ? String(query.search).trim() : ''
  };
}

function pageMeta({ page, limit, total }) {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    page,
    currentPage: page,
    limit,
    total,
    totalRecords: total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1 && totalPages > 0
  };
}

module.exports = {
  listOptions,
  pageMeta
};
