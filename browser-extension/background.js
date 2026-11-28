async function record(tab) {
  await chrome.storage.session.set({ [String(tab.id)]: Date.now() });
}
chrome.tabs.onCreated.addListener(record);
chrome.tabs.onRemoved.addListener((id) =>
  chrome.storage.session.remove(String(id)),
);
chrome.runtime.onStartup.addListener(async () => {
  await chrome.storage.session.clear();
  for (const tab of await chrome.tabs.query({})) await record(tab);
});
chrome.runtime.onInstalled.addListener(async () => {
  for (const tab of await chrome.tabs.query({})) await record(tab);
});
