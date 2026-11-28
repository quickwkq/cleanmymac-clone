import { duplicateTabs, protectedTab, closePlan, staleTabs } from "./logic.js";
let tabs = [],
  selected = new Set(),
  mode = "all",
  observed = {};
const status = document.querySelector("#status");
async function refresh() {
  tabs = await chrome.tabs.query({});
  observed = await chrome.storage.session.get(null);
  for (const tab of tabs)
    if (observed[tab.id] === undefined) {
      observed[tab.id] = Date.now();
      await chrome.storage.session.set({ [String(tab.id)]: observed[tab.id] });
    }
  selected = new Set();
  render();
}
function render() {
  const list = document.querySelector("#tabs");
  list.replaceChildren();
  const duplicateIDs = new Set(
    duplicateTabs(tabs)
      .flat()
      .map((t) => t.id),
  );
  const staleIDs = new Set(
    staleTabs(tabs, observed, Date.now(), 86400_000).map((t) => t.id),
  );
  const query = document.querySelector("#search").value.toLowerCase();
  for (const tab of tabs.filter(
    (t) =>
      (t.title || "").toLowerCase().includes(query) &&
      (mode !== "duplicates" || duplicateIDs.has(t.id)) &&
      (mode !== "stale" || staleIDs.has(t.id)),
  )) {
    const row = document.createElement("label"),
      checkbox = document.createElement("input"),
      title = document.createElement("span"),
      badge = document.createElement("em");
    checkbox.type = "checkbox";
    checkbox.disabled = protectedTab(tab);
    checkbox.checked = selected.has(tab.id);
    checkbox.addEventListener("change", () =>
      checkbox.checked ? selected.add(tab.id) : selected.delete(tab.id),
    );
    title.textContent = tab.title || tab.url || "无标题";
    title.title = tab.url || "";
    badge.textContent = protectedTab(tab)
      ? "受保护"
      : tab.discarded
        ? "已休眠"
        : "";
    row.append(checkbox, title, badge);
    list.append(row);
  }
  if (!list.children.length) list.textContent = "没有符合条件的标签。";
}
document.querySelectorAll("[data-mode]").forEach((button) =>
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    selected.clear();
    render();
  }),
);
document.querySelector("#search").addEventListener("input", () => {
  selected.clear();
  render();
});
document.querySelector("#close").addEventListener("click", async () => {
  try {
    const fresh = await chrome.tabs.query({});
    const ids = closePlan(fresh, [...selected]);
    if (!ids.length) {
      status.textContent = "没有可关闭的标签。每组重复标签至少保留一份。";
      return;
    }
    if (!confirm(`关闭 ${ids.length} 个标签？未保存的网页输入可能丢失。`))
      return;
    // Revalidate after confirmation, since a page may have become active/audible.
    const final = closePlan(await chrome.tabs.query({}), ids);
    await chrome.tabs.remove(final);
    status.textContent = `已关闭 ${final.length} 个标签。可使用浏览器“重新打开关闭的标签”恢复。`;
    await refresh();
  } catch (error) {
    status.textContent = String(error);
  }
});
document.querySelector("#pause").addEventListener("click", async () => {
  try {
    let count = 0;
    for (const id of selected) {
      const tab = await chrome.tabs.get(id);
      if (!protectedTab(tab) && !tab.discarded) {
        await chrome.tabs.discard(id);
        count++;
      }
    }
    status.textContent = `已休眠 ${count} 个标签；再次打开时会重新加载。`;
    await refresh();
  } catch (error) {
    status.textContent = String(error);
  }
});
refresh().catch((error) => {
  status.textContent = String(error);
});
