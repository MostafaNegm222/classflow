// Reusable query helpers for any list endpoint: filter, search, sort, field selection, pagination.
class ApiFeatures {
  constructor(mongooseQuery, queryString) {
    this.mongooseQuery = mongooseQuery;
    this.queryString = queryString;
  }

  // ?instructor=abc&rating[gte]=4 -> { instructor: "abc", rating: { $gte: 4 } }
  // Only fields listed in `allowed` can be filtered on, and only with plain
  // values or gte/gt/lte/lt. This stops callers from overriding the base
  // conditions (for example published: true) or injecting Mongo operators.
  filter(allowed = []) {
    const mongoParams = {};
    for (const key of allowed) {
      const value = this.queryString[key];
      if (typeof value === "string" || typeof value === "number") {
        mongoParams[key] = value;
      } else if (value && typeof value === "object" && !Array.isArray(value)) {
        const ops = {};
        for (const op of ["gte", "gt", "lte", "lt"]) {
          if (typeof value[op] === "string" || typeof value[op] === "number") ops[`$${op}`] = value[op];
        }
        if (Object.keys(ops).length) mongoParams[key] = ops;
      }
    }
    if (Object.keys(mongoParams).length) this.mongooseQuery = this.mongooseQuery.find(mongoParams);
    return this;
  }

  // ?search=mona -> case-insensitive match on the given fields; slug is always included.
  search(fields = []) {
    const keyword = this.queryString.search;
    if (typeof keyword === "string" && keyword.trim()) {
      // Escape regex characters (no regex injection or catastrophic patterns) and cap the length.
      const safe = keyword.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(safe, "i");
      this.mongooseQuery = this.mongooseQuery.find({
        $or: [...fields, "slug"].map((field) => ({ [field]: regex })),
      });
    }
    return this;
  }

  // ?sort=-createdAt,name
  sort() {
    const raw = this.queryString.sort;
    const valid = typeof raw === "string" && /^-?[\w.]+(,-?[\w.]+)*$/.test(raw);
    const sortBy = valid ? raw.split(",").join(" ") : "-createdAt";
    this.mongooseQuery = this.mongooseQuery.sort(sortBy);
    return this;
  }

  // ?fields=name,email
  limitFields() {
    const raw = this.queryString.fields;
    // Plain field names only: no "+field" (which would reveal hidden fields) and no mixing.
    if (typeof raw === "string" && /^[\w.]+(,[\w.]+)*$/.test(raw)) {
      this.mongooseQuery = this.mongooseQuery.select(raw.split(",").join(" "));
    }
    return this;
  }

  // ?page=2&limit=20
  paginate() {
    const page = Math.max(Number(this.queryString.page) || 1, 1);
    const limit = Math.min(Math.max(Number(this.queryString.limit) || 20, 1), 100);
    this.mongooseQuery = this.mongooseQuery.skip((page - 1) * limit).limit(limit);
    return this;
  }
}

module.exports = ApiFeatures;
