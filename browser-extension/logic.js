export function protectedTab(tab) {
  return tab.active || tab.pinned || tab.audible || tab.incognito;
}
export function duplicateTabs(tabs) {
  const groups = new Map();
  for (const tab of tabs) {
    if (!tab.url || !/^https?:\/\//.test(tab.url)) continue;
    const existing = groups.get(tab.url) || [];
    existing.push(tab);
    groups.set(tab.url, existing);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}
export function closePlan(tabs, ids) {
  const selected = new Set(ids);
  const candidates = tabs.filter(
    (tab) => selected.has(tab.id) && !protectedTab(tab),
  );
  const closed = new Set(candidates.map((tab) => tab.id));
  for (const group of duplicateTabs(tabs)) {
    if (group.every((tab) => closed.has(tab.id))) closed.delete(group[0].id);
  }
  return candidates.filter((tab) => closed.has(tab.id)).map((tab) => tab.id);
}
export function staleTabs(tabs, observed, now, age) {
  return tabs.filter(
    (tab) =>
      !protectedTab(tab) &&
      Number.isFinite(observed[tab.id]) &&
      now - observed[tab.id] >= age,
  );
}
