export function initNavigation({ schedule, historyView }) {
  var header = document.querySelector(".topbar");
  var toggle = document.getElementById("menu-toggle");
  var pageViews = Array.prototype.slice.call(document.querySelectorAll("[data-page-view]"));
  var pageNames = { start: "Radio MischWerk", sendeplan: "Sendeplan", historie: "Titelhistorie", wunschbox: "Wunschbox", team: "Das Team", hoerercharts: "Chartstürmer", auswertung: "Monatsauswertung", designs: "Designs" };
  var restrictedLinks = {
    auswertung: document.getElementById("charts-admin-link"),
    designs: document.getElementById("designs-link")
  };

  window.radioWishboxOpen = false;
  function routeFromHash() {
    var page = location.hash.slice(1);
    return Object.prototype.hasOwnProperty.call(pageNames, page) ? page : "start";
  }

  function setWishboxAvailability(open, available) {
    window.radioWishboxOpen = open === true;
    document.querySelectorAll('[data-page-link="wunschbox"]').forEach(function (link) {
      if (window.radioWishboxOpen) {
        link.removeAttribute("aria-disabled");
        link.removeAttribute("tabindex");
        link.removeAttribute("title");
      } else {
        link.setAttribute("aria-disabled", "true");
        link.setAttribute("tabindex", "-1");
        link.setAttribute("title", available === false ? "Status der Wunschbox nicht verfügbar." : "Die Wunschbox ist gerade geschlossen.");
      }
    });
    if (!window.radioWishboxOpen && routeFromHash() === "wunschbox") {
      history.replaceState({ page: "start" }, "", "#start");
      renderPage("start", { scrollTop: false });
    }
  }
  window.addEventListener("radio:wishbox-availability", function (event) {
    setWishboxAvailability(event.detail && event.detail.open === true, event.detail && event.detail.available !== false);
  });

  function renderPage(page, options) {
    options = options || {};
    if (!Object.prototype.hasOwnProperty.call(pageNames, page)) page = "start";
    if (restrictedLinks[page]?.hidden) page = "start";
    if (page === "wunschbox" && window.radioWishboxOpen !== true) {
      page = "start";
      if (routeFromHash() === "wunschbox") history.replaceState({ page: "start" }, "", "#start");
    }
    pageViews.forEach(function (view) {
      view.hidden = view.dataset.pageView !== page;
    });
    document.body.dataset.page = page;
    document.title = page === "start" ? "Radio MischWerk" : pageNames[page] + " · Radio MischWerk";
    document.querySelectorAll(".nav [data-page-link]").forEach(function (link) {
      if (link.dataset.pageLink === page) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    header.setAttribute("data-menu-open", "false");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Menü öffnen");
    if (page === "sendeplan") schedule.load();
    if (page === "historie") historyView.render();
    if (options.push && routeFromHash() !== page) history.pushState({ page: page }, "", "#" + page);
    window.dispatchEvent(new Event("radio:pagechange"));
    if (options.scrollPlayer) {
      document.getElementById("player").scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (options.scrollTop !== false) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  document.addEventListener("click", function (event) {
    var link = event.target.closest("a[data-page-link]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.dataset.pageLink === "wunschbox" && window.radioWishboxOpen !== true) return;
    renderPage(link.dataset.pageLink, { push: true, scrollPlayer: link.dataset.scrollPlayer === "true" });
  });
  window.addEventListener("popstate", function () { renderPage(routeFromHash()); });
  window.addEventListener("hashchange", function () { renderPage(routeFromHash(), { scrollTop: false }); });
  window.addEventListener("radio:editor-navigate", function (event) { renderPage(event.detail.pageId,{push:true}); });
  window.addEventListener("radio:admin-navigation", function () {
    header.dataset.editorNavigation = String(Object.values(restrictedLinks).some(function (link) { return !link.hidden; }));
    if (restrictedLinks[document.body.dataset.page]?.hidden) {
      history.replaceState({page:"start"},"","#start");renderPage("start");
    } else {
      var requested = routeFromHash();
      if (restrictedLinks[requested] && !restrictedLinks[requested].hidden && document.body.dataset.page !== requested) {
        renderPage(requested, { scrollTop: false });
      }
    }
  });
  renderPage(routeFromHash(), { scrollTop: false });

  toggle.addEventListener("click", function () {
    var open = header.getAttribute("data-menu-open") !== "true";
    header.setAttribute("data-menu-open", String(open));
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Menü schließen" : "Menü öffnen");
  });
}
