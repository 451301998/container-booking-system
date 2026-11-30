(function (root) {
  const businessRoles = ["service", "ops", "warehouse"];
  function roles(user) {
    const source = Array.isArray(user?.roles) && user.roles.length ? user.roles : [user?.role];
    const selected = [...new Set(source.filter(Boolean))];
    return selected.includes("it") ? ["it"] : selected.filter((role) => businessRoles.includes(role));
  }
  function warehouseIds(user) {
    return [...new Set((Array.isArray(user?.warehouseIds) ? user.warehouseIds : [])
      .map(String).filter(Boolean))];
  }
  function validate(selectedRoles, selectedWarehouses) {
    if (!selectedRoles.length) return "请至少选择一个角色权限";
    if (selectedRoles.includes("it") && selectedRoles.length > 1) return "后台 IT 不能与其他角色同时选择";
    if (!selectedRoles.includes("it") && !selectedWarehouses.length) return "请至少选择一个仓库权限";
    return "";
  }
  function payload({ account, name, selectedRoles, selectedWarehouses, canCreateWarehouse, password }) {
    const it = selectedRoles.includes("it");
    return { account, name, role: selectedRoles[0], roles: selectedRoles,
      canCreateWarehouse: it || Boolean(canCreateWarehouse),
      warehouseIds: it ? [] : selectedWarehouses,
      ...(password ? { password } : {}) };
  }
  root.AccountPolicy = Object.freeze({ roles, warehouseIds, validate, payload });
  if (typeof module !== "undefined") module.exports = root.AccountPolicy;
})(typeof window !== "undefined" ? window : globalThis);
