(function (root) {
  const retryDelays = [2000, 4000, 8000, 16000, 32000];
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  const plain = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const recordKey = (groups) => {
    if (!groups.every((items) => items.every((item) => plain(item)))) return null;
    for (const key of ["id", "code"]) {
      if (groups.every((items) => items.every((item) => item[key] != null) &&
        new Set(items.map((item) => String(item[key]))).size === items.length)) return key;
    }
    return null;
  };

  // Three-way merge is intentionally conservative: ambiguous edits stay local until reviewed.
  function mergeSharedState(base, local, remote) {
    const conflicts = [];
    const merge = (before, mine, theirs, path) => {
      if (same(mine, before)) return theirs;
      if (same(theirs, before) || same(mine, theirs)) return mine;
      if (plain(before) && plain(mine) && plain(theirs)) {
        const result = {};
        for (const key of new Set([...Object.keys(before), ...Object.keys(mine), ...Object.keys(theirs)])) {
          const value = merge(before[key], mine[key], theirs[key], `${path}.${key}`);
          if (value !== undefined) result[key] = value;
        }
        return result;
      }
      if (Array.isArray(before) && Array.isArray(mine) && Array.isArray(theirs)) {
        if (path === "state.logs") {
          const previous = new Set(before.map(JSON.stringify));
          return [...mine.filter((item) => !previous.has(JSON.stringify(item))),
            ...theirs.filter((item) => !previous.has(JSON.stringify(item))), ...before]
            .filter((item, index, all) => all.findIndex((other) => same(item, other)) === index)
            .sort((a, b) => String(b.time || "").localeCompare(String(a.time || ""))).slice(0, 200);
        }
        const key = recordKey([before, mine, theirs]);
        if (key) {
          const beforeMap = new Map(before.map((item) => [String(item[key]), item]));
          const mineMap = new Map(mine.map((item) => [String(item[key]), item]));
          const theirsMap = new Map(theirs.map((item) => [String(item[key]), item]));
          const keys = new Set([...theirsMap.keys(), ...mineMap.keys(), ...beforeMap.keys()]);
          return [...keys].map((id) => merge(beforeMap.get(id), mineMap.get(id), theirsMap.get(id), `${path}[${id}]`))
            .filter((item) => item !== undefined);
        }
      }
      conflicts.push(path);
      return mine;
    };
    return { state: merge(base, local, remote, "state"), conflicts };
  }

  const policy = Object.freeze({
    nextDelay(attempt, status) {
      if ([401, 403, 409].includes(status)) return null;
      return retryDelays[attempt - 1] ?? null;
    },
    changed(remoteVersion, localVersion) {
      return Boolean(remoteVersion && remoteVersion !== localVersion);
    },
    mergeSharedState,
  });
  root.ContainerSyncPolicy = policy;
  if (typeof module !== "undefined") module.exports = policy;
})(typeof window !== "undefined" ? window : globalThis);
