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

  // A retry is permitted only for an explicitly rejected version, never after a timeout.
  // Compare complete target records and dependencies. Business decisions remain server-side.
  function canRebase(path, payload, base, remote) {
    if (["move","moveApprove","moveReject"].includes(payload?.action)) return false;
    if (!base || !remote || payload.changes?.active === false) return false;
    const match = /^\/api\/(customers|containers|slots)\/([^/]+)(?:\/(?:quantity|capacity))?$/.exec(path);
    if (!match && path !== "/api/bookings/actions" && path !== "/api/customers") return false;
    function scope(state) {
      const byId = (group, id) => state[group].find(x => x.id === id);
      const active = b => ["confirmed","reschedule_pending","arrived","unloading","completed","departed"].includes(b.status);
      if (match || path === "/api/customers") {
        const group = match?.[1] || "customers";
        const key = match ? decodeURIComponent(match[2]) : payload.code;
        if (group === "customers") return state.customers.find(x => x.code === key) || null;
        const record = byId(group,key);
        return [record, state.bookings.filter(b => group === "slots" ? b.slotId === key && active(b) : b.containerId === key)];
      }
      return (payload.rows || [payload]).map(row => {
        const b = byId("bookings",row.bookingId);
        const c = byId("containers",b?.containerId || row.containerId);
        const s = byId("slots",row.slotId || b?.slotId);
        if (!c) return null;
        const day = c.warehouse + "|" + (s?.date || row.date);
        const sameDay = new Set(state.slots.filter(t => t.warehouse === c.warehouse && t.date === (s?.date || row.date)).map(t => t.id));
        return [c,b,s,byId("slots",b?.slotId),byId("warehouses",c.warehouse),
          state.customers.find(x => x.code === c.customer),state.dailyCaps[day],state.dailyLimits[day+"|"+c.customer],
          state.bookings.filter(x => x.containerId === c.id || (active(x) && sameDay.has(x.slotId))).map(x =>
            x.containerId === c.id ? x : [x.id,x.slotId,byId("containers",x.containerId)?.customer])];
      });
    }
    // The read model fills defaults in a different property order from PATCH responses.
    const canonical = (value) => Array.isArray(value) ? value.map(canonical) : plain(value)
      ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
    return same(canonical(scope(base)), canonical(scope(remote)));
  }

  const policy = Object.freeze({
    canRebase,
    deactivationImpact(state,group,id,allowed,occupiedStatuses) {
      const containers = state.containers.filter(c => !c.cancelled && allowed(c.warehouse) &&
        (group === "customers" ? c.customer === id : c.warehouse === id));
      const ids = new Set(containers.map(c => c.id));
      const rows = state.bookings.filter(b => ids.has(b.containerId));
      return {
        count: containers.length,
        examples: containers.slice(0,5).map(c => c.number),
        unfinished: rows.filter(b => ["pending","reschedule_pending","confirmed","arrived","unloading","completed"].includes(b.status)).length,
        occupied: rows.filter(b => occupiedStatuses.includes(b.status)).length
      };
    },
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
