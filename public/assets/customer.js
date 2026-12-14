/* BazarHub customer app: no login, browse/search, cart, checkout, tracking. */
(function () {
  "use strict";
  var BH = window.BH, t = BH.t, esc = BH.esc;
  var state = {
    settings: null, stores: [], products: [], categories: [], cart: {}, // productId -> qty
    category: "all", query: "", loc: null, // {lat,lng}
    payment: "cod", lastOrder: null, customer: null, serverOrders: [], view: "home", selectedStoreId: null,
  };
  var $ = function (id) { return document.getElementById(id); };

  function validLoc(l) {
    return l && isFinite(l.lat) && isFinite(l.lng) &&
      l.lat >= -90 && l.lat <= 90 && l.lng >= -180 && l.lng <= 180;
  }
  function saveLoc() {
    try {
      if (validLoc(state.loc)) localStorage.setItem("bh_loc", JSON.stringify(state.loc));
      else localStorage.removeItem("bh_loc");
    } catch (e) {}
  }
  function locInfoHtml() {
    if (!validLoc(state.loc)) return "";
    var l = state.loc;
    var maps = "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(l.lat + "," + l.lng);
    return '<div class="loc-box">✅ <b>' + esc(t("locationSet")) + "</b><br>" +
      esc(l.lat.toFixed(6) + ", " + l.lng.toFixed(6)) +
      (l.accuracy ? " · " + esc(t("accuracy")) + " ±" + Math.round(l.accuracy) + "m" : "") +
      '<br><span class="note">' + esc(t("savedLocationNote")) + "</span><br>" +
      '<a href="' + maps + '" target="_blank" rel="noopener">🗺️ ' + esc(t("checkOnMap")) + "</a> · " +
      '<a href="#" id="clearLocLink">' + esc(t("clearLocation")) + "</a></div>";
  }
  function requestLocation(btn, done) {
    if (btn) { btn.disabled = true; btn.textContent = "📍 " + t("locating"); }
    BH.getCurrentLocation().then(function (loc) {
      state.loc = loc;
      saveLoc();
      toast("✅ " + t("locationSet") +
        (loc.accuracy ? " (" + t("accuracy") + " ±" + Math.round(loc.accuracy) + "m)" : ""));
      done();
    }).catch(function (err) {
      toast(err && err.code === 1 ? t("locationDenied") : t("locationUnavailable"));
      done();
    });
  }
  var toastTimer = null;
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 3500); // always auto-dismiss
    el.onclick = hideToast; // tap to dismiss sooner
  }
  function hideToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    $("toast").classList.remove("show");
  }
  function storeById(id) { return state.stores.find(function (s) { return s.id === id; }); }
  function productById(id) { return state.products.find(function (p) { return p.id === id; }); }
  function visibleSections() {
    var secs = BH.sortSections(state.categories && state.categories.length ? state.categories : BH.DEFAULT_SECTIONS);
    return secs.filter(function (s) { return s.visible !== false; });
  }
  function sectionOf(id) {
    return (state.categories || []).find(function (s) { return s.id === id; }) || null;
  }
  function categoryLabel(id) {
    var sec = sectionOf(id);
    return sec ? BH.sectionName(sec) : t("cat_other");
  }
  function storeOpenNow(s) { return s.isOpen && BH.withinHours(s.opens, s.closes); }
  function deliveryAvailable() {
    var s = state.settings;
    return s && s.deliveryOn && BH.withinHours(s.deliveryStart, s.deliveryEnd);
  }
  function cartEntries() {
    return Object.keys(state.cart).map(function (id) {
      return { product: productById(id), qty: state.cart[id] };
    }).filter(function (e) { return e.product && e.qty > 0; });
  }
  function cartTotals() {
    var entries = cartEntries();
    var itemsTotal = entries.reduce(function (sum, e) { return sum + e.product.price * e.qty; }, 0);
    var distanceKm = null;
    if (state.loc && entries.length) {
      distanceKm = Math.max.apply(null, entries.map(function (e) {
        var s = storeById(e.product.storeId);
        return (s && s.lat != null && s.lng != null)
          ? BH.haversineKm(state.loc.lat, state.loc.lng, s.lat, s.lng) : 0;
      }));
    }
    var charge = entries.length
      ? BH.deliveryCharge(distanceKm, state.settings.perKm, state.settings.minCharge) : 0;
    return { entries: entries, itemsTotal: itemsTotal, distanceKm: distanceKm,
             charge: charge, total: itemsTotal + charge,
             count: entries.reduce(function (n, e) { return n + e.qty; }, 0) };
  }
  var CAT_ICON = { fish: "🐟", chicken: "🍗", snacks: "🥟", momos: "🥟", sweets: "🍮", grocery: "🛒", other: "🍽️", dryfruits: "🥜" };

  /* ---------- My Orders (saved on this device, no login) ---------- */
  var MY_ORDERS_KEY = "bh_my_orders";
  function loadMyOrders() {
    try {
      var list = JSON.parse(localStorage.getItem(MY_ORDERS_KEY) || "[]");
      return Array.isArray(list) ? list.filter(function (o) { return o && o.code; }) : [];
    } catch (e) { return []; }
  }
  function saveMyOrders(list) {
    try { localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(list.slice(0, 50))); } catch (e) {}
  }
  function rememberOrder(o) {
    if (!o || !o.code) return;
    var list = loadMyOrders().filter(function (x) { return x.code !== o.code; });
    list.unshift({
      code: o.code, createdAt: o.createdAt, items: o.items || [],
      itemsTotal: o.itemsTotal, deliveryCharge: o.deliveryCharge, extraCharge: o.extraCharge || 0, total: o.total,
      paymentMethod: o.paymentMethod, status: o.status || "new",
      cancelReason: o.cancelReason || "",
      driverName: o.driverName || "", driverPhone: o.driverPhone || "",
    });
    list.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    saveMyOrders(list);
    renderMyOrders();
  }
  var ORDER_STEPS = [
    ["new", "stepPlaced"], ["accepted", "stepAccepted"], ["collected", "stepCollected"],
    ["out_for_delivery", "stepOut"], ["delivered", "stepDelivered"],
  ];
  function stepperHtml(o) {
    if (o.status === "cancelled") {
      return '<div class="order-cancelled">✕ ' + esc(t("status_cancelled")) +
        (o.cancelReason ? " · " + esc(t("cancelReason")) + ": " + esc(t("reason_" + o.cancelReason)) : "") + "</div>";
    }
    var idx = ORDER_STEPS.findIndex(function (s) { return s[0] === o.status; });
    if (idx < 0) idx = 0;
    return '<ol class="stepper">' + ORDER_STEPS.map(function (s, i) {
      var cls = i < idx ? "done" : i === idx ? "current" : "";
      return '<li class="' + cls + '"><span class="step-dot">' + (i < idx ? "✓" : i + 1) +
        '</span><span class="step-label">' + esc(t(s[1])) + "</span></li>";
    }).join("") + "</ol>";
  }
  function mergedOrders() {
    var byCode = {};
    loadMyOrders().forEach(function (o) { byCode[o.code] = o; });
    (state.serverOrders || []).forEach(function (o) { byCode[o.code] = o; }); // server wins
    return Object.keys(byCode).map(function (k) { return byCode[k]; })
      .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  }
  function renderMyOrders() {
    var list = mergedOrders();
    var active = list.filter(function (o) {
      return o.status !== "delivered" && o.status !== "cancelled";
    }).length;
    $("myOrdersBtn").innerHTML = '<span class="tab-icon">🧾</span><span>' +
      esc(t("ordersTab")) + "</span>" +
      (active ? '<span class="count">' + active + "</span>" : "");
    $("myOrdersTitle").textContent = "🧾 " + t("myOrders");
    if (!list.length) {
      $("myOrdersList").innerHTML = '<p class="empty my-orders-empty">' + esc(t("myOrdersEmpty")) + "</p>";
      return;
    }
    $("myOrdersList").innerHTML = list.map(function (o) {
      var items = (o.items || []).map(function (i) {
        return "<div><span>" + esc(BH.getLang() === "bn" && i.nameBn ? i.nameBn : i.name) +
          " × " + i.qty + "</span><span>" + BH.inr(i.price * i.qty) + "</span></div>";
      }).join("");
      return '<article class="my-order-card">' +
        '<div class="order-head"><b>' + esc(o.code) + "</b>" +
        '<span class="badge status">' + esc(t("status_" + o.status)) + "</span></div>" +
        '<p class="note" style="margin:6px 0">' + esc(t("orderTime")) + ": " + esc(BH.fmtTime(o.createdAt)) +
        " · " + esc(t("paymentMethod")) + ": " + esc(o.paymentMethod === "upi" ? "UPI" : t("cod")) + "</p>" +
        stepperHtml(o) +
        (o.driverName && ["accepted", "collected", "out_for_delivery"].indexOf(o.status) !== -1
          ? '<div class="card" style="margin:10px 0;padding:12px;background:var(--green-soft)">' +
            "🛵 <b>" + esc(t("deliveryBy")) + ": " + esc(o.driverName) + "</b>" +
            (o.driverPhone
              ? '<a class="btn block" style="margin-top:8px;text-decoration:none;text-align:center" href="tel:' +
                esc(o.driverPhone) + '">📞 ' + esc(t("callDriver")) + " · " + esc(o.driverPhone) + "</a>"
              : "") + "</div>"
          : "") +
        '<div class="order-items">' + items +
        "<div><span>" + esc(t("deliveryCharge")) + "</span><span>" + BH.inr(o.deliveryCharge) + "</span></div>" +
        (Number(o.extraCharge) > 0
          ? "<div><span>" + esc(t("extraCharge")) + "</span><span>" + BH.inr(o.extraCharge) + "</span></div>" : "") +
        "<div><b>" + esc(t("total")) + "</b><b>" + BH.inr(o.total) + "</b></div></div>" +
        ((state.serverOrders || []).some(function (s) { return s.code === o.code; })
          ? "" : '<div class="actions"><button class="btn ghost" data-remove-order="' + esc(o.code) + '">' +
            esc(t("removeOrder")) + "</button></div>") + "</article>";
    }).join("");
    $("myOrdersList").querySelectorAll("[data-remove-order]").forEach(function (b) {
      b.onclick = function () {
        saveMyOrders(loadMyOrders().filter(function (x) { return x.code !== b.dataset.removeOrder; }));
        renderMyOrders();
      };
    });
  }
  var refreshingOrders = false, ordersSeenOnce = false;
  async function refreshMyOrders() {
    if (refreshingOrders) return;
    refreshingOrders = true;
    var beforeStatus = {};
    mergedOrders().forEach(function (o) { beforeStatus[o.code] = o.status; });
    try {
      if (state.customer) {
        state.serverOrders = await BH.DB.listMyOrders().catch(function () { return state.serverOrders; });
      }
      var list = loadMyOrders();
      if (!list.length) { renderMyOrders(); return; }
      var changed = false;
      for (var i = 0; i < list.length; i++) {
        if (list[i].status === "delivered" || list[i].status === "cancelled") continue;
        var fresh = await BH.DB.getOrderByCode(list[i].code).catch(function () { return null; });
        if (fresh && (fresh.status !== list[i].status || fresh.cancelReason !== list[i].cancelReason ||
              (fresh.driverName || "") !== (list[i].driverName || "") ||
            Number(fresh.total) !== Number(list[i].total) || Number(fresh.extraCharge || 0) !== Number(list[i].extraCharge || 0))) {
          list[i] = Object.assign({}, list[i], fresh);
          changed = true;
        }
      }
      if (changed) saveMyOrders(list);
    } finally {
      refreshingOrders = false;
      renderMyOrders();
      // Notify on status change while app is open/background (push covers closed app).
      if (ordersSeenOnce) {
        mergedOrders().forEach(function (o) {
          if (beforeStatus[o.code] && beforeStatus[o.code] !== o.status) {
            BH.Permissions.showLocal("BazarHub · " + o.code, t("status_" + o.status), "customer");
            toast("🔔 " + o.code + " · " + t("status_" + o.status));
          }
        });
      }
      ordersSeenOnce = true;
    }
  }
  function renderLogo() {
    var url = state.settings && state.settings.customerLogoUrl;
    var el = $("brandLogo");
    if (url) {
      el.className = "logo";
      el.innerHTML = '<img src="' + esc(url) + '" alt="BazarHub">';
      document.querySelector(".brand").style.display = "";
    } else {
      // Default logo: compact square icon in the header spot
      el.className = "logo";
      el.innerHTML = '<img src="/icons/icon-192.png" alt="BazarHub — Fresh. Fast. Reliable.">';
      document.querySelector(".brand").style.display = "";
    }
    if (url) {
      var icon = document.querySelector('link[rel="icon"]');
      if (icon) icon.href = url;
      var apple = document.querySelector('link[rel="apple-touch-icon"]');
      if (apple) apple.href = url;
    }
  }

  /* ---------- customer login / profile ---------- */
  function renderProfileBtn() {
    $("profileBtn").innerHTML = '<span class="tab-icon">👤</span><span class="tab-label">' +
      esc(state.customer ? state.customer.name.split(" ")[0] : t("loginBtn")) + "</span>";
  }
  /* ----- in-app history stack -----
     Every navigation (tab, store menu, cart, checkout, profile) pushes a
     History entry, so the phone/browser Back button steps back one screen
     at a time toward Home and only exits from the Home root. */
  var navDepth = 0;
  var currentNav = { view: "home", storeId: null, drawer: null };
  function navHash(n) {
    if (n.drawer) return "#" + n.drawer;
    if (n.view === "orders") return "#orders";
    if (n.view === "stores") return "#stores";
    if (n.view === "store" && n.storeId) return "#store-" + encodeURIComponent(n.storeId);
    return "";
  }
  function sameNav(a, b) {
    return a.view === b.view && a.storeId === b.storeId && a.drawer === b.drawer;
  }
  function applyNav(n) {
    currentNav = { view: n.view || "home", storeId: n.storeId || null, drawer: n.drawer || null };
    state.view = currentNav.view;
    if (currentNav.storeId) state.selectedStoreId = currentNav.storeId;
    $("homeView").hidden = currentNav.view !== "home";
    $("storesView").hidden = currentNav.view !== "stores";
    $("storeView").hidden = currentNav.view !== "store";
    $("ordersView").hidden = currentNav.view !== "orders";
    if (currentNav.view === "store") renderStoreView();
    var activeId = currentNav.drawer === "profile" ? "profileBtn"
      : currentNav.drawer ? "cartNavBtn"
      : currentNav.view === "orders" ? "myOrdersBtn"
      : currentNav.view === "stores" || currentNav.view === "store" ? "storesBtn" : "homeBtn";
    ["homeBtn", "cartNavBtn", "storesBtn", "myOrdersBtn", "profileBtn"].forEach(function (id) {
      $(id).classList.toggle("active", id === activeId);
      $(id).setAttribute("aria-current", id === activeId ? "page" : "false");
    });
    if (currentNav.drawer) {
      $("drawerBg").classList.add("show");
      $("drawer").classList.add("show");
      document.body.classList.add("drawer-open");
      renderDrawerContent();
      $("drawer").scrollTop = 0;
    } else {
      $("drawerBg").classList.remove("show");
      $("drawer").classList.remove("show");
      document.body.classList.remove("drawer-open");
      window.scrollTo(0, 0);
    }
    if (currentNav.view === "orders" && !currentNav.drawer) refreshMyOrders();
  }
  function navigate(n, replace) {
    n = { view: n.view || currentNav.view, storeId: n.storeId || null, drawer: n.drawer || null };
    if (n.view !== "store") n.storeId = null;
    if (sameNav(n, currentNav)) { applyNav(n); return; }
    try {
      if (replace) {
        history.replaceState({ bhNav: n, depth: navDepth }, "", navHash(n) || location.pathname);
      } else {
        navDepth++;
        history.pushState({ bhNav: n, depth: navDepth }, "", navHash(n) || location.pathname);
      }
    } catch (e) {}
    applyNav(n);
  }
  function goBack(fallback) {
    if (navDepth > 0) history.back();
    else navigate(fallback || { view: "home" }, true);
  }
  function showView(view, replace) {
    navigate({ view: view, storeId: state.selectedStoreId, drawer: null }, !!replace);
  }
  function openStore(storeId) {
    state.selectedStoreId = storeId;
    navigate({ view: "store", storeId: storeId, drawer: null });
  }
  function setupHistory() {
    var initial = { view: "home", storeId: null, drawer: null };
    if (location.hash === "#orders") initial = { view: "orders", storeId: null, drawer: null };
    else if (location.hash === "#stores") initial = { view: "stores", storeId: null, drawer: null };
    else if (location.hash.indexOf("#store-") === 0) {
      var sid = decodeURIComponent(location.hash.slice(7));
      if (storeById(sid)) initial = { view: "store", storeId: sid, drawer: null };
    }
    navDepth = 0;
    try {
      history.replaceState({ bhNav: { view: "home", storeId: null, drawer: null }, depth: 0 },
        "", location.pathname);
    } catch (e) {}
    currentNav = { view: "home", storeId: null, drawer: null };
    if (initial.view !== "home") navigate(initial);
    else applyNav(initial);
  }
  function renderStoreView() {
    var s = storeById(state.selectedStoreId);
    $("storeBackBtn").textContent = "← " + t("backToStores");
    $("storeSearchInput").placeholder = "🔍 " + t("searchPh");
    if ($("storeSearchInput").value !== state.query) $("storeSearchInput").value = state.query;
    if (!s) { $("storeHero").innerHTML = ""; return; }
    var open = storeOpenNow(s);
    var count = state.products.filter(function (p) { return p.storeId === s.id; }).length;
    $("storeHero").innerHTML = '<article class="store-hero">' +
      (s.photoUrl ? '<img src="' + esc(s.photoUrl) + '" alt="">' : '<div class="store-ph">🏪</div>') +
      '<div class="store-body"><h2>' + esc(BH.nameOf(s)) + '</h2> ' +
      '<span class="badge ' + (open ? "open" : "closed") + '">' + esc(open ? t("open") : t("closed")) + "</span>" +
      "<p>🕘 " + esc(BH.fmtClock(s.opens)) + " – " + esc(BH.fmtClock(s.closes)) +
      " · " + count + " " + esc(t("products") === "products" ? "items" : t("products")) + "</p>" +
      "<p><b>" + esc(t("storeMenu")) + "</b></p></div></article>";
    renderChips();
    renderProducts();
  }
  async function fillPermSettings() {
    var box = $("permSettingsBox");
    if (!box) return;
    box.innerHTML = await BH.Permissions.settingsHtml("customer");
    BH.Permissions.bindSettings(box, "customer", function (loc) {
      state.loc = loc; saveLoc(); toast("✅ " + t("locationSet"));
    }, fillPermSettings);
  }
  function renderProfile() {
    var d = $("drawer");
    if (!state.customer) {
      var saved = {};
      try { saved = JSON.parse(localStorage.getItem("bh_customer") || "{}"); } catch (e) {}
      d.innerHTML = "<h3>👤 " + esc(t("loginTitle")) + '</h3><p class="note">' + esc(t("loginNote")) + "</p>" +
        "<label>" + esc(t("yourName")) + '</label><input id="loginName" autocomplete="name" value="' + esc(saved.name || "") + '">' +
        "<label>" + esc(t("phone")) + '</label><input id="loginPhone" inputmode="tel" autocomplete="tel" placeholder="98765 43210" value="' + esc(saved.phone || "") + '">' +
        '<button class="btn block" id="doLoginBtn">' + esc(t("loginBtn")) + "</button>" +
        '<div id="permSettingsBox"></div>' +
        '<button class="btn ghost block" id="closeDrawerBtn">' + esc(t("back")) + "</button>";
      fillPermSettings();
      $("closeDrawerBtn").onclick = closeDrawer;
      $("doLoginBtn").onclick = async function () {
        var name = $("loginName").value.trim();
        var phone = $("loginPhone").value.replace(/\D/g, "").slice(-10);
        if (!name) return toast(t("fillAll"));
        if (!/^[6-9]\d{9}$/.test(phone)) return toast(t("invalidPhone"));
        this.disabled = true;
        try {
          state.customer = await BH.DB.customerLogin(name, phone, validLoc(state.loc) ? state.loc : null, saved.address || "");
          BH.Permissions.subscribePush("customer"); // tie push alerts to this phone
          toast("👋 " + t("welcomeBack") + ", " + state.customer.name.split(" ")[0] + "!");
          renderProfileBtn();
          await refreshMyOrders();
          renderProfile();
        } catch (e) { toast("Error: " + e.message); this.disabled = false; }
      };
      return;
    }
    var c = state.customer;
    if (state.profDraft) c = Object.assign({}, c, state.profDraft);
    d.innerHTML = "<h3>👤 " + esc(t("profile")) + '</h3><p class="note">' + esc(t("loggedInAs")) +
      " <b>" + esc(c.name) + "</b> · 📱 " + esc(c.phone) + "</p>" +
      "<label>" + esc(t("yourName")) + '</label><input id="profName" autocomplete="name" value="' + esc(c.name) + '">' +
      "<label>" + esc(t("phone")) + '</label><input value="' + esc(c.phone) + '" disabled>' +
      "<label>" + esc(t("address")) + '</label><textarea id="profAddress" rows="2" placeholder="' + esc(t("addressPh")) + '">' + esc(c.address || "") + "</textarea>" +
      '<button class="btn ghost block" id="profLocBtn">📍 ' +
        esc(validLoc(state.loc) ? t("updateLocation") : t("useLocation")) + "</button>" +
      locInfoHtml() +
      '<button class="btn block" id="saveProfileBtn">💾 ' + esc(t("saveProfile")) + "</button>" +
      '<button class="btn orange block" id="profOrdersBtn">🧾 ' + esc(t("viewMyOrders")) + "</button>" +
      '<div id="permSettingsBox"></div>' +
      '<button class="btn ghost block" id="logoutBtn">' + esc(t("logout")) + "</button>" +
      '<button class="btn ghost block" id="closeDrawerBtn">' + esc(t("back")) + "</button>";
    fillPermSettings();
    $("closeDrawerBtn").onclick = closeDrawer;
    $("profOrdersBtn").onclick = function () { showView("orders", true); };
    $("profLocBtn").onclick = function () {
      state.profDraft = { name: $("profName").value, address: $("profAddress").value };
      requestLocation(this, renderProfile);
    };
    var clearProfLoc = $("clearLocLink");
    if (clearProfLoc) clearProfLoc.onclick = function (e) {
      e.preventDefault(); state.loc = null; saveLoc(); renderProfile();
    };
    $("saveProfileBtn").onclick = async function () {
      var name = $("profName").value.trim();
      if (!name) return toast(t("fillAll"));
      this.disabled = true;
      try {
        state.customer = await BH.DB.saveCustomerProfile(
          { name: name, phone: c.phone, address: $("profAddress").value.trim(),
            lat: validLoc(state.loc) ? state.loc.lat : null,
            lng: validLoc(state.loc) ? state.loc.lng : null });
        toast(t("profileSaved"));
        renderProfileBtn();
      } catch (e) { toast("Error: " + e.message); }
      this.disabled = false;
    };
    $("logoutBtn").onclick = async function () {
      await BH.DB.customerLogout();
      state.customer = null; state.serverOrders = [];
      renderProfileBtn(); renderMyOrders();
      toast(t("loggedOut"));
      showView("home", true);
    };
  }

  function renderStatic() {
    $("tagline").textContent = t("tagline");
    $("homeLabel").textContent = t("home");
    $("cartLabel").textContent = t("cart");
    $("callLabel").textContent = t("callUs");
    $("storesLabel").textContent = t("stores");
    $("storesPageTitle").textContent = "🏪 " + t("stores");
    $("searchInput").placeholder = "🔍 " + t("searchPh");
    $("addOrderLabel").textContent = t("addOrderByCode");
    $("trackInput").placeholder = t("trackPh") + " (BH-XXXXXX)";
    $("trackBtn").textContent = t("addOrder");
    $("myOrdersRefresh").textContent = "↻ " + t("refresh");
    renderLogo();
    renderProfileBtn();
    renderMyOrders();
    $("footTag").textContent = t("tagline");
    var standalone = (window.matchMedia &&
      (window.matchMedia("(display-mode: standalone)").matches ||
       window.matchMedia("(display-mode: fullscreen)").matches)) ||
      window.navigator.standalone === true ||
      String(document.referrer || "").indexOf("android-app://") === 0;
    $("downloadAppBox").hidden = !!standalone;
    $("downloadAppTitle").textContent = "📱 " + t("downloadApp");
    $("downloadAppNote").textContent = t("downloadAppNote");
    $("downloadAppBtn").textContent = "⬇ " + t("downloadApp");
    $("langSelect").value = BH.getLang();
    if (BH.DB.mode === "demo") { $("demoBanner").hidden = false; $("demoBanner").textContent = t("demoMode"); }
  }

  function renderStatus() {
    var s = state.settings, on = deliveryAvailable();
    $("callBtn").href = "tel:" + String(s.phone || "").replace(/[^+\d]/g, "");
    $("statusCard").className = "status-card " + (on ? "on" : "off");
    $("statusCard").innerHTML =
      '<div class="dot ' + (on ? "on" : "off") + '"></div><div><b>' +
      esc(on ? t("deliveryOpen") : t("deliveryClosed")) + "</b><p>" +
      esc(t("deliveryHours")) + ": " + esc(BH.fmtClock(s.deliveryStart)) + " – " + esc(BH.fmtClock(s.deliveryEnd)) +
      " · " + esc(t("deliveryCharge")) + " " + BH.inr(s.perKm) + "/" + esc(t("km")) +
      " (" + esc(t("minCharge")) + " " + BH.inr(s.minCharge) + ")</p></div>";
  }

  function renderStores() {
    var storesHtml = state.stores.map(function (s) {
      var open = storeOpenNow(s);
      var count = state.products.filter(function (p) { return p.storeId === s.id; }).length;
      return '<article class="store-card store-clickable" role="button" tabindex="0" data-open-store="' + esc(s.id) +
        '" aria-label="' + esc(BH.nameOf(s)) + " — " + esc(t("viewMenu")) + '">' +
        (s.photoUrl ? '<img src="' + esc(s.photoUrl) + '" alt="">' : '<div class="store-ph">🏪</div>') +
        '<div class="store-body"><b>' + esc(BH.nameOf(s)) + '</b> ' +
        '<span class="badge ' + (open ? "open" : "closed") + '">' + esc(open ? t("open") : t("closed")) + "</span>" +
        "<p>🕘 " + esc(BH.fmtClock(s.opens)) + " – " + esc(BH.fmtClock(s.closes)) +
        " · " + count + " " + esc(t("products")) + "</p>" +
        '<p class="view-menu">' + esc(t("viewMenu")) + " ›</p></div></article>";
    }).join("");
    $("storeListFull").innerHTML = storesHtml;
    document.querySelectorAll("[data-open-store]").forEach(function (card) {
      card.onclick = function () { openStore(card.dataset.openStore); };
      card.onkeydown = function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openStore(card.dataset.openStore); }
      };
    });
    if (state.view === "store") renderStoreView();
  }

  function renderChips() {
    var cats = ["all"].concat(visibleSections().map(function (s) { return s.id; }));
    ["chipRow", "storeChipRow"].forEach(function (rowId) {
      var row = $(rowId);
      if (!row) return;
      row.innerHTML = cats.map(function (c) {
        return '<button class="chip' + (state.category === c ? " active" : "") + '" data-cat="' + c + '">' +
          esc(c === "all" ? t("all") : categoryLabel(c)) + "</button>";
      }).join("");
      Array.prototype.forEach.call(row.children, function (btn) {
        btn.onclick = function () { state.category = btn.dataset.cat; renderChips(); renderProducts(); };
      });
    });
  }

  function filteredProducts(storeId) {
    var q = state.query.trim().toLowerCase();
    var visibleIds = visibleSections().map(function (s) { return s.id; });
    return state.products.filter(function (p) {
      var sec = sectionOf(p.category);
      if (sec && sec.visible === false) return false; // hidden section
      if (storeId && p.storeId !== storeId) return false;
      if (state.category !== "all" && p.category !== state.category) return false;
      if (!q) return true;
      return (p.name + " " + (p.nameBn || "")).toLowerCase().indexOf(q) >= 0;
    });
  }
  function productCardHtml(p) {
      var store = storeById(p.storeId), open = store && storeOpenNow(store);
      var canAdd = p.available && open && deliveryAvailable();
      var qty = state.cart[p.id] || 0;
      var control;
      if (qty > 0) {
        control = '<div class="qty-ctrl"><button data-dec="' + p.id + '">−</button><b>' + qty +
          '</b><button data-inc="' + p.id + '">+</button></div>';
      } else {
        control = '<button class="add-btn" data-add="' + p.id + '"' + (canAdd ? "" : " disabled") + ">" +
          esc(!p.available ? t("unavailable") : !open ? t("storeClosed") : t("add")) + "</button>";
      }
      return '<article class="product">' +
        (p.photoUrl ? '<img src="' + esc(p.photoUrl) + '" alt="" loading="lazy">'
                    : '<div class="ph">' + (CAT_ICON[p.category] || "🍽️") + "</div>") +
        '<div class="body"><div class="name">' + esc(BH.nameOf(p)) + '</div>' +
        '<div class="meta">' + esc(store ? BH.nameOf(store) : "") + " · " + esc(categoryLabel(p.category)) + "</div>" +
        '<div class="row"><div class="price">' + BH.inr(p.price) +
        (p.unit ? " <small>/ " + esc(p.unit) + "</small>" : "") + "</div>" + control + "</div></div></article>";
  }
  /* Products grouped under their section heading, in admin section
     order with Dry Fruits always last. Empty sections show no heading
     (their chip still shows); products whose section was removed fall
     under Other, just before Dry Fruits. */
  function sectionsHtml(list) {
    var secs = visibleSections();
    var known = {};
    secs.forEach(function (s) { known[s.id] = true; });
    var html = "";
    secs.forEach(function (sec) {
      var items = list.filter(function (p) { return p.category === sec.id; });
      if (sec.id === "other") {
        items = items.concat(list.filter(function (p) { return !known[p.category]; }));
      }
      if (!items.length) return;
      html += '<h2 class="section cat-section" data-section="' + esc(sec.id) + '">' +
        esc((CAT_ICON[sec.id] ? CAT_ICON[sec.id] + " " : "") + BH.sectionName(sec)) + "</h2>" +
        '<div class="grid cat-grid">' + items.map(productCardHtml).join("") + "</div>";
    });
    if (!known.other) {
      var orphans = list.filter(function (p) { return !known[p.category] && p.category !== "dryfruits"; });
      if (orphans.length) {
        var dryAt = html.indexOf('data-section="dryfruits"');
        var orphanHtml = '<h2 class="section cat-section" data-section="other">' +
          esc("🍽️ " + t("cat_other")) + '</h2><div class="grid cat-grid">' +
          orphans.map(productCardHtml).join("") + "</div>";
        html = dryAt >= 0 ? html.slice(0, html.lastIndexOf("<h2", dryAt)) + orphanHtml + html.slice(html.lastIndexOf("<h2", dryAt))
                          : html + orphanHtml;
      }
    }
    return html;
  }
  function renderProducts() {
    var list = filteredProducts(null);
    $("noResults").hidden = list.length > 0;
    $("noResults").textContent = t("noResults");
    $("productGrid").innerHTML = sectionsHtml(list);
    bindQtyButtons($("productGrid"));
    if (state.selectedStoreId && $("storeProductGrid")) {
      var storeList = filteredProducts(state.selectedStoreId);
      var anyInStore = state.products.some(function (p) { return p.storeId === state.selectedStoreId; });
      $("storeNoResults").hidden = storeList.length > 0;
      $("storeNoResults").textContent = anyInStore ? t("noResults") : t("noStoreProducts");
      $("storeProductGrid").innerHTML = sectionsHtml(storeList);
      bindQtyButtons($("storeProductGrid"));
    }
    renderCartBar();
  }

  function bindQtyButtons(scope) {
    scope.querySelectorAll("[data-add],[data-inc]").forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.add || b.dataset.inc;
        state.cart[id] = (state.cart[id] || 0) + 1;
        renderProducts(); if (currentNav.drawer && currentNav.drawer !== "profile") renderDrawer();
      };
    });
    scope.querySelectorAll("[data-dec]").forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.dec;
        state.cart[id] = Math.max(0, (state.cart[id] || 0) - 1);
        if (!state.cart[id]) delete state.cart[id];
        renderProducts(); if (currentNav.drawer && currentNav.drawer !== "profile") renderDrawer();
      };
    });
  }

  function renderCartBar() {
    var tot = cartTotals(), bar = $("cartBar");
    var badge = $("cartCount");
    if (badge) { badge.hidden = !tot.count; badge.textContent = tot.count || ""; }
    if (!tot.count) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = "<span>🛒 " + tot.count + " · " + esc(t("yourCart")) + "</span><span>" +
      BH.inr(tot.itemsTotal) + " →</span>";
  }

  function renderDrawerContent() {
    if (currentNav.drawer === "profile") renderProfile();
    else renderDrawer(); // cart / checkout / success
  }
  function openDrawerKind(kind) {
    navigate({ view: currentNav.view, storeId: currentNav.storeId, drawer: kind });
  }
  function closeDrawer() {
    if (currentNav.drawer) goBack({ view: currentNav.view, storeId: currentNav.storeId });
  }

  function billHtml(tot) {
    return '<div class="bill">' +
      "<div><span>" + esc(t("items")) + "</span><span>" + BH.inr(tot.itemsTotal) + "</span></div>" +
      "<div><span>" + esc(t("deliveryCharge")) +
      (tot.distanceKm != null ? " (" + tot.distanceKm.toFixed(1) + " " + esc(t("km")) + ")" : "") +
      "</span><span>" + BH.inr(tot.charge) + "</span></div>" +
      '<div class="grand"><span>' + esc(t("total")) + "</span><span>" + BH.inr(tot.total) + "</span></div>" +
      '<p class="note">' + esc(tot.distanceKm != null ? t("chargeNote") : t("chargeNoLoc")) + "</p></div>";
  }

  function renderDrawer() {
    var d = $("drawer");
    if (state.lastOrder) { renderSuccess(d); return; }
    var tot = cartTotals();
    if (!tot.count) {
      d.innerHTML = "<h3>" + esc(t("yourCart")) + '</h3><p class="empty">' + esc(t("cartEmpty")) + "</p>" +
        '<button class="btn block" id="closeDrawerBtn">' + esc(t("back")) + "</button>";
      $("closeDrawerBtn").onclick = closeDrawer;
      return;
    }
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem("bh_customer") || "{}"); } catch (e) {}
    if (state.customer) {
      saved = { name: state.customer.name, phone: state.customer.phone,
                address: state.customer.address || saved.address || "" };
    }
    if (state.draft) saved = Object.assign({}, saved, state.draft);
    var s = state.settings;
    if (currentNav.drawer === "cart") {
      d.innerHTML =
        "<h3>" + esc(t("yourCart")) + "</h3>" +
        tot.entries.map(function (e) {
          return '<div class="cart-line"><span>' + esc(BH.nameOf(e.product)) + " × " + e.qty +
            '</span><span class="qty-ctrl"><button data-dec="' + e.product.id + '">−</button><b>' + e.qty +
            '</b><button data-inc="' + e.product.id + '">+</button></span><b>' +
            BH.inr(e.product.price * e.qty) + "</b></div>";
        }).join("") +
        billHtml(tot) +
        (!deliveryAvailable() ? '<p class="note">⚠️ ' + esc(t("deliveryOffNote")) + "</p>" : "") +
        '<button class="btn block" id="goCheckoutBtn">' + esc(t("checkout")) + " · " + BH.inr(tot.total) + " →</button>" +
        '<button class="btn ghost block" id="closeDrawerBtn">' + esc(t("back")) + "</button>";
      bindQtyButtons(d);
      $("goCheckoutBtn").onclick = function () {
        navigate({ view: currentNav.view, storeId: currentNav.storeId, drawer: "checkout" });
      };
      $("closeDrawerBtn").onclick = closeDrawer;
      return;
    }
    d.innerHTML =
      "<h3>" + esc(t("checkout")) + "</h3>" +
      tot.entries.map(function (e) {
        return '<div class="cart-line"><span>' + esc(BH.nameOf(e.product)) + " × " + e.qty +
          '</span><span class="qty-ctrl"><button data-dec="' + e.product.id + '">−</button><b>' + e.qty +
          '</b><button data-inc="' + e.product.id + '">+</button></span><b>' +
          BH.inr(e.product.price * e.qty) + "</b></div>";
      }).join("") +
      billHtml(tot) +
      (state.customer
        ? '<p class="note">👤 ' + esc(t("loggedInAs")) + " <b>" + esc(state.customer.name) + "</b> · 📱 " + esc(state.customer.phone) + "</p>"
        : '<p class="note">👤 ' + esc(t("loginNote")) + "</p>") +
      "<label>" + esc(t("yourName")) + '</label><input id="fName" autocomplete="name" value="' + esc(saved.name || "") + '">' +
      "<label>" + esc(t("phone")) + '</label><input id="fPhone" inputmode="tel" autocomplete="tel" value="' + esc(saved.phone || "") + '"' + (state.customer ? " disabled" : "") + ">" +
      "<label>" + esc(t("address")) + '</label><textarea id="fAddress" rows="2" placeholder="' + esc(t("addressPh")) + '">' + esc(saved.address || "") + "</textarea>" +
      '<label class="radio-card"><input type="checkbox" id="fSave" checked> ' + esc(t("saveAddress")) + "</label>" +
      '<button class="btn ghost block" id="locBtn">📍 ' +
        esc(validLoc(state.loc) ? t("updateLocation") : t("useLocation")) + "</button>" +
      locInfoHtml() +
      "<label>" + esc(t("payment")) + "</label>" +
      '<label class="radio-card"><input type="radio" name="pay" value="cod"' + (state.payment === "cod" ? " checked" : "") + "> 💵 " + esc(t("cod")) + "</label>" +
      '<label class="radio-card"><input type="radio" name="pay" value="upi"' + (state.payment === "upi" ? " checked" : "") +
        (s.upiId ? "" : " disabled") + "> 📱 " + esc(t("upi")) + (s.upiId ? " · " + esc(s.upiId) : "") + "</label>" +
      (state.payment === "upi" && s.upiQrUrl ? '<p class="note" style="text-align:center">' + esc(t("scanQr")) +
        '</p><img class="qr-img" src="' + esc(s.upiQrUrl) + '" alt="UPI QR">' : "") +
      (state.payment === "upi" && s.upiId
        ? '<a class="btn orange block" href="upi://pay?pa=' + encodeURIComponent(s.upiId) +
          "&pn=BazarHub&am=" + tot.total + '&cu=INR">' + esc(t("payUpiApp")) + " · " + BH.inr(tot.total) + "</a>" : "") +
      (!deliveryAvailable() ? '<p class="note">⚠️ ' + esc(t("deliveryOffNote")) + "</p>" : "") +
      '<button class="btn block" id="placeBtn"' + (deliveryAvailable() ? "" : " disabled") + ">" +
        esc(state.customer ? t("placeOrder") : t("loginToOrder")) + " · " + BH.inr(tot.total) + "</button>" +
      '<button class="btn ghost block" id="closeDrawerBtn">← ' + esc(t("yourCart")) + "</button>";

    bindQtyButtons(d);
    $("closeDrawerBtn").onclick = closeDrawer;
    d.querySelectorAll('input[name="pay"]').forEach(function (r) {
      r.onchange = function () { state.payment = r.value; renderDrawer(); };
    });
    $("locBtn").onclick = function () {
      state.draft = { name: $("fName").value, phone: $("fPhone").value,
                      address: $("fAddress").value };
      requestLocation(this, renderDrawer);
    };
    var clearLoc = $("clearLocLink");
    if (clearLoc) clearLoc.onclick = function (e) {
      e.preventDefault();
      state.draft = { name: $("fName").value, phone: $("fPhone").value,
                      address: $("fAddress").value };
      state.loc = null; saveLoc(); renderDrawer();
    };
    $("placeBtn").onclick = placeOrder;
  }

  async function placeOrder() {
    var name = $("fName").value.trim(), phone = $("fPhone").value.replace(/\D/g, "").slice(-10),
        address = $("fAddress").value.trim();
    if (!name || !phone || !address) return toast(t("fillAll"));
    if (!/^[6-9]\d{9}$/.test(phone)) return toast(t("invalidPhone"));
    if ($("fSave").checked) {
      try { localStorage.setItem("bh_customer", JSON.stringify({ name: name, phone: phone, address: address })); } catch (e) {}
    }
    var tot = cartTotals();
    var order = {
      code: BH.makeOrderCode(), customerName: name, phone: phone, address: address,
      lat: validLoc(state.loc) ? state.loc.lat : null, lng: validLoc(state.loc) ? state.loc.lng : null,
      items: tot.entries.map(function (e) {
        return { productId: e.product.id, name: e.product.name, nameBn: e.product.nameBn || "",
                 storeId: e.product.storeId, price: e.product.price, qty: e.qty };
      }),
      itemsTotal: tot.itemsTotal, deliveryCharge: tot.charge, total: tot.total,
      distanceKm: tot.distanceKm == null ? null : Math.round(tot.distanceKm * 10) / 10,
      paymentMethod: state.payment, status: "new", cancelReason: "",
    };
    $("placeBtn").disabled = true;
    try {
      if (!state.customer) {
        // Name + mobile login happens right here — no extra step for the customer.
        state.customer = await BH.DB.customerLogin(name, phone, validLoc(state.loc) ? state.loc : null, address);
        BH.Permissions.subscribePush("customer");
        renderProfileBtn();
      }
      state.lastOrder = await BH.DB.createOrder(order);
      rememberOrder(state.lastOrder); // saved on device + on account (server)
      if (state.customer) {
        state.customer.address = address;
        refreshMyOrders();
      }
      state.cart = {};
      renderProducts();
      navigate({ view: currentNav.view, storeId: currentNav.storeId, drawer: "success" }, true);
    } catch (err) {
      toast("Error: " + err.message);
      $("placeBtn").disabled = false;
    }
  }

  function renderSuccess(d) {
    var o = state.lastOrder;
    d.innerHTML = '<div class="success"><div class="big">✅</div><h3>' + esc(t("orderPlaced")) + "</h3>" +
      "<p>" + esc(t("orderCode")) + '</p><div class="code-box">' + esc(o.code) + "</div>" +
      "<p>" + esc(t("orderTime")) + ": " + esc(BH.fmtTime(o.createdAt)) + "<br>" +
      esc(t("total")) + ": <b>" + BH.inr(o.total) + "</b> · " +
      esc(o.paymentMethod === "upi" ? t("upi") : t("cod")) + "</p>" +
      '<p><span class="badge status">' + esc(t("status_" + o.status)) + "</span></p>" +
      stepperHtml(o) +
      '<button class="btn block" id="viewOrdersBtn">🧾 ' + esc(t("viewMyOrders")) + "</button>" +
      '<button class="btn ghost block" id="doneBtn">' + esc(t("orderAgain")) + "</button></div>";
    $("viewOrdersBtn").onclick = function () {
      state.lastOrder = null;
      showView("orders", true);
    };
    $("doneBtn").onclick = function () { state.lastOrder = null; showView("home", true); };
  }

  async function track() {
    var code = $("trackInput").value.trim().toUpperCase().replace(/\s+/g, "");
    if (!code) return;
    if (code.indexOf("BH-") !== 0) code = "BH-" + code.replace(/^BH/, "");
    $("trackBtn").disabled = true;
    var o = await BH.DB.getOrderByCode(code).catch(function () { return null; });
    $("trackBtn").disabled = false;
    if (o) {
      rememberOrder(o);
      $("trackInput").value = "";
      $("trackResult").innerHTML = '<p class="note" style="margin-top:10px">✅ ' + esc(t("orderAdded")) + "</p>";
      toast(t("orderAdded"));
    } else {
      $("trackResult").innerHTML = '<p class="note" style="margin-top:10px">⚠️ ' + esc(t("orderNotFound")) + "</p>";
    }
  }

  async function loadAll() {
    var res = await Promise.all([BH.DB.getSettings(), BH.DB.listStores(), BH.DB.listProducts(),
      BH.DB.listCategories().catch(function () { return BH.DEFAULT_SECTIONS; })]);
    state.settings = res[0]; state.stores = res[1]; state.products = res[2]; state.categories = res[3];
    renderStatic(); renderStatus(); renderStores(); renderChips(); renderProducts();
  }

  async function init() {
    BH.setLang(BH.getLang());
    try { state.loc = JSON.parse(localStorage.getItem("bh_loc") || "null"); } catch (e) {}
    if (!validLoc(state.loc)) state.loc = null;
    $("langSelect").onchange = async function () {
      BH.setLang(this.value);
      await loadAll();
      if (currentNav.drawer) renderDrawerContent();
      if (currentNav.view === "store") renderStoreView();
    };
    $("searchInput").oninput = function () {
      state.query = this.value;
      if ($("storeSearchInput").value !== state.query) $("storeSearchInput").value = state.query;
      renderProducts();
    };
    $("storeSearchInput").oninput = function () {
      state.query = this.value;
      if ($("searchInput").value !== state.query) $("searchInput").value = state.query;
      renderProducts();
    };
    $("storeBackBtn").onclick = function () { goBack({ view: "home" }); };
    window.addEventListener("popstate", function (e) {
      if (e.state && e.state.bhPerm) return; // permission sheet layer (core.js)
      var n = e.state && e.state.bhNav;
      navDepth = e.state && typeof e.state.depth === "number" ? e.state.depth : 0;
      applyNav(n || { view: "home", storeId: null, drawer: null });
    });
    $("cartBar").onclick = function () { openDrawerKind("cart"); };
    $("drawerBg").onclick = closeDrawer;
    $("trackBtn").onclick = track;
    $("trackInput").onkeydown = function (e) { if (e.key === "Enter") track(); };
    $("homeBtn").onclick = function () { showView("home"); };
    $("cartNavBtn").onclick = function () { openDrawerKind("cart"); };
    $("storesBtn").onclick = function () { showView("stores"); };
    $("myOrdersBtn").onclick = function () { showView("orders"); };
    $("myOrdersRefresh").onclick = refreshMyOrders;
    $("profileBtn").onclick = function () { openDrawerKind("profile"); };
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeDrawer();
    });
    await BH.DB.init();
    // Live presence heartbeat (anonymous): admin sees how many customers
    // are on the app/website right now. Only while the page is visible.
    var presenceId = null;
    try {
      presenceId = sessionStorage.getItem("bh_presence_id");
      if (!presenceId) {
        presenceId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
          : "s-" + Date.now() + "-" + Math.random().toString(36).slice(2, 12);
        sessionStorage.setItem("bh_presence_id", presenceId);
      }
    } catch (e) { presenceId = "s-" + Math.random().toString(36).slice(2, 14); }
    function heartbeat() {
      if (document.visibilityState === "visible") BH.DB.presenceHeartbeat(presenceId);
    }
    heartbeat();
    setInterval(heartbeat, 25000);
    document.addEventListener("visibilitychange", heartbeat);
    state.customer = await BH.DB.customerMe().catch(function () { return null; });
    await loadAll();
    setupHistory();
    refreshMyOrders();
    // Live catalog updates via gentle polling (30s); order status every 15s.
    BH.DB.subscribe(function () { loadAll(); });
    setInterval(loadAll, 30000);
    setInterval(refreshMyOrders, 15000);
    if ("serviceWorker" in navigator) {
      try { await navigator.serviceWorker.register("/sw.js"); } catch (e) {}
    }
    if (BH.Permissions.notifState() === "granted") BH.Permissions.subscribePush("customer");
    BH.Permissions.maybeOnboard("customer", function (loc) {
      state.loc = loc; saveLoc(); renderProducts();
    });
  }
  init().catch(function (err) { toast("Error: " + err.message); });
})();
