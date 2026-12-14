/* BazarHub core: i18n, seed data, data layer (Cloudflare Worker API / local demo).
   Admin edits save automatically: every save writes straight to D1, photo
   uploads go to KV and the returned URL is written into the row. */
(function () {
  "use strict";
  var root = typeof window !== "undefined" ? window : globalThis;

  /* ---------------- i18n (English default, Bengali option) ---------------- */
  var STR = {
    en: {
      tagline: "Fresh. Fast. Reliable.", callUs: "Call us", language: "Language",
      deliveryOpen: "Delivery is available now", deliveryClosed: "Delivery is currently unavailable",
      deliveryHours: "Delivery hours", stores: "Tie-up Stores", open: "Open", closed: "Closed",
      searchPh: "Search fish, chicken, momos…", all: "All", add: "Add", added: "Added",
      unavailable: "Unavailable", storeClosed: "Store closed", cart: "Cart", yourCart: "Your cart", home: "Home", ordersTab: "Orders",
      cartEmpty: "Your cart is empty. Add something tasty!", items: "Items", deliveryCharge: "Delivery charge",
      total: "Total", checkout: "Checkout", placeOrder: "Place order", yourName: "Your name",
      phone: "Mobile number", address: "Delivery address", addressPh: "House, road, landmark…",
      saveAddress: "Save this address for next time", useLocation: "Use my current location",
      locationSet: "Location set", locationFailed: "Could not get location. You can still order.",
      locating: "Getting your location…", updateLocation: "Update my current location",
      clearLocation: "Remove location", checkOnMap: "Check on Google Maps", accuracy: "accuracy",
      savedLocationNote: "Saved location — if you are somewhere else now, tap Update.",
      locationDenied: "Location permission is off — type your address, you can still order.",
      locationUnavailable: "Couldn't get location — type your address, you can still order.",
      storeUseLocation: "Use my current location for this store",
      ringSound: "New-order ringtone", ringSoundNote: "Pick a loud sound for new orders. It rings for about 30 seconds and stops when you Accept or Decline. Saved on this phone.",
      preview: "Preview", soundSaved: "Ringtone saved",
      sound_classic: "Classic Ring", sound_bell: "Loud Bell", sound_siren: "Siren Alert", sound_chime: "Happy Chime",
      distance: "Distance", km: "km", payment: "Payment", upi: "UPI (pay now)", cod: "Cash on delivery",
      payUpiApp: "Pay with UPI app", upiId: "UPI ID", scanQr: "Scan to pay",
      orderPlaced: "Order placed!", orderCode: "Your order code", orderTime: "Order time",
      trackOrder: "Track order", trackPh: "Enter order code", track: "Track",
      status_new: "Order received", status_accepted: "Accepted", status_collected: "Collected from store",
      status_out_for_delivery: "Out for delivery", status_delivered: "Delivered", status_cancelled: "Cancelled",
      cancelReason: "Reason", reason_store_closed: "Store closed", reason_product_unavailable: "Product unavailable",
      reason_other: "Other", demoMode: "Demo mode — data saved in this browser only",
      deliveryOffNote: "Ordering is paused right now. Please call us or try during delivery hours.",
      noResults: "Nothing found. Try another search.", perKm: "per km", minCharge: "minimum",
      chargeNote: "Delivery charge depends on distance from the store.",
      chargeNoLoc: "Set your location for exact charge; minimum charge applied for now.",
      fillAll: "Please fill name, mobile number and address.", invalidPhone: "Enter a valid 10-digit mobile number.",
      admin: "Admin", adminLogin: "Admin login", email: "Email", password: "Password", login: "Login",
      logout: "Logout", demoPin: "Demo mode PIN", orders: "Orders", products: "Products", settings: "Settings",
      accept: "Accept", collected: "Collected", outForDelivery: "Out for delivery", delivered: "Delivered",
      cancel: "Cancel order", save: "Save", saved: "Saved ✓", delete: "Delete", edit: "Edit", addStore: "Add store",
      addProduct: "Add product", storeName: "Store name", nameBn: "Name (Bengali, optional)", photo: "Photo",
      hoursOpen: "Opens", hoursClose: "Closes", latitude: "Latitude", longitude: "Longitude",
      isOpen: "Open now (manual switch)", price: "Price (₹)", unit: "Unit (e.g. plate, 500g)",
      category: "Category", available: "Available", store: "Store", deliveryOn: "Delivery ON/OFF",
      deliveryStart: "Delivery starts", deliveryEnd: "Delivery ends", perKmCharge: "Charge per km (₹)",
      minimumCharge: "Minimum charge (₹)", shopPhone: "Call number (shown to customers)",
      upiIdSet: "UPI ID (for UPI payment)", upiQr: "UPI QR image", todayOrders: "Today's orders",
      todaySales: "Today's sales", newOrder: "New order!", noOrders: "No orders yet.",
      confirmDelete: "Delete this? This cannot be undone.", uploading: "Uploading…",
      cat_fish: "Fish & Dry Fish", cat_chicken: "Chicken", cat_snacks: "Snacks", cat_momos: "Momos",
      cat_sweets: "Sweets & Dahi", cat_grocery: "Grocery", cat_other: "Other", cat_dryfruits: "Dry Fruits",
      sections: "Sections", addSection: "Add section", sectionName: "Section name (English)",
      sectionNote: "Sections are the groups customers see on the home screen (Fish, Chicken, Dry Fruits…). Add, rename, hide, reorder or remove sections here — the customer app updates automatically. Removing a section never deletes its products; they move to Other. Dry Fruits always stays last.",
      sectionVisible: "Show on customer app", sectionHidden: "Hidden", sectionShown: "Shown",
      moveUp: "Move up", moveDown: "Move down", dryFruitsLast: "Dry Fruits always stays last",
      confirmDeleteSection: "Remove this section? Its products will NOT be deleted — they will move to Other.",
      sectionSaved: "Section saved ✓", sectionRemoved: "Section removed ✓ Products moved to Other.",
      customer: "Customer", paymentMethod: "Payment", viewMap: "Open in Maps", refresh: "Refresh",
      viewMenu: "View menu", storeMenu: "Menu", backToStores: "Back to stores",
      noStoreProducts: "No products in this store yet.",
      extraCharge: "Extra delivery charge",
      extraChargeNote: "Optional: add an extra amount for this delivery (based on the customer's address/distance) before accepting. Leave blank for no extra charge.",
      extraChargePh: "Extra amount ₹ (optional)", newTotal: "New total",
      perKmNote: "Type the per-km price yourself, e.g. 5 or 10. It applies to new orders after saving.",
      autoSaveNote: "Everything you save here updates the customer app automatically.",
      wrongLogin: "Wrong email/PIN or password.", loading: "Loading…", qty: "Qty",
      installApp: "Install app", orderAgain: "Order more", back: "Back",
      ordersReceived: "Orders received", paymentsReceived: "Payments received",
      deliveryCollected: "Delivery charges collected", todayWord: "Today", totalWord: "Total",
      liveNow: "Live now", liveUsers: "customers online now",
      downloadApp: "Download App", downloadAppNote: "Get the BazarHub app on your phone for faster ordering and order alerts.",
      removeQr: "Remove QR code", qrRemovedNote: "QR code will be removed when you Save. To remove the UPI ID too, clear the UPI ID box and Save.",
      setPin: "Create your admin PIN (4-8 digits). Remember it — you will use it to log in.",
      enterPin: "Enter admin PIN",
      myOrders: "My Orders", previousOrders: "Your previous orders",
      myOrdersEmpty: "No orders yet. Orders you place will appear here automatically with live status — no order code to remember. Login with your mobile number to see them on any phone.",
      addOrderByCode: "Ordered on another phone? Add it with your order code:",
      addOrder: "Add order", orderNotFound: "Order not found. Check the code and try again.",
      orderAdded: "Order added to My Orders ✓", viewMyOrders: "View My Orders",
      currentStatus: "Current status", removeOrder: "Remove", reorder: "Order again",
      stepPlaced: "Placed", stepAccepted: "Accepted", stepCollected: "Collected",
      stepOut: "Out for delivery", stepDelivered: "Delivered",
      customerLogo: "Customer app logo (BazarHub)", adminLogo: "Admin app logo (BazarHub Admin)",
      logoNote: "Upload a square logo. It changes inside both apps right after saving, and becomes the install icon for new installs. Phones that already installed the app may need to reinstall to change the home-screen icon.",
      logos: "App logos",
      profile: "Profile", loginTitle: "Login to BazarHub",
      loginNote: "Just your name and mobile number — no password, no OTP hassle. You will stay logged in on this phone and see all your orders in My Orders.",
      loginBtn: "Login", loggedInAs: "Logged in as", editProfile: "Edit profile",
      saveProfile: "Save profile", loginToOrder: "Login to place your order",
      loginFirst: "Please login with your name and mobile number first.",
      welcomeBack: "Welcome", profileSaved: "Profile saved ✓", loggedOut: "Logged out",
      ordersOnAccount: "Orders on your account",
      permTitle: "Allow notifications & location",
      permNote: "So you never miss an order update and delivery reaches your exact spot. You can change this anytime in phone settings.",
      permAdminNote: "So every new order alerts you instantly with the ringtone, even when the app is closed.",
      permNotif: "🔔 Notifications", permNotifWhy: "Order updates on your phone, even when the app is closed.",
      permNotifAdminWhy: "Instant alert for every new order, even when the app is closed.",
      permLoc: "📍 Current location", permLocWhy: "Exact delivery spot and correct delivery charge.",
      permLocAdminWhy: "Set each store's exact location for correct distance charge.",
      permAllow: "Allow", permAllowed: "Allowed ✓", permSkip: "Skip for now", permDone: "Done",
      permDeniedHelp: "Permission is off. Open phone Settings → Apps → BazarHub → Permissions and Allow it, then come back.",
      permSettings: "Notifications & location",
      notifOn: "Notifications are ON ✓", notifOff: "Notifications are OFF",
      locOn: "Location permission is ON ✓", locOff: "Location permission is OFF",
      enableNotif: "🔔 Allow notifications", enableLoc: "📍 Allow current location",
      notifTestTitle: "BazarHub notifications ON ✓",
      notifTestBody: "You will get order updates here.",
      notifUnsupported: "Notifications are not supported on this browser. Install the app from Chrome for alerts.",
      drivers: "Riders", addDriver: "Add rider", driverName: "Rider name",
      driverPhone: "Rider mobile number", editDriver: "Edit rider",
      driverNote: "Add each rider's name and mobile number. A PIN is created automatically — give the rider this admin link and his PIN. He logs in with the PIN and can accept orders. Riders cannot change settings, stores, products or prices.",
      pinCreated: "Rider PIN created", pinOnceNote: "Give this PIN to the rider now. For safety it will not be shown again — if he forgets, tap New PIN.",
      copyPin: "Copy PIN", pinCopied: "PIN copied ✓", newPin: "New PIN",
      resetPinConfirm: "Create a new PIN? The old PIN will stop working.",
      deactivate: "Deactivate", activate: "Activate", driverActive: "Active", driverInactive: "Deactivated",
      online: "Online", offline: "Offline", goOnline: "Go online", goOffline: "Go offline",
      onlineNote: "Online: new orders ring and notify you. Offline: no alerts, and you cannot accept new orders (finish your current delivery first).",
      offlineCannotAccept: "You are offline. Go online to accept this order.",
      loggedInAsDriver: "Logged in as rider", deliveryBy: "Delivery by", callDriver: "Call rider",
      assignDriver: "Assign rider (optional)", assignSelf: "No rider — I will deliver",
      myDeliveries: "My deliveries", cashToHand: "Cash to hand over",
      deliveriesWord: "deliveries", lastActive: "Last active",
      riderLoginNote: "Main admin and riders both log in here with their own PIN.",
      driverStatsNote: "Today / Total deliveries, cash collected and delivery charges.",
      cashCollected: "Cash collected", noDrivers: "No riders yet. Add your first rider above.",
      driverSaved: "Rider saved ✓", alreadyTaken: "Already taken by", ordersTaken: "Orders taken", ordersDelivered: "Delivered",
      ordersCancelled: "Cancelled", cancelledByRider: "cancelled by rider", changePin: "Change PIN",
      enterNewPin: "Type the new 4-digit PIN for this rider:", pinChanged: "PIN changed ✓ Old PIN stopped working.",
    },
    bn: {
      tagline: "টাটকা। দ্রুত। নির্ভরযোগ্য।", callUs: "কল করুন", language: "ভাষা",
      deliveryOpen: "এখন ডেলিভারি চলছে", deliveryClosed: "এখন ডেলিভারি বন্ধ আছে",
      deliveryHours: "ডেলিভারির সময়", stores: "টাই-আপ স্টোর", open: "খোলা", closed: "বন্ধ",
      searchPh: "মাছ, চিকেন, মোমো খুঁজুন…", all: "সব", add: "যোগ করুন", added: "যোগ হয়েছে",
      unavailable: "পাওয়া যাচ্ছে না", storeClosed: "স্টোর বন্ধ", cart: "কার্ট", yourCart: "আপনার কার্ট", home: "হোম", ordersTab: "অর্ডার",
      cartEmpty: "কার্ট খালি। কিছু খাবার যোগ করুন!", items: "খাবারের দাম", deliveryCharge: "ডেলিভারি চার্জ",
      total: "মোট", checkout: "অর্ডার করুন", placeOrder: "অর্ডার পাঠান", yourName: "আপনার নাম",
      phone: "মোবাইল নম্বর", address: "ডেলিভারির ঠিকানা", addressPh: "বাড়ি, রাস্তা, কাছের চেনা জায়গা…",
      saveAddress: "পরের বারের জন্য ঠিকানা সেভ রাখুন", useLocation: "আমার বর্তমান লোকেশন নিন",
      locationSet: "লোকেশন সেট হয়েছে", locationFailed: "লোকেশন পাওয়া যায়নি। তবু অর্ডার করতে পারবেন।",
      locating: "আপনার লোকেশন নেওয়া হচ্ছে…", updateLocation: "আমার বর্তমান লোকেশন আপডেট করুন",
      clearLocation: "লোকেশন সরান", checkOnMap: "Google Maps-এ দেখুন", accuracy: "নির্ভুলতা",
      savedLocationNote: "সেভ করা লোকেশন — এখন অন্য জায়গায় থাকলে আপডেট করুন।",
      locationDenied: "লোকেশনের অনুমতি বন্ধ — ঠিকানা লিখুন, তবু অর্ডার করা যাবে।",
      locationUnavailable: "লোকেশন পাওয়া যায়নি — ঠিকানা লিখুন, তবু অর্ডার করা যাবে।",
      storeUseLocation: "এই স্টোরের জন্য আমার বর্তমান লোকেশন নিন",
      ringSound: "নতুন অর্ডারের রিংটোন", ringSoundNote: "নতুন অর্ডারের জন্য জোরে একটা সাউন্ড বেছে নিন। প্রায় ৩০ সেকেন্ড বাজবে, Accept বা Decline করলেই থামবে। এই ফোনে সেভ থাকবে।",
      preview: "শুনুন", soundSaved: "রিংটোন সেভ হয়েছে",
      sound_classic: "ক্লাসিক রিং", sound_bell: "জোরে বেল", sound_siren: "সাইরেন অ্যালার্ট", sound_chime: "মিষ্টি চাইম",
      distance: "দূরত্ব", km: "কিমি", payment: "পেমেন্ট", upi: "UPI (এখনই পেমেন্ট)", cod: "ক্যাশ অন ডেলিভারি",
      payUpiApp: "UPI অ্যাপে পেমেন্ট করুন", upiId: "UPI আইডি", scanQr: "স্ক্যান করে পেমেন্ট করুন",
      orderPlaced: "অর্ডার হয়ে গেছে!", orderCode: "আপনার অর্ডার কোড", orderTime: "অর্ডারের সময়",
      trackOrder: "অর্ডার ট্র্যাক করুন", trackPh: "অর্ডার কোড দিন", track: "ট্র্যাক",
      status_new: "অর্ডার পেয়েছি", status_accepted: "অর্ডার নেওয়া হয়েছে", status_collected: "স্টোর থেকে সংগ্রহ করা হয়েছে",
      status_out_for_delivery: "ডেলিভারিতে বেরিয়েছে", status_delivered: "ডেলিভারি হয়ে গেছে", status_cancelled: "বাতিল হয়েছে",
      cancelReason: "কারণ", reason_store_closed: "স্টোর বন্ধ", reason_product_unavailable: "প্রোডাক্ট পাওয়া যাচ্ছে না",
      reason_other: "অন্য কারণ", demoMode: "ডেমো মোড — ডেটা শুধু এই ব্রাউজারেই সেভ হচ্ছে",
      deliveryOffNote: "এখন অর্ডার নেওয়া বন্ধ। কল করুন অথবা ডেলিভারির সময়ে চেষ্টা করুন।",
      noResults: "কিছু পাওয়া যায়নি। অন্য কিছু খুঁজুন।", perKm: "প্রতি কিমি", minCharge: "সর্বনিম্ন",
      chargeNote: "স্টোর থেকে দূরত্ব অনুযায়ী ডেলিভারি চার্জ হয়।",
      chargeNoLoc: "সঠিক চার্জের জন্য লোকেশন দিন; এখন সর্বনিম্ন চার্জ ধরা হয়েছে।",
      fillAll: "নাম, মোবাইল নম্বর আর ঠিকানা দিন।", invalidPhone: "সঠিক ১০ সংখ্যার মোবাইল নম্বর দিন।",
      admin: "অ্যাডমিন", adminLogin: "অ্যাডমিন লগইন", email: "ইমেইল", password: "পাসওয়ার্ড", login: "লগইন",
      logout: "লগআউট", demoPin: "ডেমো মোড PIN", orders: "অর্ডার", products: "প্রোডাক্ট", settings: "সেটিংস",
      accept: "অর্ডার নিন", collected: "সংগ্রহ হয়েছে", outForDelivery: "ডেলিভারিতে বেরিয়েছে", delivered: "ডেলিভারি হয়েছে",
      cancel: "অর্ডার বাতিল", save: "সেভ করুন", saved: "সেভ হয়েছে ✓", delete: "মুছুন", edit: "বদলান", addStore: "স্টোর যোগ করুন",
      addProduct: "প্রোডাক্ট যোগ করুন", storeName: "স্টোরের নাম", nameBn: "নাম (বাংলায়, ঐচ্ছিক)", photo: "ছবি",
      hoursOpen: "খোলে", hoursClose: "বন্ধ হয়", latitude: "ল্যাটিটিউড", longitude: "লংগিটিউড",
      isOpen: "এখন খোলা (ম্যানুয়াল সুইচ)", price: "দাম (₹)", unit: "একক (যেমন প্লেট, ৫০০ গ্রাম)",
      category: "ক্যাটাগরি", available: "পাওয়া যাচ্ছে", store: "স্টোর", deliveryOn: "ডেলিভারি অন/অফ",
      deliveryStart: "ডেলিভারি শুরু", deliveryEnd: "ডেলিভারি শেষ", perKmCharge: "প্রতি কিমি চার্জ (₹)",
      minimumCharge: "সর্বনিম্ন চার্জ (₹)", shopPhone: "কল নম্বর (কাস্টমার দেখবে)",
      upiIdSet: "UPI আইডি (UPI পেমেন্টের জন্য)", upiQr: "UPI QR ছবি", todayOrders: "আজকের অর্ডার",
      todaySales: "আজকের বিক্রি", newOrder: "নতুন অর্ডার!", noOrders: "এখনো কোনো অর্ডার নেই।",
      confirmDelete: "মুছে ফেলবেন? এটা আর ফেরত আসবে না।", uploading: "আপলোড হচ্ছে…",
      cat_fish: "মাছ ও শুঁটকি", cat_chicken: "চিকেন", cat_snacks: "স্ন্যাকস", cat_momos: "মোমো",
      cat_sweets: "মিষ্টি ও দই", cat_grocery: "মুদি বাজার", cat_other: "অন্যান্য", cat_dryfruits: "ড্রাই ফ্রুটস",
      sections: "সেকশন", addSection: "সেকশন যোগ করুন", sectionName: "সেকশনের নাম (ইংরেজিতে)",
      sectionNote: "সেকশন হলো কাস্টমার হোম স্ক্রিনে যে গ্রুপগুলো দেখে (মাছ, চিকেন, ড্রাই ফ্রুটস…)। এখান থেকে সেকশন যোগ, নাম বদল, লুকানো, ওপরে-নিচে সাজানো বা সরানো যাবে — কাস্টমার অ্যাপ নিজে নিজেই আপডেট হয়ে যাবে। সেকশন সরালে প্রোডাক্ট মুছবে না, অন্যান্য-তে চলে যাবে। ড্রাই ফ্রুটস সবসময় সবার শেষে থাকবে।",
      sectionVisible: "কাস্টমার অ্যাপে দেখান", sectionHidden: "লুকানো", sectionShown: "দেখানো হচ্ছে",
      moveUp: "ওপরে নিন", moveDown: "নিচে নিন", dryFruitsLast: "ড্রাই ফ্রুটস সবসময় সবার শেষে থাকবে",
      confirmDeleteSection: "এই সেকশনটা সরাবেন? এর প্রোডাক্ট মুছবে না — অন্যান্য-তে চলে যাবে।",
      sectionSaved: "সেকশন সেভ হয়েছে ✓", sectionRemoved: "সেকশন সরানো হয়েছে ✓ প্রোডাক্ট অন্যান্য-তে গেছে।",
      customer: "কাস্টমার", paymentMethod: "পেমেন্ট", viewMap: "ম্যাপে খুলুন", refresh: "রিফ্রেশ",
      viewMenu: "মেনু দেখুন", storeMenu: "মেনু", backToStores: "স্টোরের তালিকায় ফিরুন",
      noStoreProducts: "এই স্টোরে এখনো কোনো প্রোডাক্ট নেই।",
      extraCharge: "অতিরিক্ত ডেলিভারি চার্জ",
      extraChargeNote: "ঐচ্ছিক: অর্ডার নেওয়ার আগে কাস্টমারের ঠিকানা/দূরত্ব দেখে অতিরিক্ত টাকা যোগ করুন। অতিরিক্ত চার্জ না চাইলে খালি রাখুন।",
      extraChargePh: "অতিরিক্ত টাকা ₹ (ঐচ্ছিক)", newTotal: "নতুন মোট",
      perKmNote: "প্রতি কিমির দাম নিজে লিখুন, যেমন ৫ বা ১০। সেভ করার পর নতুন অর্ডারে এটাই প্রযোজ্য হবে।",
      autoSaveNote: "এখানে যা সেভ করবেন, কাস্টমার অ্যাপে নিজে নিজেই আপডেট হয়ে যাবে।",
      wrongLogin: "ইমেইল/PIN বা পাসওয়ার্ড ভুল।", loading: "লোড হচ্ছে…", qty: "পরিমাণ",
      installApp: "অ্যাপ ইনস্টল করুন", orderAgain: "আরও অর্ডার করুন", back: "ফিরে যান",
      ordersReceived: "অর্ডার এসেছে", paymentsReceived: "পেমেন্ট পেয়েছেন",
      deliveryCollected: "ডেলিভারি চার্জ পেয়েছেন", todayWord: "আজ", totalWord: "মোট",
      liveNow: "এখন লাইভ", liveUsers: "জন কাস্টমার এখন অনলাইনে",
      downloadApp: "অ্যাপ ডাউনলোড করুন", downloadAppNote: "দ্রুত অর্ডার আর অর্ডারের অ্যালার্টের জন্য ফোনে BazarHub অ্যাপটা নিন।",
      removeQr: "QR কোড সরান", qrRemovedNote: "Save করলেই QR কোডটা সরে যাবে। UPI আইডিও সরাতে চাইলে UPI আইডির বাক্সটা খালি করে Save করুন।",
      setPin: "আপনার অ্যাডমিন PIN তৈরি করুন (৪-৮ সংখ্যা)। মনে রাখুন — লগইনে এটাই লাগবে।",
      enterPin: "অ্যাডমিন PIN দিন",
      myOrders: "আমার অর্ডার", previousOrders: "আপনার আগের অর্ডার",
      myOrdersEmpty: "এখনো কোনো অর্ডার নেই। অর্ডার করলেই তা লাইভ অবস্থাসহ নিজে নিজেই এখানে দেখা যাবে — কোড মনে রাখতে হবে না। মোবাইল নম্বর দিয়ে লগইন করলে যেকোনো ফোনেই দেখা যাবে।",
      addOrderByCode: "অন্য ফোন থেকে অর্ডার করেছেন? অর্ডার কোড দিয়ে যোগ করুন:",
      addOrder: "অর্ডার যোগ করুন", orderNotFound: "অর্ডার পাওয়া যায়নি। কোডটা দেখে আবার চেষ্টা করুন।",
      orderAdded: "অর্ডার আমার অর্ডারে যোগ হয়েছে ✓", viewMyOrders: "আমার অর্ডার দেখুন",
      currentStatus: "এখনকার অবস্থা", removeOrder: "সরান", reorder: "আবার অর্ডার করুন",
      stepPlaced: "অর্ডার হয়েছে", stepAccepted: "নেওয়া হয়েছে", stepCollected: "সংগ্রহ হয়েছে",
      stepOut: "ডেলিভারিতে বেরিয়েছে", stepDelivered: "ডেলিভারি হয়েছে",
      customerLogo: "কাস্টমার অ্যাপের লোগো (BazarHub)", adminLogo: "অ্যাডমিন অ্যাপের লোগো (BazarHub Admin)",
      logoNote: "চারকোণা (square) লোগো আপলোড করুন। সেভ করলেই দুই অ্যাপের ভিতরে লোগো বদলে যাবে, আর নতুন ইনস্টলে এটাই আইকন হবে। যাদের ফোনে অ্যাপ আগেই ইনস্টল করা আছে, হোম স্ক্রিনের আইকন বদলাতে আবার ইনস্টল করতে হতে পারে।",
      logos: "অ্যাপের লোগো",
      profile: "প্রোফাইল", loginTitle: "BazarHub-এ লগইন করুন",
      loginNote: "শুধু আপনার নাম আর মোবাইল নম্বর — পাসওয়ার্ড বা OTP-র ঝামেলা নেই। এই ফোনে লগইন থাকবে আর সব অর্ডার ‘আমার অর্ডার’-এ দেখা যাবে।",
      loginBtn: "লগইন করুন", loggedInAs: "লগইন করেছেন", editProfile: "প্রোফাইল বদলান",
      saveProfile: "প্রোফাইল সেভ করুন", loginToOrder: "অর্ডার করতে লগইন করুন",
      loginFirst: "আগে নাম আর মোবাইল নম্বর দিয়ে লগইন করুন।",
      welcomeBack: "স্বাগতম", profileSaved: "প্রোফাইল সেভ হয়েছে ✓", loggedOut: "লগআউট হয়ে গেছে",
      ordersOnAccount: "আপনার অ্যাকাউন্টের অর্ডার",
      permTitle: "নোটিফিকেশন ও লোকেশন Allow করুন",
      permNote: "তাহলে অর্ডারের খবর মিস হবে না আর ডেলিভারি ঠিক আপনার জায়গাতেই পৌঁছাবে। ফোনের সেটিংস থেকে যেকোনো সময় বদলাতে পারবেন।",
      permAdminNote: "তাহলে প্রতিটা নতুন অর্ডারে সঙ্গে সঙ্গে রিংটোনসহ অ্যালার্ট পাবেন, অ্যাপ বন্ধ থাকলেও।",
      permNotif: "🔔 নোটিফিকেশন", permNotifWhy: "অ্যাপ বন্ধ থাকলেও ফোনে অর্ডারের আপডেট আসবে।",
      permNotifAdminWhy: "অ্যাপ বন্ধ থাকলেও প্রতিটা নতুন অর্ডারের অ্যালার্ট আসবে।",
      permLoc: "📍 বর্তমান লোকেশন", permLocWhy: "ডেলিভারির ঠিক জায়গা আর সঠিক ডেলিভারি চার্জের জন্য।",
      permLocAdminWhy: "সঠিক দূরত্বের চার্জের জন্য প্রতিটা স্টোরের ঠিক লোকেশন সেট করুন।",
      permAllow: "Allow করুন", permAllowed: "Allow হয়েছে ✓", permSkip: "এখন থাক", permDone: "হয়ে গেছে",
      permDeniedHelp: "অনুমতি বন্ধ আছে। ফোনের Settings → Apps → BazarHub → Permissions-এ গিয়ে Allow করে ফিরে আসুন।",
      permSettings: "নোটিফিকেশন ও লোকেশন",
      notifOn: "নোটিফিকেশন চালু আছে ✓", notifOff: "নোটিফিকেশন বন্ধ আছে",
      locOn: "লোকেশনের অনুমতি চালু আছে ✓", locOff: "লোকেশনের অনুমতি বন্ধ আছে",
      enableNotif: "🔔 নোটিফিকেশন Allow করুন", enableLoc: "📍 বর্তমান লোকেশন Allow করুন",
      notifTestTitle: "BazarHub নোটিফিকেশন চালু ✓",
      notifTestBody: "অর্ডারের আপডেট এখানেই পাবেন।",
      notifUnsupported: "এই ব্রাউজারে নোটিফিকেশন চলবে না। অ্যালার্টের জন্য Chrome থেকে অ্যাপ ইনস্টল করুন।",
      drivers: "রাইডার", addDriver: "রাইডার যোগ করুন", driverName: "রাইডারের নাম",
      driverPhone: "রাইডারের মোবাইল নম্বর", editDriver: "রাইডার বদলান",
      driverNote: "প্রতিটা রাইডারের নাম আর মোবাইল নম্বর দিন। PIN নিজে নিজেই তৈরি হয়ে যাবে — রাইডারকে এই অ্যাডমিন লিংক আর তার PIN-টা দিয়ে দিন। সে PIN দিয়ে লগইন করে অর্ডার নিতে পারবে। রাইডাররা সেটিংস, স্টোর, প্রোডাক্ট বা দাম বদলাতে পারবে না।",
      pinCreated: "রাইডারের PIN তৈরি হয়েছে", pinOnceNote: "এই PIN-টা এখনই রাইডারকে দিয়ে দিন। নিরাপত্তার জন্য এটা আর দেখানো হবে না — ভুলে গেলে ‘নতুন PIN’ চাপুন।",
      copyPin: "PIN কপি করুন", pinCopied: "PIN কপি হয়েছে ✓", newPin: "নতুন PIN",
      resetPinConfirm: "নতুন PIN তৈরি করবেন? পুরোনো PIN আর কাজ করবে না।",
      deactivate: "বন্ধ করুন", activate: "চালু করুন", driverActive: "চালু আছে", driverInactive: "বন্ধ করা আছে",
      online: "অনলাইন", offline: "অফলাইন", goOnline: "অনলাইন করুন", goOffline: "অফলাইন করুন",
      onlineNote: "অনলাইন: নতুন অর্ডারে রিং আর নোটিফিকেশন আসবে। অফলাইন: কোনো অ্যালার্ট আসবে না, নতুন অর্ডারও নেওয়া যাবে না (চলতি ডেলিভারিটা শেষ করুন)।",
      offlineCannotAccept: "আপনি অফলাইন আছেন। এই অর্ডার নিতে অনলাইন করুন।",
      loggedInAsDriver: "রাইডার হিসেবে লগইন করেছেন", deliveryBy: "ডেলিভারি করছেন", callDriver: "রাইডারকে কল করুন",
      assignDriver: "রাইডার দিন (ঐচ্ছিক)", assignSelf: "রাইডার নয় — আমি নিজে ডেলিভারি করব",
      myDeliveries: "আমার ডেলিভারি", cashToHand: "জমা দেওয়ার ক্যাশ",
      deliveriesWord: "টা ডেলিভারি", lastActive: "শেষ সক্রিয়",
      riderLoginNote: "মূল অ্যাডমিন আর রাইডার — দুজনেই নিজের PIN দিয়ে এখানে লগইন করবেন।",
      driverStatsNote: "আজ / মোট ডেলিভারি, ক্যাশ আর ডেলিভারি চার্জের হিসাব।",
      cashCollected: "ক্যাশ পেয়েছেন", noDrivers: "এখনো কোনো রাইডার নেই। ওপরে প্রথম রাইডার যোগ করুন।",
      driverSaved: "রাইডার সেভ হয়েছে ✓", alreadyTaken: "ইতিমধ্যে নিয়ে নিয়েছে", ordersTaken: "অর্ডার নিয়েছেন", ordersDelivered: "ডেলিভারি হয়েছে",
      ordersCancelled: "বাতিল হয়েছে", cancelledByRider: "রাইডার নিজে বাতিল করেছেন", changePin: "PIN বদলান",
      enterNewPin: "এই রাইডারের নতুন ৪ সংখ্যার PIN লিখুন:", pinChanged: "PIN বদলে গেছে ✓ পুরোনো PIN আর কাজ করবে না।",
    },
  };
  var CATEGORIES = ["fish", "chicken", "snacks", "momos", "sweets", "grocery", "other", "dryfruits"];

  var DEFAULT_SECTIONS = [
    { id: "fish", name: "Fish & Dry Fish", nameBn: "মাছ ও শুঁটকি", sortOrder: 10, visible: true },
    { id: "chicken", name: "Chicken", nameBn: "চিকেন", sortOrder: 20, visible: true },
    { id: "snacks", name: "Snacks", nameBn: "স্ন্যাকস", sortOrder: 30, visible: true },
    { id: "momos", name: "Momos", nameBn: "মোমো", sortOrder: 40, visible: true },
    { id: "sweets", name: "Sweets & Dahi", nameBn: "মিষ্টি ও দই", sortOrder: 50, visible: true },
    { id: "grocery", name: "Grocery", nameBn: "মুদি বাজার", sortOrder: 60, visible: true },
    { id: "other", name: "Other", nameBn: "অন্যান্য", sortOrder: 70, visible: true },
    { id: "dryfruits", name: "Dry Fruits", nameBn: "ড্রাই ফ্রুটস", sortOrder: 80, visible: true },
  ];
  /* Dry Fruits always last, whatever order admin saved. */
  function sortSections(list) {
    return (list || []).slice().sort(function (a, b) {
      var ad = a.id === "dryfruits" ? 1 : 0, bd = b.id === "dryfruits" ? 1 : 0;
      if (ad !== bd) return ad - bd;
      return (a.sortOrder || 0) - (b.sortOrder || 0);
    });
  }
  function sectionName(sec) {
    if (!sec) return "";
    if (typeof sec === "string") return t("cat_" + sec);
    return nameOf(sec);
  }

  function getLang() {
    try { return localStorage.getItem("bh_lang") || "en"; } catch (e) { return "en"; }
  }
  function setLang(l) {
    try { localStorage.setItem("bh_lang", l); } catch (e) {}
    document.documentElement.lang = l === "bn" ? "bn" : "en";
  }
  function t(key) {
    var l = getLang();
    return (STR[l] && STR[l][key]) || STR.en[key] || key;
  }
  function nameOf(obj) {
    return getLang() === "bn" && obj.nameBn ? obj.nameBn : obj.name;
  }

  /* ---------------- pure helpers (unit-testable) ---------------- */
  function haversineKm(lat1, lng1, lat2, lng2) {
    var R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  // Charge: distance rounded up to nearest 0.5 km x per-km rate, at least minimum.
  function deliveryCharge(distanceKm, perKm, minCharge) {
    if (distanceKm == null || isNaN(distanceKm)) return minCharge;
    var rounded = Math.ceil(distanceKm * 2) / 2;
    return Math.max(minCharge, Math.round(rounded * perKm));
  }
  function withinHours(start, end, now) {
    now = now || new Date();
    var cur = now.getHours() * 60 + now.getMinutes();
    function mins(s) { var p = String(s || "00:00").split(":"); return (+p[0]) * 60 + (+p[1] || 0); }
    var a = mins(start), b = mins(end);
    if (a === b) return true;
    return a < b ? (cur >= a && cur < b) : (cur >= a || cur < b);
  }
  function makeOrderCode() {
    var s = "", chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    for (var i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return "BH-" + s;
  }
  function inr(n) { return "₹" + Number(n || 0).toLocaleString("en-IN"); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtTime(iso) {
    try {
      return new Date(iso).toLocaleString(getLang() === "bn" ? "bn-IN" : "en-IN",
        { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })
        .replace(/\bam\b/i, "AM").replace(/\bpm\b/i, "PM");
    } catch (e) { return iso; }
  }
  // "21:00" (stored 24h) -> "9:00 PM" / Bengali "রাত ৯:০০" for display.
  function fmtClock(hhmm) {
    var m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})/);
    if (!m) return hhmm || "";
    var d = new Date(); d.setHours(+m[1], +m[2], 0, 0);
    try {
      return d.toLocaleTimeString(getLang() === "bn" ? "bn-IN" : "en-IN",
        { hour: "numeric", minute: "2-digit", hour12: true })
        .replace(/\bam\b/i, "AM").replace(/\bpm\b/i, "PM");
    } catch (e) { return hhmm; }
  }
  function uid() {
    return (root.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : "id-" + Date.now() + "-" + Math.random().toString(36).slice(2, 9);
  }

  /* ---------------- seed data (demo; editable in admin) ---------------- */
  var SEED = {
    settings: {
      deliveryOn: true, deliveryStart: "09:00", deliveryEnd: "21:00",
      perKm: 10, minCharge: 30, phone: "+91 90000 00000",
      upiId: "demo@upi", upiQrUrl: "", customerLogoUrl: "", adminLogoUrl: "",
    },
    stores: [
      { id: "store-1", name: "BazarHub Main Store", nameBn: "বাজারহাব মেইন স্টোর", photoUrl: "", isOpen: true, opens: "09:00", closes: "21:00", lat: 26.3242, lng: 89.4512 },
      { id: "store-2", name: "Fresh Fish Corner", nameBn: "ফ্রেশ ফিশ কর্নার", photoUrl: "", isOpen: true, opens: "08:00", closes: "20:00", lat: 26.3260, lng: 89.4480 },
      { id: "store-3", name: "Momo & Snacks Point", nameBn: "মোমো ও স্ন্যাকস পয়েন্ট", photoUrl: "", isOpen: false, opens: "11:00", closes: "21:00", lat: 26.3210, lng: 89.4550 },
    ],
    products: [
      { id: "p1", storeId: "store-2", name: "Small Dried Fish (Shutki)", nameBn: "ছোট শুঁটকি মাছ", price: 120, unit: "250g", category: "fish", photoUrl: "", available: true },
      { id: "p2", storeId: "store-1", name: "Fried Chicken (4 pc)", nameBn: "ফ্রাইড চিকেন (৪ পিস)", price: 199, unit: "plate", category: "chicken", photoUrl: "", available: true },
      { id: "p3", storeId: "store-3", name: "Chicken Patties (2 pc)", nameBn: "চিকেন প্যাটিস (২ পিস)", price: 60, unit: "plate", category: "snacks", photoUrl: "", available: true },
      { id: "p4", storeId: "store-3", name: "Chicken Momos (8 pc)", nameBn: "চিকেন মোমো (৮ পিস)", price: 99, unit: "plate", category: "momos", photoUrl: "", available: true },
      { id: "p5", storeId: "store-1", name: "Dahi Vada (4 pc)", nameBn: "দই বড়া (৪ পিস)", price: 80, unit: "plate", category: "sweets", photoUrl: "", available: true },
      { id: "p6", storeId: "store-1", name: "Chicken Lollipop (6 pc)", nameBn: "চিকেন ললিপপ (৬ পিস)", price: 149, unit: "plate", category: "chicken", photoUrl: "", available: true },
      { id: "p7", storeId: "store-2", name: "Rohu Fish Curry Cut", nameBn: "রুই মাছ (কারি কাট)", price: 280, unit: "500g", category: "fish", photoUrl: "", available: false },
      { id: "p8", storeId: "store-1", name: "Basmati Rice", nameBn: "বাসমতি চাল", price: 95, unit: "1kg", category: "grocery", photoUrl: "", available: true },
    ],
    orders: [],
    drivers: [],
    categories: DEFAULT_SECTIONS,
  };

  /* ---------------- data layer ----------------
     Live mode: same-origin Worker API (/api/*) backed by Cloudflare D1 + KV.
     Every admin save writes straight to D1; photo uploads go to KV and the
     returned /photos/<id> URL is saved into the row automatically.
     Demo mode (API unreachable, e.g. plain static file server): localStorage. */
  var LS_KEY = "bazarhub_db_v1";
  function localLoad() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (raw) {
        var db = JSON.parse(raw);
        db.settings = Object.assign({}, SEED.settings, db.settings || {});
        if (!Array.isArray(db.drivers)) db.drivers = [];
        if (!Array.isArray(db.categories) || !db.categories.length) db.categories = JSON.parse(JSON.stringify(DEFAULT_SECTIONS));
        return db;
      }
    } catch (e) {}
    var seed = JSON.parse(JSON.stringify(SEED));
    localSave(seed);
    return seed;
  }
  function localSave(db) { try { localStorage.setItem(LS_KEY, JSON.stringify(db)); } catch (e) {} }

  async function apiFetch(path, options) {
    var res = await fetch(path, Object.assign(
      { headers: { "content-type": "application/json" } }, options || {}));
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
    return data;
  }

  /* Shrink a store/product photo before upload: max 1000px, JPEG 0.82 on a
     white background (PNG transparency flattens cleanly). EXIF orientation
     honoured via createImageBitmap where supported. Any failure, or a
     result no smaller than the original, falls back to the original file. */
  async function compressPhoto(file) {
    if (!file || !/^image\//.test(file.type) ||
        file.type === "image/gif" || file.type === "image/svg+xml") return file;
    var bmp = null, img = null, url = null;
    try {
      if (typeof createImageBitmap === "function") {
        try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
        catch (e) { bmp = await createImageBitmap(file); }
      }
    } catch (e) { bmp = null; }
    var w, h, source;
    if (bmp) { w = bmp.width; h = bmp.height; source = bmp; }
    else {
      url = URL.createObjectURL(file);
      img = await new Promise(function (resolve, reject) {
        var i = new Image();
        i.onload = function () { resolve(i); };
        i.onerror = reject;
        i.src = url;
      });
      w = img.naturalWidth || img.width; h = img.naturalHeight || img.height; source = img;
    }
    try {
      if (!w || !h) return file;
      var scale = Math.min(1, 1000 / Math.max(w, h));
      var c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * scale));
      c.height = Math.max(1, Math.round(h * scale));
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(source, 0, 0, c.width, c.height);
      var blob = await new Promise(function (resolve) {
        if (c.toBlob) c.toBlob(resolve, "image/jpeg", 0.82);
        else resolve(null);
      });
      if (!blob) return file;
      // Keep the smaller one; a >2 MB original must still shrink to fit the
      // server cap even if the JPEG is not smaller than a tiny original.
      if (blob.size >= file.size && file.size <= 2 * 1024 * 1024) return file;
      var name = String(file.name || "photo").replace(/\.[^.]*$/, "") + ".jpg";
      try { return new File([blob], name, { type: "image/jpeg" }); }
      catch (e) { blob.name = name; return blob; }
    } finally {
      if (bmp && bmp.close) bmp.close();
      if (url) URL.revokeObjectURL(url);
    }
  }

  var DB = {
    mode: "demo",
    _bootstrap: null,
    _bootstrapAt: 0,
    async init() {
      try {
        var data = await apiFetch("/api/bootstrap");
        DB.mode = "live";
        DB._bootstrap = data; DB._bootstrapAt = Date.now();
      } catch (e) {
        DB.mode = "demo";
      }
      return DB.mode;
    },
    async _getBootstrap(force) {
      if (!force && DB._bootstrap && Date.now() - DB._bootstrapAt < 5000) return DB._bootstrap;
      DB._bootstrap = await apiFetch("/api/bootstrap");
      DB._bootstrapAt = Date.now();
      return DB._bootstrap;
    },
    _invalidate() { DB._bootstrapAt = 0; },
    async getSettings() {
      if (DB.mode === "demo") return localLoad().settings;
      return (await DB._getBootstrap()).settings;
    },
    async saveSettings(s) {
      if (DB.mode === "demo") { var db = localLoad(); db.settings = s; localSave(db); return s; }
      var data = await apiFetch("/api/admin/settings", { method: "PUT", body: JSON.stringify(s) });
      DB._invalidate();
      return data.settings;
    },
    async listStores() {
      if (DB.mode === "demo") return localLoad().stores;
      return (await DB._getBootstrap()).stores;
    },
    async saveStore(s) {
      if (DB.mode === "demo") {
        var db = localLoad(), i = db.stores.findIndex(function (x) { return x.id === s.id; });
        if (i >= 0) db.stores[i] = s; else db.stores.push(s);
        localSave(db); return s;
      }
      var data = s.id
        ? await apiFetch("/api/admin/stores/" + encodeURIComponent(s.id), { method: "PUT", body: JSON.stringify(s) })
        : await apiFetch("/api/admin/stores", { method: "POST", body: JSON.stringify(s) });
      DB._invalidate();
      return data.store;
    },
    async deleteStore(id) {
      if (DB.mode === "demo") {
        var db = localLoad();
        db.stores = db.stores.filter(function (x) { return x.id !== id; });
        db.products = db.products.filter(function (x) { return x.storeId !== id; });
        localSave(db); return;
      }
      await apiFetch("/api/admin/stores/" + encodeURIComponent(id), { method: "DELETE" });
      DB._invalidate();
    },
    async listProducts() {
      if (DB.mode === "demo") return localLoad().products;
      return (await DB._getBootstrap()).products;
    },
    async saveProduct(p) {
      if (DB.mode === "demo") {
        var db = localLoad(), i = db.products.findIndex(function (x) { return x.id === p.id; });
        if (i >= 0) db.products[i] = p; else db.products.push(p);
        localSave(db); return p;
      }
      var data = p.id
        ? await apiFetch("/api/admin/products/" + encodeURIComponent(p.id), { method: "PUT", body: JSON.stringify(p) })
        : await apiFetch("/api/admin/products", { method: "POST", body: JSON.stringify(p) });
      DB._invalidate();
      return data.product;
    },
    async deleteProduct(id) {
      if (DB.mode === "demo") {
        var db = localLoad();
        db.products = db.products.filter(function (x) { return x.id !== id; });
        localSave(db); return;
      }
      await apiFetch("/api/admin/products/" + encodeURIComponent(id), { method: "DELETE" });
      DB._invalidate();
    },
    async listCategories() {
      if (DB.mode === "demo") return sortSections(localLoad().categories);
      var data = await DB._getBootstrap();
      return sortSections(data.categories && data.categories.length ? data.categories : DEFAULT_SECTIONS);
    },
    async saveCategory(cat) {
      if (DB.mode === "demo") {
        var db = localLoad();
        if (cat.id) {
          var i = db.categories.findIndex(function (x) { return x.id === cat.id; });
          if (i >= 0) db.categories[i] = Object.assign({}, db.categories[i], cat);
        } else {
          var slug = String(cat.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || uid();
          if (db.categories.some(function (x) { return x.id === slug; })) slug = slug + "-" + uid().slice(0, 6);
          var max = db.categories.filter(function (x) { return x.id !== "dryfruits"; })
            .reduce(function (m, x) { return Math.max(m, x.sortOrder || 0); }, 0);
          db.categories.push({ id: slug, name: cat.name, nameBn: cat.nameBn || "",
                               sortOrder: max + 10, visible: cat.visible !== false });
        }
        localSave(db); return cat;
      }
      var data = cat.id
        ? await apiFetch("/api/admin/categories/" + encodeURIComponent(cat.id),
            { method: "PUT", body: JSON.stringify(cat) })
        : await apiFetch("/api/admin/categories", { method: "POST", body: JSON.stringify(cat) });
      DB._invalidate();
      return data.category;
    },
    async deleteCategory(id) {
      if (DB.mode === "demo") {
        var db = localLoad();
        db.categories = db.categories.filter(function (x) { return x.id !== id; });
        if (id !== "other") db.products.forEach(function (p) { if (p.category === id) p.category = "other"; });
        localSave(db); return;
      }
      await apiFetch("/api/admin/categories/" + encodeURIComponent(id), { method: "DELETE" });
      DB._invalidate();
    },
    async reorderCategories(ids) {
      if (DB.mode === "demo") {
        var db = localLoad();
        ids.forEach(function (id, i) {
          var c = db.categories.find(function (x) { return x.id === id; });
          if (c) c.sortOrder = (i + 1) * 10;
        });
        localSave(db); return sortSections(db.categories);
      }
      var data = await apiFetch("/api/admin/categories/reorder",
        { method: "POST", body: JSON.stringify({ ids: ids }) });
      DB._invalidate();
      return sortSections(data.categories || []);
    },
    /* Photo upload: live -> KV via Worker, returns /photos/<id> URL which the
       caller immediately saves into the D1 row. Demo -> data URL.
       opts.compress (store/product photos only): shrink in the browser first
       (max 1000px, JPEG 0.82, typically 100-250 KB) so the free 1 GB KV
       holds thousands of photos. QR codes and logos upload original. */
    async uploadImage(file, opts) {
      var toUpload = file;
      if (opts && opts.compress) {
        try { toUpload = await compressPhoto(file); } catch (e) { toUpload = file; }
      }
      if (DB.mode === "demo") {
        return new Promise(function (resolve, reject) {
          var reader = new FileReader();
          reader.onload = function () { resolve(reader.result); };
          reader.onerror = reject;
          reader.readAsDataURL(toUpload);
        });
      }
      var form = new FormData();
      form.append("file", toUpload, toUpload.name || "photo.jpg");
      var res = await fetch("/api/admin/upload", { method: "POST", body: form });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
      return data.url;
    },
    async createOrder(o) {
      if (DB.mode === "demo") {
        var db = localLoad();
        o.id = uid(); o.createdAt = new Date().toISOString();
        db.orders.unshift(o); localSave(db); return o;
      }
      var data = await apiFetch("/api/orders", { method: "POST", body: JSON.stringify(o) });
      return data.order;
    },
    async getOrderByCode(code) {
      code = String(code || "").trim().toUpperCase();
      if (DB.mode === "demo") {
        return localLoad().orders.find(function (o) { return o.code === code; }) || null;
      }
      try {
        var data = await apiFetch("/api/orders/" + encodeURIComponent(code));
        return data.order;
      } catch (e) { return null; }
    },
    async listOrders() {
      if (DB.mode === "demo") return localLoad().orders;
      return (await apiFetch("/api/admin/orders")).orders;
    },
    async updateOrder(id, patch) {
      if (DB.mode === "demo") {
        var db = localLoad(), o = db.orders.find(function (x) { return x.id === id; });
        if (o && o.status === "new" && patch.status === "accepted") {
          var meId = null;
          try { meId = localStorage.getItem("bh_driver_id"); } catch (e) {}
          var me = (db.drivers || []).find(function (d) { return d.id === meId; });
          if (me && !me.isOnline) throw new Error(t("offlineCannotAccept"));
          var assignId = me ? me.id : (patch.driverId || null);
          var assignDriver = (db.drivers || []).find(function (d) { return d.id === assignId; });
          o.driverId = assignId;
          o.driverName = assignDriver ? assignDriver.name : "";
          o.driverPhone = assignDriver ? assignDriver.phone : "";
        }
        if (o) {
          var keepDriver = { driverId: o.driverId, driverName: o.driverName, driverPhone: o.driverPhone };
          Object.assign(o, patch, keepDriver);
          if (patch.status === "cancelled") {
            var role2 = null;
            try { role2 = localStorage.getItem("bh_role"); } catch (e) {}
            o.cancelledBy = role2 === "driver" ? "driver" : "admin";
          }
          if (patch.extraCharge != null) {
            o.extraCharge = Math.max(0, Math.min(10000, Math.round(Number(patch.extraCharge) || 0)));
            o.total = (Number(o.itemsTotal) || 0) + (Number(o.deliveryCharge) || 0) + o.extraCharge;
          }
        }
        localSave(db); return o;
      }
      var data = await apiFetch("/api/admin/orders/" + encodeURIComponent(id),
        { method: "PATCH", body: JSON.stringify(patch) });
      return data.order;
    },
    /* customer login: name + mobile number (session cookie live; profile
       in localStorage in demo mode). No password / OTP. */
    async customerMe() {
      if (DB.mode === "demo") {
        try { return JSON.parse(localStorage.getItem("bh_profile") || "null"); } catch (e) { return null; }
      }
      var data = await apiFetch("/api/customer/me").catch(function () { return { customer: null }; });
      return data.customer;
    },
    async customerLogin(name, phone, loc, address) {
      if (DB.mode === "demo") {
        var profile = { name: name, phone: phone, address: address || "",
                        lat: loc ? loc.lat : null, lng: loc ? loc.lng : null };
        try {
          var old = JSON.parse(localStorage.getItem("bh_profile") || "null");
          if (old && old.phone === phone) {
            if (!profile.address) profile.address = old.address || "";
            if (profile.lat == null) { profile.lat = old.lat; profile.lng = old.lng; }
          }
          localStorage.setItem("bh_profile", JSON.stringify(profile));
        } catch (e) {}
        return profile;
      }
      var data = await apiFetch("/api/customer/login",
        { method: "POST", body: JSON.stringify({ name: name, phone: phone, address: address || "",
          lat: loc ? loc.lat : null, lng: loc ? loc.lng : null }) });
      return data.customer;
    },
    async customerLogout() {
      if (DB.mode === "demo") {
        try { localStorage.removeItem("bh_profile"); } catch (e) {}
        return;
      }
      await apiFetch("/api/customer/logout", { method: "POST", body: "{}" }).catch(function () {});
    },
    async saveCustomerProfile(profile) {
      if (DB.mode === "demo") {
        try { localStorage.setItem("bh_profile", JSON.stringify(profile)); } catch (e) {}
        return profile;
      }
      var data = await apiFetch("/api/customer/profile",
        { method: "PUT", body: JSON.stringify(profile) });
      return data.customer;
    },
    async listMyOrders() {
      if (DB.mode === "demo") {
        var profile = await DB.customerMe();
        if (!profile) return [];
        return localLoad().orders.filter(function (o) { return o.phone === profile.phone; });
      }
      var data = await apiFetch("/api/customer/orders");
      return data.orders;
    },
    /* admin auth: PIN (set by owner on first visit in live mode; demo PIN 1234) */
    async adminStatus() {
      if (DB.mode === "demo") {
        var role = null, driver = null;
        try {
          role = localStorage.getItem("bh_role");
          var did = localStorage.getItem("bh_driver_id");
          if (role === "driver" && did) {
            driver = (localLoad().drivers || []).find(function (d) { return d.id === did; }) || null;
            if (!driver || !driver.isActive) { role = null; driver = null; }
          }
        } catch (e) {}
        return { setupRequired: false, loggedIn: !!role, role: role, driver: driver };
      }
      return apiFetch("/api/admin/status");
    },
    async adminSetup(pin) {
      await apiFetch("/api/admin/setup", { method: "POST", body: JSON.stringify({ pin: pin }) });
      return true;
    },
    async adminLogin(pin) {
      if (DB.mode === "demo") {
        if (pin === "1234") {
          localStorage.setItem("bh_role", "admin"); localStorage.removeItem("bh_driver_id");
          return { ok: true, role: "admin" };
        }
        var db = localLoad();
        var driver = (db.drivers || []).find(function (d) { return d.isActive && d.pin === pin; });
        if (driver) {
          driver.isOnline = true; localSave(db);
          localStorage.setItem("bh_role", "driver"); localStorage.setItem("bh_driver_id", driver.id);
          return { ok: true, role: "driver", driver: driver };
        }
        throw new Error("wrong pin");
      }
      return apiFetch("/api/admin/login", { method: "POST", body: JSON.stringify({ pin: pin }) });
    },
    async adminLogout() {
      if (DB.mode === "demo") {
        try {
          var did = localStorage.getItem("bh_driver_id");
          if (did) {
            var db = localLoad();
            var d = (db.drivers || []).find(function (x) { return x.id === did; });
            if (d) { d.isOnline = false; localSave(db); }
          }
          localStorage.removeItem("bh_role"); localStorage.removeItem("bh_driver_id");
        } catch (e) {}
        return;
      }
      await apiFetch("/api/admin/logout", { method: "POST", body: "{}" }).catch(function () {});
    },
    /* riders (main admin manages; rider sees only himself) */
    _demoDriverStats(db, driver) {
      var today = new Date().toDateString();
      var mine = db.orders.filter(function (o) { return o.driverId === driver.id && o.status === "delivered"; });
      var mineToday = mine.filter(function (o) { return new Date(o.createdAt).toDateString() === today; });
      function cash(list) { return list.filter(function (o) { return o.paymentMethod === "cod"; })
        .reduce(function (s2, o) { return s2 + Number(o.total || 0); }, 0); }
      function del(list) { return list.reduce(function (s2, o) {
        return s2 + Number(o.deliveryCharge || 0) + Number(o.extraCharge || 0); }, 0); }
      var taken = db.orders.filter(function (o) { return o.driverId === driver.id; });
      var takenToday = taken.filter(function (o) { return new Date(o.createdAt).toDateString() === today; });
      var cancelled = taken.filter(function (o) { return o.status === "cancelled"; });
      var cancelledToday = cancelled.filter(function (o) { return new Date(o.createdAt).toDateString() === today; });
      return Object.assign({}, driver, { pin: undefined, stats: {
        deliveriesToday: mineToday.length, deliveriesTotal: mine.length,
        cashToday: cash(mineToday), cashTotal: cash(mine),
        deliveryToday: del(mineToday), deliveryTotal: del(mine),
        takenToday: takenToday.length, takenTotal: taken.length,
        cancelledToday: cancelledToday.length, cancelledTotal: cancelled.length,
        cancelledByRiderToday: cancelledToday.filter(function (o) { return o.cancelledBy === "driver"; }).length,
        cancelledByRiderTotal: cancelled.filter(function (o) { return o.cancelledBy === "driver"; }).length } });
    },
    _demoPin(db, excludeId) {
      for (var i = 0; i < 500; i++) {
        var pin = String(1000 + Math.floor(Math.random() * 9000));
        if (/^(\d)\1{3}$/.test(pin) || /^(\d\d)\1$/.test(pin)) continue;
        var asc = true, desc = true;
        for (var j = 1; j < 4; j++) {
          if (+pin[j] !== +pin[j - 1] + 1) asc = false;
          if (+pin[j] !== +pin[j - 1] - 1) desc = false;
        }
        if (asc || desc || pin === "1234") continue;
        if ((db.drivers || []).some(function (d) { return d.id !== excludeId && d.pin === pin; })) continue;
        return pin;
      }
      throw new Error("pin");
    },
    async listDrivers() {
      if (DB.mode === "demo") {
        var db = localLoad();
        return (db.drivers || []).map(function (d) { return DB._demoDriverStats(db, d); });
      }
      return (await apiFetch("/api/admin/drivers")).drivers;
    },
    async createDriver(name, phone) {
      if (DB.mode === "demo") {
        var db = localLoad();
        var pin = DB._demoPin(db);
        var driver = { id: uid(), name: name, phone: phone, pin: pin,
                       isOnline: false, isActive: true, lastSeenAt: null };
        db.drivers.push(driver); localSave(db);
        return { driver: DB._demoDriverStats(db, driver), pin: pin };
      }
      return apiFetch("/api/admin/drivers",
        { method: "POST", body: JSON.stringify({ name: name, phone: phone }) });
    },
    async updateDriver(id, patch) {
      if (DB.mode === "demo") {
        var db = localLoad();
        var d = (db.drivers || []).find(function (x) { return x.id === id; });
        if (!d) throw new Error("Rider not found");
        Object.assign(d, patch);
        if (patch.isActive === false) d.isOnline = false;
        localSave(db);
        return { driver: DB._demoDriverStats(db, d) };
      }
      return apiFetch("/api/admin/drivers/" + encodeURIComponent(id),
        { method: "PUT", body: JSON.stringify(patch) });
    },
    async resetDriverPin(id) {
      if (DB.mode === "demo") {
        var db = localLoad();
        var d = (db.drivers || []).find(function (x) { return x.id === id; });
        if (!d) throw new Error("Rider not found");
        d.pin = DB._demoPin(db, d.id); localSave(db);
        return { driver: DB._demoDriverStats(db, d), pin: d.pin };
      }
      return apiFetch("/api/admin/drivers/" + encodeURIComponent(id) + "/reset-pin",
        { method: "POST", body: "{}" });
    },
    async changeDriverPin(id, pin) {
      pin = String(pin || "");
      if (!/^\d{4}$/.test(pin)) throw new Error("PIN must be exactly 4 digits");
      if (DB.mode === "demo") {
        var db = localLoad();
        var d = (db.drivers || []).find(function (x) { return x.id === id; });
        if (!d) throw new Error("Rider not found");
        if (/^(\d)\1{3}$/.test(pin) || /^(\d\d)\1$/.test(pin) || pin === "1234" || pin === "4321") {
          throw new Error("PIN is too easy to guess. Pick another 4-digit PIN.");
        }
        if (pin === "1234" || (db.drivers || []).some(function (x) { return x.id !== id && x.pin === pin; })) {
          throw new Error("This PIN is already used. Pick a different PIN.");
        }
        d.pin = pin; localSave(db);
        return { driver: DB._demoDriverStats(db, d), pin: pin };
      }
      return apiFetch("/api/admin/drivers/" + encodeURIComponent(id) + "/reset-pin",
        { method: "POST", body: JSON.stringify({ pin: pin }) });
    },
    async deleteDriver(id) {
      if (DB.mode === "demo") {
        var db = localLoad();
        if (db.orders.some(function (o) { return o.driverId === id; })) {
          throw new Error("This rider has delivery history. Deactivate instead of deleting.");
        }
        db.drivers = db.drivers.filter(function (x) { return x.id !== id; });
        localSave(db); return;
      }
      await apiFetch("/api/admin/drivers/" + encodeURIComponent(id), { method: "DELETE" });
    },
    async driverMe() {
      if (DB.mode === "demo") {
        var st = await DB.adminStatus();
        if (!st.driver) return { role: st.role, driver: null };
        return { role: "driver", driver: DB._demoDriverStats(localLoad(), st.driver) };
      }
      return apiFetch("/api/admin/me");
    },
    async setDriverOnline(online) {
      if (DB.mode === "demo") {
        var db = localLoad(), did = null;
        try { did = localStorage.getItem("bh_driver_id"); } catch (e) {}
        var d = (db.drivers || []).find(function (x) { return x.id === did; });
        if (d) { d.isOnline = !!online; localSave(db); }
        return { driver: d ? DB._demoDriverStats(db, d) : null };
      }
      return apiFetch("/api/admin/driver/online",
        { method: "POST", body: JSON.stringify({ online: !!online }) });
    },
    async isAdmin() {
      var st = await DB.adminStatus().catch(function () { return { loggedIn: false }; });
      return !!st.loggedIn;
    },
    subscribe() { return function () {}; }, // UI polls (customer 30s, admin 5s)
    /* Live presence: anonymous session heartbeat, no personal data. */
    async presenceHeartbeat(sessionId) {
      if (DB.mode === "demo") {
        try { localStorage.setItem("bh_presence_at", String(Date.now())); } catch (e) {}
        return;
      }
      await apiFetch("/api/presence", { method: "POST", body: JSON.stringify({ sessionId: sessionId }) })
        .catch(function () {});
    },
    async liveCount() {
      if (DB.mode === "demo") {
        var at = 0;
        try { at = Number(localStorage.getItem("bh_presence_at") || 0); } catch (e) {}
        return { live: Date.now() - at < 60000 ? 1 : 0, windowSeconds: 60 };
      }
      return apiFetch("/api/admin/presence");
    },
  };

  /* ---------------- permissions: notifications + location ----------------
     First-open onboarding (Allow / Skip, remembered), re-ask in Profile /
     Settings. Browsers only prompt from a user tap, so every Allow button
     below is that tap. Push subscription is saved server-side so alerts
     arrive even when the installed app is closed. */
  /* Robust current location: exact fresh GPS first; if that times out or is
     unavailable indoors (permission already granted), automatically retry
     with network/cached location instead of failing. Permission-denied
     (code 1) is reported immediately with its own message. */
  function getCurrentLocation() {
    return new Promise(function (resolve, reject) {
      var geo = (typeof navigator !== "undefined" && navigator.geolocation) || null;
      if (!geo) { reject({ code: 2, message: "geolocation unsupported" }); return; }
      function attempt(options, isFallback) {
        geo.getCurrentPosition(function (pos) {
          resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude,
                    accuracy: pos.coords.accuracy || null, at: Date.now(),
                    approx: !!isFallback });
        }, function (err) {
          if (err && err.code === 1) { reject(err); return; } // permission denied
          if (!isFallback) {
            attempt({ enableHighAccuracy: false, timeout: 30000, maximumAge: 60000 }, true);
          } else reject(err || { code: 2 });
        }, options);
      }
      attempt({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }, false);
    });
  }

  var Permissions = {
    notifState: function () {
      if (!("Notification" in root)) return "unsupported";
      return Notification.permission; // granted | denied | default
    },
    async locState() {
      try {
        if (navigator.permissions && navigator.permissions.query) {
          return (await navigator.permissions.query({ name: "geolocation" })).state;
        }
      } catch (e) {}
      return "prompt";
    },
    urlB64ToUint8: function (s) {
      var pad = "=".repeat((4 - (s.length % 4)) % 4);
      var raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
      return Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
    },
    async subscribePush(role) {
      if (DB.mode !== "live" || !("serviceWorker" in navigator) || !("PushManager" in root)) return false;
      try {
        var reg = await navigator.serviceWorker.ready;
        var keyData = await apiFetch("/api/push/public-key");
        var sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: Permissions.urlB64ToUint8(keyData.publicKey),
          });
        }
        await apiFetch("/api/push/subscribe",
          { method: "POST", body: JSON.stringify({ role: role, subscription: sub.toJSON() }) });
        return true;
      } catch (e) { return false; }
    },
    async enableNotifications(role) {
      if (!("Notification" in root)) return "unsupported";
      var result = Notification.permission;
      if (result === "default") result = await Notification.requestPermission();
      if (result === "granted") {
        await Permissions.subscribePush(role);
        Permissions.showLocal(t("notifTestTitle"), t("notifTestBody"), role);
      }
      return result;
    },
    async showLocal(title, body, role) {
      if (!("Notification" in root) || Notification.permission !== "granted") return;
      try {
        if ("serviceWorker" in navigator) {
          var reg = await navigator.serviceWorker.ready;
          await reg.showNotification(title, {
            body: body, icon: role === "customer" ? "/icons/icon-192.png" : "/icons/admin-192.png",
            badge: "/icons/icon-192.png", vibrate: [200, 100, 200],
            data: { url: role === "customer" ? "/" : "/admin/" },
          });
          return;
        }
      } catch (e) {}
      try { new Notification(title, { body: body }); } catch (e) {}
    },
    requestLocation: function () {
      return getCurrentLocation().catch(function () { return null; });
    },
    /* Settings/Profile block: current state + Allow buttons + help if denied. */
    async settingsHtml(role) {
      var notif = Permissions.notifState();
      var loc = await Permissions.locState();
      var html = '<h3 style="margin:22px 0 4px">🔔 ' + esc(t("permSettings")) + "</h3>" +
        '<p class="note">' + esc(notif === "granted" ? t("notifOn") : t("notifOff")) +
        " · " + esc(loc === "granted" ? t("locOn") : t("locOff")) + "</p>";
      if (notif === "unsupported") html += '<p class="note">⚠️ ' + esc(t("notifUnsupported")) + "</p>";
      else if (notif !== "granted") {
        html += '<button class="btn block" type="button" data-perm-notif="' + role + '">' +
          esc(t("enableNotif")) + "</button>";
      }
      if (loc !== "granted") {
        html += '<button class="btn ghost block" type="button" data-perm-loc="' + role + '">' +
          esc(t("enableLoc")) + "</button>";
      }
      if (notif === "denied" || loc === "denied") {
        html += '<p class="note">⚠️ ' + esc(t("permDeniedHelp")) + "</p>";
      }
      return html;
    },
    bindSettings: function (scope, role, onLocation, rerender) {
      var nb = scope.querySelector("[data-perm-notif]");
      if (nb) nb.onclick = async function () {
        nb.disabled = true;
        await Permissions.enableNotifications(role);
        if (rerender) rerender();
      };
      var lb = scope.querySelector("[data-perm-loc]");
      if (lb) lb.onclick = async function () {
        lb.disabled = true;
        var loc = await Permissions.requestLocation();
        if (loc && onLocation) onLocation(loc);
        if (rerender) rerender();
      };
    },
    /* First-open card. Shows once (remembered), Skip always available. */
    async maybeOnboard(role, onLocation) {
      var key = "bh_perm_onboarded_" + role;
      try { if (localStorage.getItem(key) === "1") return; } catch (e) {}
      var notif = Permissions.notifState();
      var loc = await Permissions.locState();
      if (notif === "granted" && loc === "granted") {
        try { localStorage.setItem(key, "1"); } catch (e) {}
        Permissions.subscribePush(role);
        return;
      }
      var old = document.getElementById("permSheet");
      if (old) old.remove();
      var sheet = document.createElement("div");
      sheet.id = "permSheet"; sheet.className = "perm-sheet";
      sheet.innerHTML =
        '<div class="perm-card"><h3>🔔📍 ' + esc(t("permTitle")) + '</h3><p class="note">' +
        esc(role === "customer" ? t("permNote") : t("permAdminNote")) + "</p>" +
        '<div class="perm-row"><div><b>' + esc(t("permNotif")) + '</b><p class="note">' +
        esc(role === "customer" ? t("permNotifWhy") : t("permNotifAdminWhy")) + '</p></div>' +
        '<button class="btn" type="button" id="permNotifBtn">' +
        esc(notif === "granted" ? t("permAllowed") : t("permAllow")) + "</button></div>" +
        '<div class="perm-row"><div><b>' + esc(t("permLoc")) + '</b><p class="note">' +
        esc(role === "customer" ? t("permLocWhy") : t("permLocAdminWhy")) + '</p></div>' +
        '<button class="btn" type="button" id="permLocBtn">' +
        esc(loc === "granted" ? t("permAllowed") : t("permAllow")) + "</button></div>" +
        '<p class="note" id="permHelp" hidden>⚠️ ' + esc(t("permDeniedHelp")) + "</p>" +
        '<button class="btn block" type="button" id="permDoneBtn">' + esc(t("permDone")) + "</button>" +
        '<button class="btn ghost block" type="button" id="permSkipBtn">' + esc(t("permSkip")) + "</button></div>";
      document.body.appendChild(sheet);
      // Back button dismisses the sheet instead of exiting the app:
      // the sheet is its own History layer on top of the current screen.
      try { history.pushState({ bhPerm: role }, "", location.href); } catch (e) {}
      var permPopped = false;
      function onPermPop(e) {
        if (e.state && e.state.bhPerm) return;
        permPopped = true;
        window.removeEventListener("popstate", onPermPop);
        try { localStorage.setItem(key, "1"); } catch (err) {}
        sheet.remove();
      }
      window.addEventListener("popstate", onPermPop);
      function finish() {
        try { localStorage.setItem(key, "1"); } catch (e) {}
        sheet.remove();
        window.removeEventListener("popstate", onPermPop);
        if (!permPopped && history.state && history.state.bhPerm) {
          try { history.back(); } catch (e) {}
        }
      }
      document.getElementById("permSkipBtn").onclick = finish;
      document.getElementById("permDoneBtn").onclick = finish;
      document.getElementById("permNotifBtn").onclick = async function () {
        this.disabled = true;
        var r = await Permissions.enableNotifications(role);
        this.textContent = r === "granted" ? t("permAllowed") : t("permAllow");
        this.disabled = r === "granted";
        if (r === "denied" || r === "unsupported") {
          document.getElementById("permHelp").hidden = false;
          if (r === "unsupported") document.getElementById("permHelp").textContent = "⚠️ " + t("notifUnsupported");
        }
      };
      document.getElementById("permLocBtn").onclick = async function () {
        this.disabled = true;
        var got = await Permissions.requestLocation();
        if (got) {
          this.textContent = t("permAllowed");
          if (onLocation) onLocation(got);
        } else {
          this.disabled = false;
          document.getElementById("permHelp").hidden = false;
        }
      };
    },
  };

  function mapsDirectionsUrl(lat, lng) {
    return "https://www.google.com/maps/dir/?api=1&destination=" +
      encodeURIComponent(lat + "," + lng);
  }
  root.BH = { STR: STR, DEFAULT_SECTIONS: DEFAULT_SECTIONS, sortSections: sortSections, sectionName: sectionName, fmtClock: fmtClock, fmtTime: fmtTime, mapsDirectionsUrl: mapsDirectionsUrl, CATEGORIES: CATEGORIES, t: t, getLang: getLang, setLang: setLang, nameOf: nameOf,
    haversineKm: haversineKm, deliveryCharge: deliveryCharge, withinHours: withinHours,
    makeOrderCode: makeOrderCode, inr: inr, esc: esc, fmtTime: fmtTime, uid: uid, DB: DB, SEED: SEED,
    Permissions: Permissions, getCurrentLocation: getCurrentLocation };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { getCurrentLocation: getCurrentLocation, fmtClock: fmtClock, fmtTime: fmtTime, mapsDirectionsUrl: mapsDirectionsUrl, haversineKm: haversineKm, deliveryCharge: deliveryCharge, withinHours: withinHours, makeOrderCode: makeOrderCode, STR: STR };
  }
})();
