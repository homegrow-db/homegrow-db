const screenLink = document.querySelector(".screen");
const screenshot = screenLink.querySelector("img");
const buttons = document.querySelectorAll(".switch button");
const previews = document.querySelectorAll(".cards a[href$='.webp'], .examples a[href$='.webp']");
const descriptions = {
  dashboard: screenshot.alt,
  terpenes: "Terpene and terpenoid catalog with filters for chemical class and compound identity"
};
for (const link of previews) {
  const page = link.getAttribute("href").split("/").pop().split(".")[0];
  descriptions[page] = link.querySelector("img").alt.replace(/^Enlarge /, "");
}

for (const button of buttons) {
  button.addEventListener("click", () => {
    const page = button.dataset.page;
    for (const item of buttons) item.setAttribute("aria-pressed", String(item === button));
    screenLink.href = screenshot.src = "images/" + page + ".webp";
    screenshot.alt = descriptions[page];
  });
}

const modal = document.querySelector("dialog");
const large = modal.querySelector("img");
for (const link of [screenLink, ...previews]) {
  link.addEventListener("click", event => {
    if (!modal.showModal || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    large.src = link.href;
    large.alt = link.querySelector("img").alt;
    modal.showModal();
  });
}
modal.addEventListener("click", event => {
  if (event.target !== large) modal.close();
});
