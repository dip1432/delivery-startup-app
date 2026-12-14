/* BazarHub admin: orders, stores, catalog, settings.
   Every save goes straight to the database (Cloudflare D1 + KV photos
   in live mode, localStorage in demo mode) — no manual database work. */
(function () {
  "use strict";
  var BH = window.BH, t = BH.t, esc = BH.esc;
  var $ = function (id) { return document.getElementById(id); };
  var state = { tab: "orders", loggedIn: false, role: null, driver: null, drivers: [],
                orders: [], stores: [], products: [], categories: [], settings: null,
                editStore: null, editProduct: null, editDriver: null, editSection: null, pinReveal: null,
                knownOrderIds: null, removeQr: false, liveUsers: null };
  function isDriver() { return state.role === "driver"; }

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
  /* New-order ringtone: rings loudly ~30s; stops the moment the admin
     Accepts or Declines/cancels the order, or taps Stop. */
  var savedSound = "classic";
  try { savedSound = localStorage.getItem("bh_ring_sound") || "classic"; } catch (e) {}
  var ring = window.BHRingtone.create({ durationMs: 30000, sound: savedSound,
    onStart: function () { showRingBanner(true); },
    onStop: function () { showRingBanner(false); } });
  function showRingBanner(show) {
    var el = $("ringBanner");
    if (!el) {
      el = document.createElement("div"); el.id = "ringBanner";
      el.style.cssText = "position:fixed;left:12px;right:12px;bottom:16px;z-index:99;background:#c62828;color:#fff;" +
        "border-radius:14px;padding:16px;display:flex;gap:12px;align-items:center;justify-content:space-between;" +
        "box-shadow:0 8px 30px rgba(0,0,0,.35);font-weight:700";
      el.innerHTML = '<span>🔔 ' + esc(t("newOrder")) + '</span>' +
        '<button id="ringStopBtn" class="btn" style="background:#fff;color:#c62828">⏹ Stop</button>';
      document.body.appendChild(el);
      $("ringStopBtn").onclick = function () { ring.stop("tapped"); };
    }
    el.style.display = show ? "flex" : "none";
  }
  function soundBannerHtml() {
    if (ring.isUnlocked()) return "";
    var bn = BH.getLang() === "bn";
    return '<div class="card" style="border:2px solid #f26522"><b>🔔 ' +
      (bn ? "নতুন অর্ডারে রিংটোন বাজাতে একবার সাউন্ড চালু করুন" : "Turn on sound once so new orders ring loudly") +
      '</b><button class="btn block" id="enableSoundBtn" style="margin-top:10px">🔊 ' +
      (bn ? "সাউন্ড চালু করুন" : "Enable order ringtone") + "</button></div>";
  }
  function noteNewOrders(orders) {
    var ids = orders.map(function (o) { return o.id; });
    var fresh = state.knownOrderIds && orders.some(function (o) {
      return o.status === "new" && state.knownOrderIds.indexOf(o.id) < 0; });
    state.knownOrderIds = ids;
    if (fresh && (!isDriver() || (state.driver && state.driver.isOnline))) {
      ring.start(); toast("🔔 " + t("newOrder"));
      var newest = orders.find(function (o) { return o.status === "new"; });
      BH.Permissions.showLocal("🔔 " + t("newOrder") + (newest ? " " + newest.code : ""),
        newest ? newest.customerName + " · " + BH.inr(newest.total) : "", isDriver() ? "driver" : "admin");
    }
    return fresh;
  }

  function renderLogo() {
    var url = state.settings && state.settings.adminLogoUrl;
    var el = $("brandLogo");
    if (url) {
      el.className = "logo";
      el.innerHTML = '<img src="' + esc(url) + '" alt="BazarHub Admin">';
      document.querySelector(".brand").style.display = "";
    } else {
      // Default logo: compact square icon in the header spot
      el.className = "logo";
      el.innerHTML = '<img src="/icons/admin-192.png" alt="BazarHub Admin">';
      document.querySelector(".brand").style.display = "";
    }
    if (url) {
      var icon = document.querySelector('link[rel="icon"]');
      if (icon) icon.href = url;
      var apple = document.querySelector('link[rel="apple-touch-icon"]');
      if (apple) apple.href = url;
    }
  }
  function renderChrome() {
    renderLogo();
    $("adminWord").textContent = t("admin");
    $("autoSaveNote").textContent = t("autoSaveNote");
    $("langSelect").value = BH.getLang();
    $("logoutBtn").textContent = t("logout");
    $("demoBanner").hidden = BH.DB.mode !== "demo";
    if (BH.DB.mode === "demo") { $("demoBanner").textContent = t("demoMode"); }
  }

  /* ----- in-app history stack (same as customer app) -----
     Tab taps and edit forms push History entries so phone/browser Back
     steps back one screen at a time; only Back at Orders root exits. */
  var navDepth = 0;
  var currentNav = { tab: "orders", edit: null, editId: null };
  function navHash(n) {
    if (n.edit) return "#" + n.tab + "-edit";
    return n.tab === "orders" ? "" : "#" + n.tab;
  }
  function sameNav(a, b) { return a.tab === b.tab && a.edit === b.edit && a.editId === b.editId; }
  function applyNav(n) {
    currentNav = { tab: n.tab || "orders", edit: n.edit || null, editId: n.editId || null };
    state.tab = currentNav.tab;
    state.editStore = currentNav.edit === "store"
      ? (currentNav.editId === "new" ? {}
        : state.stores.find(function (x) { return x.id === currentNav.editId; }) || null) : null;
    state.editProduct = currentNav.edit === "product"
      ? (currentNav.editId === "new" ? {}
        : state.products.find(function (x) { return x.id === currentNav.editId; }) || null) : null;
    state.editSection = currentNav.edit === "section"
      ? (currentNav.editId === "new" ? {}
        : state.categories.find(function (x) { return x.id === currentNav.editId; }) || null) : null;
    state.editDriver = currentNav.edit === "driver"
      ? (currentNav.editId === "new" ? {}
        : state.drivers.find(function (x) { return x.id === currentNav.editId; }) || null) : null;
    if (!state.loggedIn) { renderLogin(); return; }
    render();
    window.scrollTo(0, 0);
  }
  function navigate(n, replace) {
    n = { tab: n.tab || currentNav.tab, edit: n.edit || null, editId: n.editId || null };
    if (sameNav(n, currentNav)) { applyNav(n); return; }
    try {
      if (replace) history.replaceState({ bhAdminNav: n, depth: navDepth }, "", navHash(n) || location.pathname);
      else {
        navDepth++;
        history.pushState({ bhAdminNav: n, depth: navDepth }, "", navHash(n) || location.pathname);
      }
    } catch (e) {}
    applyNav(n);
  }
  function goBack() {
    if (navDepth > 0) history.back();
    else navigate({ tab: "orders" }, true);
  }
  function setupHistory() {
    var initial = { tab: "orders", edit: null, editId: null };
    ["stores", "products", "sections", "drivers", "settings"].forEach(function (tb) {
      if (location.hash === "#" + tb) initial = { tab: tb, edit: null, editId: null };
    });
    navDepth = 0;
    try {
      history.replaceState({ bhAdminNav: { tab: "orders", edit: null, editId: null }, depth: 0 },
        "", location.pathname);
    } catch (e) {}
    currentNav = { tab: "orders", edit: null, editId: null };
    state.tab = "orders";
    if (initial.tab !== "orders") navigate(initial);
  }

  async function renderLogin() {
    $("logoutBtn").hidden = true;
    var demo = BH.DB.mode === "demo";
    var status = await BH.DB.adminStatus().catch(function () { return { setupRequired: false }; });
    var setup = !demo && status.setupRequired;
    $("app").innerHTML =
      '<div class="login-card"><h2 style="margin-top:0">🔐 ' + esc(t("adminLogin")) + "</h2>" +
      (demo ? '<p class="note">' + esc(t("demoPin")) + ": <b>1234</b></p>"
            : setup ? '<p class="note">' + esc(t("setPin")) + "</p>"
            : '<p class="note">🛵 ' + esc(t("riderLoginNote")) + "</p>") +
      "<label>PIN</label>" +
      '<input id="loginPass" type="password" inputmode="numeric" autocomplete="current-password" placeholder="' + esc(t("enterPin")) + '">' +
      '<button class="btn block" id="loginBtn">' + esc(t("login")) + "</button></div>";
    $("loginBtn").onclick = async function () {
      try {
        var loginRes;
        if (setup) { await BH.DB.adminSetup($("loginPass").value); loginRes = { role: "admin" }; }
        else loginRes = await BH.DB.adminLogin($("loginPass").value);
        state.loggedIn = true;
        state.role = loginRes.role || "admin";
        state.driver = loginRes.driver || null;
        state.knownOrderIds = null;
        await loadAll();
        navigate({ tab: "orders" }, true);
        var pushRole = isDriver() ? "driver" : "admin";
        if (BH.Permissions.notifState() === "granted") BH.Permissions.subscribePush(pushRole);
        BH.Permissions.maybeOnboard(pushRole, function (loc) {
          try { localStorage.setItem("bh_admin_loc", JSON.stringify(loc)); } catch (e) {}
        });
      } catch (e) { toast(t("wrongLogin")); }
    };
    $("loginPass").onkeydown = function (e) { if (e.key === "Enter") $("loginBtn").click(); };
  }

  async function loadAll() {
    if (isDriver()) {
      var dres = await Promise.all([BH.DB.listOrders(), BH.DB.getSettings(), BH.DB.driverMe()]);
      state.orders = dres[0]; state.settings = dres[1];
      if (dres[2] && dres[2].driver) state.driver = dres[2].driver;
      noteNewOrders(state.orders);
      return;
    }
    var res = await Promise.all([BH.DB.listOrders(), BH.DB.listStores(), BH.DB.listProducts(),
                                 BH.DB.getSettings(), BH.DB.listDrivers().catch(function () { return []; }),
                                 BH.DB.listCategories().catch(function () { return BH.DEFAULT_SECTIONS; })]);
    state.orders = res[0]; state.stores = res[1]; state.products = res[2]; state.settings = res[3];
    state.drivers = res[4] || []; state.categories = res[5] || [];
    noteNewOrders(state.orders);
    refreshLive();
  }

  function tabsHtml() {
    var newCount = state.orders.filter(function (o) { return o.status === "new"; }).length;
    if (isDriver()) return "";
    var tabs = [["orders", t("orders")], ["stores", t("stores")], ["products", t("products")],
                ["sections", "🗂️ " + t("sections")],
                ["drivers", "🛵 " + t("drivers")], ["settings", t("settings")]];
    return '<nav class="tabs">' + tabs.map(function (tb) {
      return '<button class="tab' + (state.tab === tb[0] ? " active" : "") + '" data-tab="' + tb[0] + '">' +
        esc(tb[1]) + (tb[0] === "orders" && newCount ? '<span class="count">' + newCount + "</span>" : "") + "</button>";
    }).join("") + "</nav>";
  }

  function liveHtml() {
    return '<div class="live-now" id="liveNowBox">🟢 <b>' + esc(t("liveNow")) + ": " +
      (state.liveUsers == null ? "…" : state.liveUsers) + "</b> · " + esc(t("liveUsers")) + "</div>";
  }
  async function refreshLive() {
    try {
      var data = await BH.DB.liveCount();
      state.liveUsers = data.live;
      var box = $("liveNowBox");
      if (box) box.innerHTML = "🟢 <b>" + esc(t("liveNow")) + ": " + data.live + "</b> · " + esc(t("liveUsers"));
    } catch (e) {}
  }
  function statsHtml() {
    var today = new Date().toDateString();
    function isToday(o) { return new Date(o.createdAt).toDateString() === today; }
    // Orders received: every non-cancelled order. Payments/delivery collected:
    // delivered orders, plus UPI orders already accepted (paid online).
    function paid(o) {
      return o.status === "delivered" ||
        (o.paymentMethod === "upi" && ["accepted", "collected", "out"].indexOf(o.status) !== -1);
    }
    var received = state.orders.filter(function (o) { return o.status !== "cancelled"; });
    var paidOrders = state.orders.filter(paid);
    function sum(list, fn) { return list.reduce(function (s, o) { return s + fn(o); }, 0); }
    function card(todayVal, totalVal, label) {
      return '<div class="stat"><b>' + todayVal + "</b><span>" + esc(label) + " · " +
        esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " + totalVal + "</small></div>";
    }
    return '<div class="stats">' +
      card(received.filter(isToday).length, received.length, t("ordersReceived")) +
      card(BH.inr(sum(paidOrders.filter(isToday), function (o) { return o.total; })),
           BH.inr(sum(paidOrders, function (o) { return o.total; })), t("paymentsReceived")) +
      card(BH.inr(sum(paidOrders.filter(isToday), function (o) { return o.deliveryCharge + (o.extraCharge || 0); })),
           BH.inr(sum(paidOrders, function (o) { return o.deliveryCharge + (o.extraCharge || 0); })), t("deliveryCollected")) +
      "</div>";
  }

  var NEXT = { new: ["accepted", "accept"], accepted: ["collected", "collected"],
               collected: ["out_for_delivery", "outForDelivery"], out_for_delivery: ["delivered", "delivered"] };

  function ordersHtml() {
    if (!state.orders.length) return '<p class="empty">' + esc(t("noOrders")) + "</p>";
    return state.orders.map(function (o) {
      var next = NEXT[o.status];
      var mapLink = (o.lat != null && o.lng != null)
        ? '<div style="margin:10px 0"><a class="btn block" target="_blank" rel="noopener" ' +
          'style="background:#1a73e8;text-align:center;text-decoration:none" href="' +
          BH.mapsDirectionsUrl(o.lat, o.lng) + '">📍 ' +
          (BH.getLang() === "bn" ? "কাস্টমারের লোকেশন — Google Maps-এ যান" : "Customer Location — Open in Google Maps") +
          "</a></div>" : "";
      return '<article class="card"><div class="order-head"><b>' + esc(o.code) + "</b>" +
        '<span class="badge status">' + esc(t("status_" + o.status)) + "</span></div>" +
        '<p class="note" style="margin:6px 0">' + esc(t("orderTime")) + ": " + esc(BH.fmtTime(o.createdAt)) +
        " · " + esc(t("paymentMethod")) + ": " + esc(o.paymentMethod === "upi" ? "UPI" : t("cod")) + "</p>" +
        (o.driverName
          ? '<div style="margin:6px 0">🛵 <b>' + esc(t("deliveryBy")) + ": " + esc(o.driverName) + "</b>" +
            (o.driverPhone ? ' · <a href="tel:' + esc(o.driverPhone) + '">' + esc(o.driverPhone) + "</a>" : "") + "</div>"
          : "") +
        "<div><b>" + esc(o.customerName) + '</b> · <a href="tel:' + esc(o.phone) + '">' + esc(o.phone) + "</a><br>" +
        esc(o.address) +
        (o.distanceKm != null ? "<br>" + esc(t("distance")) + ": " + o.distanceKm + " " + esc(t("km")) : "") + "</div>" + mapLink +
        '<div class="order-items">' + o.items.map(function (i) {
          return "<div><span>" + esc(BH.getLang() === "bn" && i.nameBn ? i.nameBn : i.name) + " × " + i.qty +
            "</span><span>" + BH.inr(i.price * i.qty) + "</span></div>";
        }).join("") +
        "<div><span>" + esc(t("deliveryCharge")) + "</span><span>" + BH.inr(o.deliveryCharge) + "</span></div>" +
        (Number(o.extraCharge) > 0
          ? "<div><span>" + esc(t("extraCharge")) + "</span><span>" + BH.inr(o.extraCharge) + "</span></div>" : "") +
        "<div><b>" + esc(t("total")) + '</b><b id="orderTotal-' + o.id + '">' + BH.inr(o.total) + "</b></div></div>" +
        (o.status === "new"
          ? '<div class="extra-charge-box"><label for="extra-' + o.id + '">➕ ' + esc(t("extraCharge")) +
            ' (₹)</label><input id="extra-' + o.id + '" data-extra-for="' + o.id +
            '" data-base-total="' + o.total + '" type="number" min="0" max="10000" step="1" inputmode="numeric" placeholder="' +
            esc(t("extraChargePh")) + '"><p class="note">' + esc(t("extraChargeNote")) + "</p>" +
            '<p class="note"><b>' + esc(t("newTotal")) + ': <span id="extraTotal-' + o.id + '">' +
            BH.inr(o.total) + "</span></b></p>" +
            (!isDriver()
              ? "<label>" + esc(t("assignDriver")) + '</label><select id="assign-' + o.id + '">' +
                '<option value="">' + esc(t("assignSelf")) + "</option>" +
                state.drivers.filter(function (d) { return d.isActive; }).map(function (d) {
                  return '<option value="' + d.id + '">🛵 ' + esc(d.name) + " (" +
                    esc(d.isOnline ? t("online") : t("offline")) + ")</option>";
                }).join("") + "</select>"
              : (state.driver && !state.driver.isOnline
                  ? '<p class="note">⚠️ ' + esc(t("offlineCannotAccept")) + "</p>" : "")) +
            "</div>"
          : "") +
        (o.status === "cancelled" && o.cancelReason
          ? '<p class="note">' + esc(t("cancelReason")) + ": " + esc(t("reason_" + o.cancelReason)) + "</p>" : "") +
        '<div class="actions">' +
        (next && (!isDriver() || o.status === "new" || (state.driver && o.driverId === state.driver.id))
          ? '<button class="btn" data-advance="' + o.id + '" data-status="' + next[0] + '"' +
            (isDriver() && o.status === "new" && state.driver && !state.driver.isOnline ? " disabled" : "") +
            ">" + esc(t(next[1])) + " →</button>" : "") +
        (o.status !== "delivered" && o.status !== "cancelled" &&
         (!isDriver() || (state.driver && o.driverId === state.driver.id))
          ? '<select id="reason-' + o.id + '" style="width:auto">' +
            ["store_closed", "product_unavailable", "other"].map(function (r) {
              return '<option value="' + r + '">' + esc(t("reason_" + r)) + "</option>";
            }).join("") + "</select>" +
            '<button class="btn danger" data-cancel="' + o.id + '">' + esc(t("cancel")) + "</button>" : "") +
        "</div></article>";
    }).join("");
  }

  function photoField(id, url) {
    return "<label>" + esc(t("photo")) + '</label>' +
      (url ? '<img class="thumb" src="' + esc(url) + '" alt=""><br>' : "") +
      '<input type="file" id="' + id + '" accept="image/*">';
  }
  async function readPhoto(inputId, existingUrl, opts) {
    var input = $(inputId);
    if (input && input.files && input.files[0]) {
      toast(t("uploading"));
      return await BH.DB.uploadImage(input.files[0], opts); // -> Storage URL (live) / data URL (demo)
    }
    return existingUrl || "";
  }

  function storeFormHtml() {
    var s = state.editStore || { name: "", nameBn: "", photoUrl: "", isOpen: true, opens: "09:00", closes: "21:00", lat: "", lng: "" };
    return '<div class="card"><h3 style="margin-top:0">' + esc(s.id ? t("edit") : t("addStore")) + "</h3>" +
      "<label>" + esc(t("storeName")) + '</label><input id="sName" value="' + esc(s.name) + '">' +
      "<label>" + esc(t("nameBn")) + '</label><input id="sNameBn" value="' + esc(s.nameBn || "") + '">' +
      photoField("sPhoto", s.photoUrl) +
      '<div class="form-grid"><div><label>' + esc(t("hoursOpen")) + " (" + esc(BH.fmtClock(s.opens)) + ')</label><input id="sOpens" type="time" value="' + esc(s.opens) + '"></div>' +
      "<div><label>" + esc(t("hoursClose")) + " (" + esc(BH.fmtClock(s.closes)) + ')</label><input id="sCloses" type="time" value="' + esc(s.closes) + '"></div>' +
      "<div><label>" + esc(t("latitude")) + '</label><input id="sLat" inputmode="decimal" value="' + esc(s.lat == null ? "" : s.lat) + '"></div>' +
      "<div><label>" + esc(t("longitude")) + '</label><input id="sLng" inputmode="decimal" value="' + esc(s.lng == null ? "" : s.lng) + '"></div></div>' +
      '<button class="btn ghost block" id="storeLocBtn" type="button">📍 ' + esc(t("storeUseLocation")) + "</button>" +
      '<div class="switch-row"><span>' + esc(t("isOpen")) + '</span><input type="checkbox" id="sOpen"' + (s.isOpen ? " checked" : "") + "></div>" +
      '<div class="actions"><button class="btn" id="saveStoreBtn">💾 ' + esc(t("save")) + "</button>" +
      '<button class="btn ghost" id="cancelStoreBtn">' + esc(t("back")) + "</button></div></div>";
  }

  function storesHtml() {
    return (state.editStore !== null ? storeFormHtml()
      : '<button class="btn orange" id="addStoreBtn">+ ' + esc(t("addStore")) + "</button><div style='height:14px'></div>") +
      state.stores.map(function (s) {
        return '<div class="card list-row">' +
          (s.photoUrl ? '<img class="thumb" src="' + esc(s.photoUrl) + '" alt="">' : '<div class="thumb" style="display:grid;place-items:center;font-size:1.6rem;background:var(--green-soft)">🏪</div>') +
          '<div class="grow"><b>' + esc(BH.nameOf(s)) + '</b> <span class="badge ' + (s.isOpen ? "open" : "closed") + '">' +
          esc(s.isOpen ? t("open") : t("closed")) + '</span><div class="note">🕘 ' + esc(BH.fmtClock(s.opens)) + " – " + esc(BH.fmtClock(s.closes)) + "</div></div>" +
          '<button class="btn ghost" data-edit-store="' + s.id + '">' + esc(t("edit")) + "</button>" +
          '<button class="btn danger" data-del-store="' + s.id + '">' + esc(t("delete")) + "</button></div>";
      }).join("");
  }

  function productFormHtml() {
    var p = state.editProduct || { name: "", nameBn: "", price: "", unit: "", category: "other", photoUrl: "", available: true, storeId: state.stores[0] && state.stores[0].id };
    return '<div class="card"><h3 style="margin-top:0">' + esc(p.id ? t("edit") : t("addProduct")) + "</h3>" +
      "<label>" + esc(t("store")) + '</label><select id="pStore">' + state.stores.map(function (s) {
        return '<option value="' + s.id + '"' + (p.storeId === s.id ? " selected" : "") + ">" + esc(BH.nameOf(s)) + "</option>";
      }).join("") + "</select>" +
      "<label>" + esc(t("products")) + ' — ' + esc(t("storeName").split(" ")[0]) + '</label><input id="pName" value="' + esc(p.name) + '">' +
      "<label>" + esc(t("nameBn")) + '</label><input id="pNameBn" value="' + esc(p.nameBn || "") + '">' +
      photoField("pPhoto", p.photoUrl) +
      '<div class="form-grid"><div><label>' + esc(t("price")) + '</label><input id="pPrice" inputmode="decimal" value="' + esc(p.price) + '"></div>' +
      "<div><label>" + esc(t("unit")) + '</label><input id="pUnit" value="' + esc(p.unit || "") + '"></div></div>' +
      "<label>" + esc(t("category")) + '</label><select id="pCat">' +
      BH.sortSections(state.categories.length ? state.categories : BH.DEFAULT_SECTIONS).map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (p.category === c.id ? " selected" : "") + ">" +
          esc(BH.sectionName(c)) + (c.visible === false ? " (" + esc(t("sectionHidden")) + ")" : "") + "</option>";
      }).join("") + "</select>" +
      '<div class="switch-row"><span>' + esc(t("available")) + '</span><input type="checkbox" id="pAvail"' + (p.available ? " checked" : "") + "></div>" +
      '<div class="actions"><button class="btn" id="saveProductBtn">💾 ' + esc(t("save")) + "</button>" +
      '<button class="btn ghost" id="cancelProductBtn">' + esc(t("back")) + "</button></div></div>";
  }

  function productsHtml() {
    return (state.editProduct !== null ? productFormHtml()
      : '<button class="btn orange" id="addProductBtn">+ ' + esc(t("addProduct")) + "</button><div style='height:14px'></div>") +
      state.products.map(function (p) {
        var store = state.stores.find(function (s) { return s.id === p.storeId; });
        return '<div class="card list-row">' +
          (p.photoUrl ? '<img class="thumb" src="' + esc(p.photoUrl) + '" alt="">' : '<div class="thumb" style="display:grid;place-items:center;font-size:1.6rem;background:var(--orange-soft)">🍽️</div>') +
          '<div class="grow"><b>' + esc(BH.nameOf(p)) + "</b> · " + BH.inr(p.price) + (p.unit ? " / " + esc(p.unit) : "") +
          '<div class="note">' + esc(store ? BH.nameOf(store) : "") + " · " + esc(BH.sectionName(state.categories.find(function (c) { return c.id === p.category; }) || p.category)) +
          (p.available ? "" : " · ⚠️ " + esc(t("unavailable"))) + "</div></div>" +
          '<button class="btn ghost" data-edit-product="' + p.id + '">' + esc(t("edit")) + "</button>" +
          '<button class="btn danger" data-del-product="' + p.id + '">' + esc(t("delete")) + "</button></div>";
      }).join("");
  }


  function sectionFormHtml() {
    var s = state.editSection || {};
    return '<div class="card"><h3 style="margin-top:0">' +
      esc(s.id ? t("edit") + " — " + BH.sectionName(s) : t("addSection")) + "</h3>" +
      "<label>" + esc(t("sectionName")) + '</label><input id="secName" value="' + esc(s.name || "") + '">' +
      "<label>" + esc(t("nameBn")) + '</label><input id="secNameBn" value="' + esc(s.nameBn || "") + '">' +
      '<div class="switch-row"><span>' + esc(t("sectionVisible")) + '</span><input type="checkbox" id="secVisible"' +
      (s.visible === false ? "" : " checked") + "></div>" +
      (s.id === "dryfruits" ? '<p class="note">🥜 ' + esc(t("dryFruitsLast")) + "</p>" : "") +
      '<div class="actions"><button class="btn" id="saveSectionBtn">💾 ' + esc(t("save")) + "</button>" +
      '<button class="btn ghost" id="cancelSectionBtn">' + esc(t("back")) + "</button></div></div>";
  }

  function sectionsHtml() {
    var secs = BH.sortSections(state.categories);
    return '<p class="note">' + esc(t("sectionNote")) + "</p>" +
      (state.editSection !== null ? sectionFormHtml()
        : '<button class="btn orange" id="addSectionBtn">+ ' + esc(t("addSection")) + "</button><div style='height:14px'></div>") +
      secs.map(function (s, i) {
        var count = state.products.filter(function (p) { return p.category === s.id; }).length;
        var isDry = s.id === "dryfruits";
        return '<div class="card list-row">' +
          '<div class="thumb" style="display:grid;place-items:center;font-size:1.6rem;background:var(--green-soft)">' +
          (isDry ? "🥜" : "🗂️") + "</div>" +
          '<div class="grow"><b>' + esc(BH.sectionName(s)) + "</b> " +
          '<span class="badge ' + (s.visible === false ? "closed" : "open") + '">' +
          esc(s.visible === false ? t("sectionHidden") : t("sectionShown")) + "</span>" +
          '<div class="note">' + count + " " + esc(t("products")) +
          (isDry ? " · 🥜 " + esc(t("dryFruitsLast")) : "") + "</div></div>" +
          '<button class="btn ghost" data-move-section="' + esc(s.id) + '" data-dir="-1"' +
          (i === 0 || isDry ? " disabled" : "") + ' aria-label="' + esc(t("moveUp")) + '">⬆️</button>' +
          '<button class="btn ghost" data-move-section="' + esc(s.id) + '" data-dir="1"' +
          (isDry || i >= secs.length - 1 || secs[i + 1].id === "dryfruits" ? " disabled" : "") +
          ' aria-label="' + esc(t("moveDown")) + '">⬇️</button>' +
          '<button class="btn ghost" data-edit-section="' + esc(s.id) + '">' + esc(t("edit")) + "</button>" +
          '<button class="btn danger" data-del-section="' + esc(s.id) + '">' + esc(t("delete")) + "</button></div>";
      }).join("");
  }

  function driverHeaderHtml() {
    var d = state.driver || {};
    var st = d.stats || {};
    return '<div class="card" style="border:2px solid ' + (d.isOnline ? "#0a7d33" : "#c62828") + '">' +
      "<div><b>🛵 " + esc(t("loggedInAsDriver")) + ": " + esc(d.name || "") + "</b>" +
      (d.phone ? '<div class="note">📞 ' + esc(d.phone) + "</div>" : "") + "</div>" +
      '<div class="switch-row" style="margin-top:10px"><span><b>' +
      (d.isOnline ? "🟢 " + esc(t("online")) : "🔴 " + esc(t("offline"))) + "</b></span>" +
      '<button class="btn' + (d.isOnline ? " danger" : "") + '" id="onlineToggleBtn">' +
      esc(d.isOnline ? t("goOffline") : t("goOnline")) + "</button></div>" +
      '<p class="note">' + esc(t("onlineNote")) + "</p>" +
      '<div class="stats">' +
      '<div class="stat"><b>' + (st.deliveriesToday || 0) + "</b><span>" + esc(t("myDeliveries")) +
      " · " + esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " +
      (st.deliveriesTotal || 0) + "</small></div>" +
      '<div class="stat"><b>' + BH.inr(st.cashToday || 0) + "</b><span>" + esc(t("cashToHand")) +
      " · " + esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " +
      BH.inr(st.cashTotal || 0) + "</small></div>" +
      '<div class="stat"><b>' + BH.inr(st.deliveryToday || 0) + "</b><span>" + esc(t("deliveryCollected")) +
      " · " + esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " +
      BH.inr(st.deliveryTotal || 0) + "</small></div></div>" +
      '<div id="permSettingsBox"></div></div>';
  }

  function pinRevealHtml() {
    if (!state.pinReveal) return "";
    return '<div class="card" style="border:2px solid #f26522"><h3 style="margin-top:0">🔐 ' +
      esc(t("pinCreated")) + " — " + esc(state.pinReveal.name) + "</h3>" +
      '<div class="code-box">' + esc(state.pinReveal.pin) + "</div>" +
      '<p class="note">' + esc(t("pinOnceNote")) + "</p>" +
      '<div class="actions"><button class="btn" id="copyPinBtn">📋 ' + esc(t("copyPin")) + "</button>" +
      '<button class="btn ghost" id="closePinBtn">' + esc(t("back")) + "</button></div></div>";
  }

  function driverFormHtml() {
    var d = state.editDriver || { name: "", phone: "" };
    return '<div class="card"><h3 style="margin-top:0">🛵 ' +
      esc(d.id ? t("editDriver") : t("addDriver")) + "</h3>" +
      "<label>" + esc(t("driverName")) + '</label><input id="dName" value="' + esc(d.name) + '">' +
      "<label>" + esc(t("driverPhone")) + '</label><input id="dPhone" inputmode="tel" value="' + esc(d.phone) + '">' +
      '<div class="actions"><button class="btn" id="saveDriverBtn">💾 ' + esc(t("save")) + "</button>" +
      '<button class="btn ghost" id="cancelDriverBtn">' + esc(t("back")) + "</button></div></div>";
  }

  function driversHtml() {
    var head = '<div class="card"><h3 style="margin-top:0">🛵 ' + esc(t("drivers")) + "</h3>" +
      '<p class="note">' + esc(t("driverNote")) + "</p>" +
      '<p class="note">' + esc(t("driverStatsNote")) + "</p></div>" + pinRevealHtml();
    var form = state.editDriver !== null ? driverFormHtml()
      : '<button class="btn orange" id="addDriverBtn">+ ' + esc(t("addDriver")) + "</button><div style='height:14px'></div>";
    if (!state.drivers.length && state.editDriver === null) {
      return head + form + '<p class="empty">' + esc(t("noDrivers")) + "</p>";
    }
    return head + form + state.drivers.map(function (d) {
      var st = d.stats || {};
      return '<div class="card"><div class="order-head"><b>🛵 ' + esc(d.name) + "</b>" +
        '<span class="badge ' + (d.isActive && d.isOnline ? "open" : "closed") + '">' +
        esc(!d.isActive ? t("driverInactive") : d.isOnline ? "🟢 " + t("online") : "🔴 " + t("offline")) +
        "</span></div>" +
        '<div class="note">📞 <a href="tel:' + esc(d.phone) + '">' + esc(d.phone) + "</a>" +
        (d.lastSeenAt ? " · " + esc(t("lastActive")) + ": " + esc(BH.fmtTime(d.lastSeenAt)) : "") + "</div>" +
        '<div class="stats" style="margin-top:10px">' +
        '<div class="stat"><b>' + (st.takenToday || 0) + "</b><span>" + esc(t("ordersTaken")) +
        " · " + esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " + (st.takenTotal || 0) + "</small></div>" +
        '<div class="stat"><b>' + (st.deliveriesToday || 0) + "</b><span>" + esc(t("ordersDelivered")) +
        " · " + esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " + (st.deliveriesTotal || 0) + "</small></div>" +
        '<div class="stat"><b>' + (st.cancelledToday || 0) + "</b><span>" + esc(t("ordersCancelled")) +
        " · " + esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " + (st.cancelledTotal || 0) +
        " (" + esc(t("cancelledByRider")) + ": " + (st.cancelledByRiderTotal || 0) + ")</small></div>" +
        '<div class="stat"><b>' + (st.deliveriesToday || 0) + "</b><span>" + esc(t("myDeliveries")) +
        " · " + esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " + (st.deliveriesTotal || 0) + "</small></div>" +
        '<div class="stat"><b>' + BH.inr(st.cashToday || 0) + "</b><span>" + esc(t("cashCollected")) +
        " · " + esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " + BH.inr(st.cashTotal || 0) + "</small></div>" +
        '<div class="stat"><b>' + BH.inr(st.deliveryToday || 0) + "</b><span>" + esc(t("deliveryCollected")) +
        " · " + esc(t("todayWord")) + "</span><small>" + esc(t("totalWord")) + ": " + BH.inr(st.deliveryTotal || 0) + "</small></div></div>" +
        '<div class="actions">' +
        '<button class="btn ghost" data-edit-driver="' + d.id + '">' + esc(t("edit")) + "</button>" +
        '<button class="btn ghost" data-reset-pin="' + d.id + '">🔐 ' + esc(t("newPin")) + "</button>" +
        '<button class="btn ghost" data-change-pin="' + d.id + '">✏️ ' + esc(t("changePin")) + "</button>" +
        (d.isActive
          ? '<button class="btn danger" data-deactivate-driver="' + d.id + '">' + esc(t("deactivate")) + "</button>"
          : '<button class="btn" data-activate-driver="' + d.id + '">' + esc(t("activate")) + "</button>") +
        '<button class="btn danger" data-del-driver="' + d.id + '">' + esc(t("delete")) + "</button>" +
        "</div></div>";
    }).join("");
  }

  function settingsHtml() {
    var s = state.settings;
    return '<div class="card"><h3 style="margin-top:0">⚙️ ' + esc(t("settings")) + "</h3>" +
      '<div class="switch-row"><span><b>' + esc(t("deliveryOn")) + '</b></span><input type="checkbox" id="setOn"' + (s.deliveryOn ? " checked" : "") + "></div>" +
      '<div class="form-grid"><div><label>' + esc(t("deliveryStart")) + " (" + esc(BH.fmtClock(s.deliveryStart)) + ')</label><input id="setStart" type="time" value="' + esc(s.deliveryStart) + '"></div>' +
      "<div><label>" + esc(t("deliveryEnd")) + " (" + esc(BH.fmtClock(s.deliveryEnd)) + ')</label><input id="setEnd" type="time" value="' + esc(s.deliveryEnd) + '"></div>' +
      "<div><label>" + esc(t("perKmCharge")) + '</label><input id="setPerKm" type="number" min="0" max="1000" step="any" inputmode="decimal" placeholder="5 / 10" value="' + esc(s.perKm) + '"></div>' +
      "<div><label>" + esc(t("minimumCharge")) + '</label><input id="setMin" type="number" min="0" max="10000" step="any" inputmode="decimal" value="' + esc(s.minCharge) + '"></div></div>' +
      '<p class="note">' + esc(t("perKmNote")) + "</p>" +
      "<label>" + esc(t("shopPhone")) + '</label><input id="setPhone" value="' + esc(s.phone) + '">' +
      "<label>" + esc(t("upiIdSet")) + '</label><input id="setUpi" value="' + esc(s.upiId) + '">' +
      "<label>" + esc(t("upiQr")) + "</label>" +
      (s.upiQrUrl && !state.removeQr
        ? '<img class="thumb" src="' + esc(s.upiQrUrl) + '" alt=""><br>' +
          '<button class="btn danger" type="button" id="removeQrBtn">🗑 ' + esc(t("removeQr")) + "</button>"
        : "") +
      (state.removeQr ? '<p class="note">⚠️ ' + esc(t("qrRemovedNote")) + "</p>" : "") +
      '<input type="file" id="setQr" accept="image/*">' +
      "<h3 style='margin:22px 0 4px'>🖼️ " + esc(t("logos")) + '</h3><p class="note">' + esc(t("logoNote")) + "</p>" +
      "<label>" + esc(t("customerLogo")) + "</label>" +
      '<div class="logo-preview">' + (s.customerLogoUrl
        ? '<img src="' + esc(s.customerLogoUrl) + '" alt="">' : "<span>B</span>") + "</div>" +
      '<input type="file" id="setCustLogo" accept="image/*">' +
      "<label>" + esc(t("adminLogo")) + "</label>" +
      '<div class="logo-preview">' + (s.adminLogoUrl
        ? '<img src="' + esc(s.adminLogoUrl) + '" alt="">' : "<span>B</span>") + "</div>" +
      '<input type="file" id="setAdminLogo" accept="image/*">' +
      "<h3 style='margin:22px 0 4px'>🔔 " + esc(t("ringSound")) + '</h3><p class="note">' + esc(t("ringSoundNote")) + "</p>" +
      ["classic","bell","siren","chime"].map(function (id) {
        return '<div class="radio-card" style="display:flex;align-items:center;gap:10px">' +
          '<input type="radio" name="ringSound" value="' + id + '"' +
          (ring.getSound() === id ? " checked" : "") + ' style="width:auto">' +
          '<span style="flex:1"><b>' + esc(t("sound_" + id)) + "</b></span>" +
          '<button class="btn ghost" type="button" data-preview-sound="' + id + '">▶ ' +
          esc(t("preview")) + "</button></div>";
      }).join("") +
      '<div id="permSettingsBox"></div>' +
      '<button class="btn block" id="saveSettingsBtn">💾 ' + esc(t("save")) + "</button></div>";
  }

  function render(preserveScroll) {
    var keepY = preserveScroll ? window.scrollY : null;
    renderChrome();
    $("logoutBtn").hidden = false;
    var body = isDriver() ? driverHeaderHtml() + ordersHtml()
      : state.tab === "orders" ? liveHtml() + statsHtml() + ordersHtml()
      : state.tab === "stores" ? storesHtml()
      : state.tab === "products" ? productsHtml()
      : state.tab === "sections" ? sectionsHtml()
      : state.tab === "drivers" ? driversHtml() : settingsHtml();
    $("app").innerHTML = soundBannerHtml() + tabsHtml() + body;
    bind();
    if (keepY != null) window.scrollTo(0, keepY);
  }

  async function fillPermSettings() {
    var box = $("permSettingsBox");
    if (!box) return;
    var permRole = isDriver() ? "driver" : "admin";
    box.innerHTML = await BH.Permissions.settingsHtml(permRole);
    BH.Permissions.bindSettings(box, permRole, function (loc) {
      try { localStorage.setItem("bh_admin_loc", JSON.stringify(loc)); } catch (e) {}
      toast("✅ " + t("locationSet"));
    }, fillPermSettings);
  }
  function bind() {
    fillPermSettings();
    var snd = $("enableSoundBtn");
    if (snd) snd.onclick = async function () {
      var ok = await ring.unlock();
      try { localStorage.setItem("bh_sound", "1"); } catch (e) {}
      toast(ok ? "🔊 " + t("newOrder") : "🔇");
      render();
    };
    document.querySelectorAll('input[name="ringSound"]').forEach(function (r) {
      r.onchange = function () {
        ring.setSound(r.value);
        try { localStorage.setItem("bh_ring_sound", r.value); } catch (e) {}
        toast("🔔 " + t("soundSaved") + ": " + t("sound_" + r.value));
      };
    });
    document.querySelectorAll("[data-preview-sound]").forEach(function (b) {
      b.onclick = async function () {
        ring.setSound(b.dataset.previewSound);
        try { localStorage.setItem("bh_ring_sound", b.dataset.previewSound); } catch (e) {}
        var radio = document.querySelector('input[name="ringSound"][value="' + b.dataset.previewSound + '"]');
        if (radio) radio.checked = true;
        try { localStorage.setItem("bh_sound", "1"); } catch (e) {}
        if (ring.isPreviewing() === b.dataset.previewSound) { ring.stopPreview(); return; }
        await ring.preview(b.dataset.previewSound);
      };
    });
    document.querySelectorAll("[data-tab]").forEach(function (b) {
      b.onclick = function () { navigate({ tab: b.dataset.tab }); };
    });
    document.querySelectorAll("[data-extra-for]").forEach(function (input) {
      input.oninput = function () {
        var extra = Math.max(0, Math.min(10000, Math.round(Number(input.value) || 0)));
        var el = $("extraTotal-" + input.dataset.extraFor);
        if (el) el.textContent = BH.inr(Number(input.dataset.baseTotal) + extra);
      };
    });
    document.querySelectorAll("[data-advance]").forEach(function (b) {
      b.onclick = async function () {
        ring.stop("accepted"); // Accept silences the ringtone immediately
        var patch = { status: b.dataset.status };
        if (b.dataset.status === "accepted") {
          var extraInput = $("extra-" + b.dataset.advance);
          if (extraInput && extraInput.value !== "") {
            var extra = Number(extraInput.value);
            if (!isFinite(extra) || extra < 0 || extra > 10000) { toast("Error: " + t("extraCharge")); return; }
            patch.extraCharge = Math.round(extra);
          }
          var assignSel = $("assign-" + b.dataset.advance);
          if (assignSel && assignSel.value) patch.driverId = assignSel.value;
        }
        b.disabled = true;
        try {
          await BH.DB.updateOrder(b.dataset.advance, patch);
          await loadAll(); render(); toast(t("saved"));
        } catch (e) {
          toast(e.message); b.disabled = false;
          loadAll().then(function () { render(true); }).catch(function () {});
        }
      };
    });
    document.querySelectorAll("[data-cancel]").forEach(function (b) {
      b.onclick = async function () {
        ring.stop("declined"); // Decline/cancel silences the ringtone immediately
        var reason = $("reason-" + b.dataset.cancel).value;
        await BH.DB.updateOrder(b.dataset.cancel, { status: "cancelled", cancelReason: reason });
        await loadAll(); render(); toast(t("saved"));
      };
    });
    var addStore = $("addStoreBtn");
    if (addStore) addStore.onclick = function () { navigate({ tab: "stores", edit: "store", editId: "new" }); };
    var addProduct = $("addProductBtn");
    if (addProduct) addProduct.onclick = function () { navigate({ tab: "products", edit: "product", editId: "new" }); };
    document.querySelectorAll("[data-edit-store]").forEach(function (b) {
      b.onclick = function () { navigate({ tab: "stores", edit: "store", editId: b.dataset.editStore }); };
    });
    document.querySelectorAll("[data-edit-product]").forEach(function (b) {
      b.onclick = function () { navigate({ tab: "products", edit: "product", editId: b.dataset.editProduct }); };
    });
    document.querySelectorAll("[data-del-store]").forEach(function (b) {
      b.onclick = async function () {
        if (!confirm(t("confirmDelete"))) return;
        await BH.DB.deleteStore(b.dataset.delStore); await loadAll(); render(); toast(t("saved"));
      };
    });
    document.querySelectorAll("[data-del-product]").forEach(function (b) {
      b.onclick = async function () {
        if (!confirm(t("confirmDelete"))) return;
        await BH.DB.deleteProduct(b.dataset.delProduct); await loadAll(); render(); toast(t("saved"));
      };
    });
    var addSection = $("addSectionBtn");
    if (addSection) addSection.onclick = function () { navigate({ tab: "sections", edit: "section", editId: "new" }); };
    document.querySelectorAll("[data-edit-section]").forEach(function (b) {
      b.onclick = function () { navigate({ tab: "sections", edit: "section", editId: b.dataset.editSection }); };
    });
    document.querySelectorAll("[data-del-section]").forEach(function (b) {
      b.onclick = async function () {
        if (!confirm(t("confirmDeleteSection"))) return;
        try {
          await BH.DB.deleteCategory(b.dataset.delSection);
          await loadAll(); render(); toast(t("sectionRemoved"));
        } catch (e) { toast("Error: " + e.message); }
      };
    });
    document.querySelectorAll("[data-move-section]").forEach(function (b) {
      b.onclick = async function () {
        var secs = BH.sortSections(state.categories);
        var i = secs.findIndex(function (x) { return x.id === b.dataset.moveSection; });
        var j = i + Number(b.dataset.dir);
        if (i < 0 || j < 0 || j >= secs.length) return;
        if (secs[i].id === "dryfruits" || secs[j].id === "dryfruits") return; // Dry Fruits stays last
        var tmp = secs[i]; secs[i] = secs[j]; secs[j] = tmp;
        try {
          state.categories = await BH.DB.reorderCategories(secs.map(function (x) { return x.id; }));
          render(true); toast(t("saved"));
        } catch (e) { toast("Error: " + e.message); }
      };
    });
    var saveSection = $("saveSectionBtn");
    if (saveSection) {
      $("cancelSectionBtn").onclick = goBack;
      saveSection.onclick = async function () {
        var name = $("secName").value.trim();
        if (!name) { toast(t("sectionName")); return; }
        saveSection.disabled = true;
        try {
          await BH.DB.saveCategory({
            id: state.editSection && state.editSection.id ? state.editSection.id : null,
            name: name, nameBn: $("secNameBn").value.trim(),
            visible: $("secVisible").checked,
          });
          await loadAll(); navigate({ tab: "sections" }, true); toast(t("sectionSaved"));
        } catch (e) { toast("Error: " + e.message); saveSection.disabled = false; }
      };
    }
    var saveStore = $("saveStoreBtn");
    var storeLocBtn = $("storeLocBtn");
    if (storeLocBtn) storeLocBtn.onclick = function () {
      storeLocBtn.disabled = true; storeLocBtn.textContent = "📍 " + t("locating");
      BH.getCurrentLocation().then(function (loc) {
        $("sLat").value = loc.lat.toFixed(6);
        $("sLng").value = loc.lng.toFixed(6);
        storeLocBtn.disabled = false;
        storeLocBtn.textContent = "✅ " + t("locationSet") + " (" +
          loc.lat.toFixed(6) + ", " + loc.lng.toFixed(6) + ")" +
          (loc.accuracy ? " · " + t("accuracy") + " ±" + Math.round(loc.accuracy) + "m" : "");
      }).catch(function (err) {
        storeLocBtn.disabled = false;
        storeLocBtn.textContent = "📍 " + t("storeUseLocation");
        toast(err && err.code === 1 ? t("locationDenied") : t("locationUnavailable"));
      });
    };
    if (saveStore) {
      $("cancelStoreBtn").onclick = goBack;
      saveStore.onclick = async function () {
        saveStore.disabled = true;
        try {
          var s = Object.assign({}, state.editStore, {
            name: $("sName").value.trim(), nameBn: $("sNameBn").value.trim(),
            opens: $("sOpens").value, closes: $("sCloses").value,
            lat: $("sLat").value === "" ? null : Number($("sLat").value),
            lng: $("sLng").value === "" ? null : Number($("sLng").value),
            isOpen: $("sOpen").checked,
          });
          s.photoUrl = await readPhoto("sPhoto", s.photoUrl, { compress: true }); // upload -> URL, then row save
          if (!s.id && BH.DB.mode === "demo") s.id = BH.uid();
          await BH.DB.saveStore(s);                            // auto-save to database
          await loadAll(); navigate({ tab: "stores" }, true); toast(t("saved"));
        } catch (e) { toast("Error: " + e.message); saveStore.disabled = false; }
      };
    }
    var saveProduct = $("saveProductBtn");
    if (saveProduct) {
      $("cancelProductBtn").onclick = goBack;
      saveProduct.onclick = async function () {
        saveProduct.disabled = true;
        try {
          var p = Object.assign({}, state.editProduct, {
            storeId: $("pStore").value, name: $("pName").value.trim(), nameBn: $("pNameBn").value.trim(),
            price: Number($("pPrice").value) || 0, unit: $("pUnit").value.trim(),
            category: $("pCat").value, available: $("pAvail").checked,
          });
          p.photoUrl = await readPhoto("pPhoto", p.photoUrl, { compress: true });
          if (!p.id && BH.DB.mode === "demo") p.id = BH.uid();
          await BH.DB.saveProduct(p);
          await loadAll(); navigate({ tab: "products" }, true); toast(t("saved"));
        } catch (e) { toast("Error: " + e.message); saveProduct.disabled = false; }
      };
    }
    var onlineToggle = $("onlineToggleBtn");
    if (onlineToggle) onlineToggle.onclick = async function () {
      onlineToggle.disabled = true;
      try {
        var res = await BH.DB.setDriverOnline(!(state.driver && state.driver.isOnline));
        if (res.driver) state.driver = res.driver;
        if (state.driver && !state.driver.isOnline) ring.stop("offline");
        await loadAll(); render();
        toast(state.driver && state.driver.isOnline ? "🟢 " + t("online") : "🔴 " + t("offline"));
      } catch (e) { toast("Error: " + e.message); onlineToggle.disabled = false; }
    };
    var addDriver = $("addDriverBtn");
    if (addDriver) addDriver.onclick = function () { navigate({ tab: "drivers", edit: "driver", editId: "new" }); };
    document.querySelectorAll("[data-edit-driver]").forEach(function (b) {
      b.onclick = function () { navigate({ tab: "drivers", edit: "driver", editId: b.dataset.editDriver }); };
    });
    document.querySelectorAll("[data-reset-pin]").forEach(function (b) {
      b.onclick = async function () {
        if (!confirm(t("resetPinConfirm"))) return;
        try {
          var res = await BH.DB.resetDriverPin(b.dataset.resetPin);
          state.pinReveal = { name: res.driver.name, pin: res.pin };
          await loadAll(); render();
        } catch (e) { toast("Error: " + e.message); }
      };
    });
    document.querySelectorAll("[data-change-pin]").forEach(function (b) {
      b.onclick = async function () {
        var pin = prompt(t("enterNewPin"));
        if (pin == null) return;
        pin = pin.trim();
        if (!/^\d{4}$/.test(pin)) { toast("PIN must be exactly 4 digits"); return; }
        try {
          var res = await BH.DB.changeDriverPin(b.dataset.changePin, pin);
          state.pinReveal = { name: res.driver.name, pin: res.pin };
          await loadAll(); render(); toast(t("pinChanged"));
        } catch (e) { toast(e.message); }
      };
    });
    document.querySelectorAll("[data-deactivate-driver]").forEach(function (b) {
      b.onclick = async function () {
        try { await BH.DB.updateDriver(b.dataset.deactivateDriver, { isActive: false });
          await loadAll(); render(); toast(t("saved")); }
        catch (e) { toast("Error: " + e.message); }
      };
    });
    document.querySelectorAll("[data-activate-driver]").forEach(function (b) {
      b.onclick = async function () {
        try { await BH.DB.updateDriver(b.dataset.activateDriver, { isActive: true });
          await loadAll(); render(); toast(t("saved")); }
        catch (e) { toast("Error: " + e.message); }
      };
    });
    document.querySelectorAll("[data-del-driver]").forEach(function (b) {
      b.onclick = async function () {
        if (!confirm(t("confirmDelete"))) return;
        try { await BH.DB.deleteDriver(b.dataset.delDriver);
          await loadAll(); render(); toast(t("saved")); }
        catch (e) { toast(e.message); }
      };
    });
    var copyPin = $("copyPinBtn");
    if (copyPin) copyPin.onclick = async function () {
      try { await navigator.clipboard.writeText(state.pinReveal.pin); toast(t("pinCopied")); }
      catch (e) { toast(state.pinReveal.pin); }
    };
    var closePin = $("closePinBtn");
    if (closePin) closePin.onclick = function () { state.pinReveal = null; render(); };
    var saveDriver = $("saveDriverBtn");
    if (saveDriver) {
      $("cancelDriverBtn").onclick = goBack;
      saveDriver.onclick = async function () {
        var name = $("dName").value.trim(), phone = $("dPhone").value.trim();
        if (!name || !phone) { toast(t("fillAll")); return; }
        saveDriver.disabled = true;
        try {
          if (state.editDriver && state.editDriver.id) {
            await BH.DB.updateDriver(state.editDriver.id, { name: name, phone: phone });
            toast(t("driverSaved"));
          } else {
            var res = await BH.DB.createDriver(name, phone);
            state.pinReveal = { name: res.driver.name, pin: res.pin };
            toast(t("driverSaved"));
          }
          await loadAll(); navigate({ tab: "drivers" }, true);
        } catch (e) { toast("Error: " + e.message); saveDriver.disabled = false; }
      };
    }
    var removeQrBtn = $("removeQrBtn");
    if (removeQrBtn) removeQrBtn.onclick = function () { state.removeQr = true; render(); };
    var saveSettings = $("saveSettingsBtn");
    if (saveSettings) saveSettings.onclick = async function () {
      saveSettings.disabled = true;
      try {
        var perKmVal = Number($("setPerKm").value), minVal = Number($("setMin").value);
        if ($("setPerKm").value === "" || !isFinite(perKmVal) || perKmVal < 0 || perKmVal > 1000 ||
            $("setMin").value === "" || !isFinite(minVal) || minVal < 0 || minVal > 10000) {
          toast("Error: " + t("perKmCharge")); saveSettings.disabled = false; return;
        }
        var s = Object.assign({}, state.settings, {
          deliveryOn: $("setOn").checked, deliveryStart: $("setStart").value, deliveryEnd: $("setEnd").value,
          perKm: perKmVal, minCharge: minVal,
          phone: $("setPhone").value.trim(), upiId: $("setUpi").value.trim(),
        });
        s.upiQrUrl = state.removeQr && !($("setQr") && $("setQr").files && $("setQr").files[0])
          ? "" : await readPhoto("setQr", state.removeQr ? "" : s.upiQrUrl);
        s.customerLogoUrl = await readPhoto("setCustLogo", s.customerLogoUrl);
        s.adminLogoUrl = await readPhoto("setAdminLogo", s.adminLogoUrl);
        state.settings = await BH.DB.saveSettings(s);
        state.removeQr = false;
        await loadAll(); render(); toast(t("saved"));
      } catch (e) { toast("Error: " + e.message); saveSettings.disabled = false; }
    };
  }

  async function init() {
    BH.setLang(BH.getLang());
    renderChrome();
    $("langSelect").onchange = async function () {
      BH.setLang(this.value);
      if (state.loggedIn) render(true); else renderLogin();
      renderChrome();
    };
    $("logoutBtn").onclick = async function () {
      ring.stop("logout");
      await BH.DB.adminLogout();
      state.loggedIn = false; state.role = null; state.driver = null;
      state.knownOrderIds = null; state.pinReveal = null;
      navigate({ tab: "orders" }, true);
    };
    window.addEventListener("popstate", function (e) {
      if (e.state && e.state.bhPerm) return; // permission sheet layer (core.js)
      var n = e.state && e.state.bhAdminNav;
      navDepth = e.state && typeof e.state.depth === "number" ? e.state.depth : 0;
      applyNav(n || { tab: "orders", edit: null, editId: null });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && (state.editStore || state.editProduct || state.editDriver)) goBack();
    });
    await BH.DB.init();
    state.settings = await BH.DB.getSettings().catch(function () { return null; });
    renderChrome();
    var status0 = await BH.DB.adminStatus().catch(function () { return { loggedIn: false }; });
    state.loggedIn = !!status0.loggedIn;
    state.role = status0.role || null;
    state.driver = status0.driver || null;
    if (state.loggedIn) await loadAll();
    setupHistory();
    if (state.loggedIn) { if (currentNav.tab === "orders") render(); }
    else renderLogin();
    BH.DB.subscribe(async function () {
      if (await BH.DB.isAdmin()) {
        await loadAll();
        if (!state.editStore && !state.editProduct && !state.editDriver) render();
      }
    });
    if ("serviceWorker" in navigator) {
      try { await navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin/" }); } catch (e) {}
    }
    if (state.loggedIn) {
      var pushRole0 = isDriver() ? "driver" : "admin";
      if (BH.Permissions.notifState() === "granted") BH.Permissions.subscribePush(pushRole0);
      BH.Permissions.maybeOnboard(pushRole0, function (loc) {
        try { localStorage.setItem("bh_admin_loc", JSON.stringify(loc)); } catch (e) {}
      });
    }
    document.addEventListener("click", function () {
      try { if (localStorage.getItem("bh_sound") === "1" && !ring.isUnlocked()) ring.unlock(); } catch (e) {}
    });
    setInterval(async function () {
      if (!(await BH.DB.isAdmin())) return;
      if (!isDriver()) refreshLive();
      var orders = await BH.DB.listOrders().catch(function () { return null; });
      if (!orders) return;
      var before = state.orders.map(function (o) { return o.id + o.status; }).join(",");
      state.orders = orders;
      if (isDriver()) {
        var me = await BH.DB.driverMe().catch(function () { return null; });
        if (me && me.driver) state.driver = me.driver;
      }
      noteNewOrders(orders); // ring starts within ~5s of the order arriving
      var after = orders.map(function (o) { return o.id + o.status; }).join(",");
      if (before !== after && !state.editStore && !state.editProduct && !state.editDriver &&
          (isDriver() || state.tab === "orders")) render(true);
    }, 5000);
  }
  init().catch(function (err) { toast("Error: " + err.message); });
})();
