import { supabase as daSupabaseClient } from "./lib/supabase.js";
/* DUARE Admin design layer, imported only by src/admin-main.jsx.
   Design parts only add classes and mirror existing buttons.
   The product position / popular features are the one exception the
   owner asked for: the panel below the product list, and the same
   top / middle / bottom choice inside the new-product and edit-product
   form. They update only products.sort and the popular flag, and only
   from the owner's own choice. Login, auto-logout, product save,
   order, category, settings, rider, realtime alert and password logic
   stay exactly as they were. */
(function () {
  if (window.__duareAdminDesign) return;
  window.__duareAdminDesign = true;

  var activeTab = "orders";
  var sheetOpen = false;
  var originalTabs = {};
  var logoutButton = null;
  var emailText = "";
  var scanTimer = null;
  var heavyScanTimer = null;
  var headerPiecesDone = false;
  var totalEl = null;
  var toastEl = null;
  var awaitingSave = false;
  var msgBeforeSave = "";
  var DA_POPULAR_FIELD = "is_popular";
  if (DA_POPULAR_FIELD.indexOf("__") === 0) DA_POPULAR_FIELD = "is_popular";
  var panelEl = null;
  var panelData = null;
  var panelLoading = false;
  var panelBusy = false;
  var panelError = "";
  var panelLoadedAt = 0;
  var selectedCategoryId = "";
  var selectedProductId = "";
  var panelCatSignature = "";
  var panelProductSignature = "";
  var panelChipSignature = "";
  var toastTimer = null;
  var formPositionEl = null;
  var formPositionMode = "";
  var formPositionChoice = "bottom";
  var formPositionProductId = "";
  var pendingFormPosition = null;
  var formPositionApplying = false;
  var formPositionFallbackTimers = [];
  var clickedStatusRecords = [];
  var pendingHeavyScan = false;
  var lastProductCount = 0;
  var lastBadgeBodyCheckAt = 0;
  var lastBadgeBodyCount = 0;

  function adminRoot() {
    return document.getElementById("root") || document.body;
  }
  function all(selector, root) {
    return Array.prototype.slice.call((root || adminRoot()).querySelectorAll(selector));
  }
  function textOf(el) {
    return ((el && el.textContent) || "").replace(/\s+/g, " ").trim();
  }
  function isOwn(el) {
    return !!(el && el.closest && el.closest("[data-da-own]"));
  }
  function bnDigits(value) {
    return String(value).replace(/[0-9]/g, function (d) {
      return "০১২৩৪৫৬৭৮৯"[Number(d)];
    });
  }
  function enDigits(value) {
    return String(value).replace(/[০-৯]/g, function (d) {
      return String("০১২৩৪৫৬৭৮৯".indexOf(d));
    });
  }
  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }
  function make(tag, id, className, html) {
    var el = document.createElement(tag);
    if (id) el.id = id;
    if (className) el.className = className;
    el.setAttribute("data-da-own", "1");
    if (html) el.innerHTML = html;
    return el;
  }

  var ICONS = {
    products: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/></svg>',
    orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h12v20l-2-1.5L14 22l-2-1.5L10 22l-2-1.5L6 22V2z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg>',
    categories: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>',
    password: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9"/><path d="M17 4l3 3M14 7l2 2"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'
  };
  var TAB_DEFS = [
    { key: "orders", label: "অর্ডার", pattern: /^অর্ডার/ },
    { key: "products", label: "পণ্য", pattern: /^পণ্য$/ },
    { key: "categories", label: "ক্যাটাগরি", pattern: /^ক্যাটাগরি$/ },
    { key: "home", label: "হোম সাজানো", pattern: /^হোম সাজানো$/ },
    { key: "more", label: "আরও", pattern: /^আরও$/ }
  ];

  var header, menuButton, menu, menuEmail, menuLogout, tabbar, fab, overlay, sheetTitle, sheetClose;
  var tabButtons = {};

  function buildChrome() {
    document.body.classList.add("duare-admin-page");

    header = make("div", "da-header", "", '<span class="da-header-title">Admin</span><span class="da-header-sub">DUARE</span>');
    menuButton = make("button", "da-menu-btn", "", "☰");
    menuButton.type = "button";
    menuButton.setAttribute("aria-label", "মেনু");
    header.appendChild(menuButton);
    document.body.appendChild(header);

    menu = make("div", "da-menu", "");
    menuEmail = make("p", "", "da-menu-email", "");
    menuLogout = make("button", "", "da-menu-logout", "লগআউট");
    menuLogout.type = "button";
    menu.appendChild(menuEmail);
    menu.appendChild(menuLogout);
    document.body.appendChild(menu);

    menuButton.addEventListener("click", function (e) {
      e.stopPropagation();
      menu.classList.toggle("da-open");
    });
    document.addEventListener("click", function (e) {
      if (menu && !isOwn(e.target)) menu.classList.remove("da-open");
    });
    menuLogout.addEventListener("click", function () {
      menu.classList.remove("da-open");
      if (logoutButton && document.contains(logoutButton)) logoutButton.click();
    });

    tabbar = make("nav", "da-tabbar", "");
    TAB_DEFS.forEach(function (def) {
      var btn = make("button", "", "", ICONS[def.key] + "<span>" + def.label + "</span>");
      btn.type = "button";
      btn.setAttribute("data-da-tab", def.key);
      if (def.key === "orders") {
        var badge = make("span", "", "da-badge", "");
        btn.appendChild(badge);
      }
      btn.addEventListener("click", function () {
        var original = originalTabs[def.key];
        activeTab = def.key;
        if (def.key !== "products") closeSheet(false);
        if (original && document.contains(original)) original.click();
        scheduleScan(0, false);
        scheduleScan(140, true);
      });
      tabButtons[def.key] = btn;
      tabbar.appendChild(btn);
    });
    document.body.appendChild(tabbar);

    fab = make("button", "da-fab", "", "+ নতুন পণ্য");
    fab.type = "button";
    fab.addEventListener("click", function () {
      resetFormPosition("new", "");
      if (activeTab !== "products" && originalTabs.products) {
        activeTab = "products";
        originalTabs.products.click();
      }
      openSheetSoon(true);
    });
    document.body.appendChild(fab);

    overlay = make("div", "da-overlay", "");
    overlay.addEventListener("click", function () { closeSheet(true); });
    document.body.appendChild(overlay);

    sheetTitle = make("div", "da-sheet-title", "", "নতুন পণ্য");
    document.body.appendChild(sheetTitle);

    sheetClose = make("button", "da-sheet-close", "", "✕");
    sheetClose.type = "button";
    sheetClose.setAttribute("aria-label", "বন্ধ করুন");
    sheetClose.addEventListener("click", function () { closeSheet(true); });
    document.body.appendChild(sheetClose);

    toastEl = make("div", "da-toast", "", "");
    document.body.appendChild(toastEl);
  }

  function findTabs() {
    var cachedTabs = TAB_DEFS.every(function (def) {
      return originalTabs[def.key] && document.contains(originalTabs[def.key]);
    });
    var candidates = cachedTabs ? [] : all('button, a, [role="tab"], [role="button"]').filter(function (el) {
      if (isOwn(el)) return false;
      var t = textOf(el);
      return t.length > 0 && t.length <= 34 && !/সেভ|যোগ|এডিট|মুছ|বাতিল|লগআউট/.test(t);
    });
    TAB_DEFS.forEach(function (def) {
      var current = originalTabs[def.key];
      if (cachedTabs) return;
      if (current && document.contains(current)) return;
      var found = candidates.filter(function (el) {
        return def.pattern.test(textOf(el));
      });
      /* Prefer the shortest label: the tab itself, not a card mentioning it. */
      found.sort(function (a, b) { return textOf(a).length - textOf(b).length; });
      if (found.length) originalTabs[def.key] = found[0];
      else delete originalTabs[def.key];
    });

    var foundCount = TAB_DEFS.filter(function (d) { return originalTabs[d.key]; }).length;
    var hasTabs = foundCount >= 3;
    document.body.classList.toggle("da-has-tabs", hasTabs);
    /* v33: always hide original React tab strip */
    all('.tabs, .da-react-tabs, .da-react-chrome').forEach(function (el) {
      if (!isOwn(el)) el.classList.add('da-original-hidden');
    });
    tabbar.classList.toggle("da-show", hasTabs);
    if (hasTabs) {
      tabbar.style.gridTemplateColumns = "repeat(" + foundCount + ", 1fr)";
      TAB_DEFS.forEach(function (def) {
        var original = originalTabs[def.key];
        tabButtons[def.key].style.display = original ? "" : "none";
        if (original) {
          original.classList.add("da-original-hidden");
          if (original.parentElement && original.parentElement.classList.contains("tabs")) {
            original.parentElement.classList.add("da-original-hidden");
          }
        }
        tabButtons[def.key].classList.toggle("da-tab-on", activeTab === def.key);
      });
      /* Respect an active class / aria state from the original UI. */
      TAB_DEFS.forEach(function (def) {
        var original = originalTabs[def.key];
        if (!original) return;
        var cls = String(original.className || "");
        if (/(^|[\s_-])(active|selected|current)([\s_-]|$)/.test(cls) || original.getAttribute("aria-selected") === "true") {
          if (activeTab !== def.key) {
            activeTab = def.key;
            TAB_DEFS.forEach(function (d) {
              tabButtons[d.key].classList.toggle("da-tab-on", activeTab === d.key);
            });
          }
        }
      });
    }
    fab.classList.toggle("da-show", hasTabs && activeTab === "products" && !sheetOpen);
    return hasTabs;
  }

  function findHeaderPieces() {
    if (headerPiecesDone && logoutButton && document.contains(logoutButton) && emailText) {
      setText(menuEmail, emailText);
      menuEmail.style.display = "";
      menuLogout.style.display = "";
      menuButton.style.display = "";
      return;
    }
    var buttons = all("button, a").filter(function (el) { return !isOwn(el); });
    logoutButton = buttons.filter(function (el) {
      var t = textOf(el);
      return t.length <= 25 && /লগআউট|logout/i.test(t);
    })[0] || null;
    if (logoutButton) logoutButton.classList.add("da-original-hidden");

    emailText = "";
    /* Real markup: <p class="note">লগইন: email · <button>লগআউট</button></p> */
    all("p, div, span, small, li").forEach(function (el) {
      if (isOwn(el) || el.children.length > 2) return;
      var whole = textOf(el);
      if (whole.length > 90) return;
      var wholeMatch = whole.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
      if (wholeMatch && /লগইন|লগআউট/.test(whole)) {
        emailText = wholeMatch[0];
        el.classList.add("da-original-hidden");
      }
    });
    all("button, a").forEach(function (el) {
      if (!isOwn(el) && /^(হোম|← হোমে ফিরুন|হোমে ফিরুন)$/.test(textOf(el))) {
        el.classList.add("da-original-hidden");
      }
    });
    all("p, div, span, small, li").forEach(function (el) {
      if (isOwn(el) || el.children.length > 0) return;
      var t = textOf(el);
      var match = t.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
      if (match && t.length <= 90) {
        emailText = match[0];
        el.classList.add("da-original-hidden");
        if (el.parentElement && textOf(el.parentElement) === t && !isOwn(el.parentElement)) {
          el.parentElement.classList.add("da-original-hidden");
        }
      }
      if (/^[০-৯0-9]+\s*নতুন$/.test(t)) el.classList.add("da-original-hidden");
    });

    all("h1").forEach(function (el) {
      if (!isOwn(el) && /DUARE/i.test(textOf(el)) && /অ্যাডমিন|admin/i.test(textOf(el))) {
        el.classList.add("da-original-hidden");
      }
    });

    headerPiecesDone = !!(logoutButton && emailText);
    setText(menuEmail, emailText);
    menuEmail.style.display = emailText ? "" : "none";
    menuLogout.style.display = logoutButton ? "" : "none";
    menuButton.style.display = (logoutButton || emailText) ? "" : "none";
  }

  function productForm() {
    /* Category icon inputs (data-cat-icon) are handled by AdminPanel
       itself. They must not make the category card look like the
       product form, or that card would be hidden as a closed sheet. */
    var fileInput = all('input[type="file"]').filter(function (input) {
      return !isOwn(input) && !input.hasAttribute("data-cat-icon");
    })[0];
    if (fileInput) {
      var holder = fileInput.closest("form, div.admin-card, section");
      if (holder && !isOwn(holder)) return holder;
    }
    if (activeTab !== "products" && !sheetOpen) return null;
    var best = null;
    var bestScore = 0;
    all("form, div.admin-card, section").forEach(function (form) {
      if (isOwn(form)) return;
      var t = textOf(form);
      var score = 0;
      if (form.querySelector('input[type="file"]')) score += 3;
      if (/পণ্য যোগ করুন|পণ্য এডিট/.test(t)) score += 3;
      if (/পণ্যের নাম|নাম/.test(t)) score += 1;
      if (/দাম|মূল্য|price/i.test(t)) score += 2;
      if (/ব্র্যান্ড|brand/i.test(t)) score += 1;
      if (/ক্যাটাগরি|category/i.test(t)) score += 1;
      if (/সেভ|যোগ করুন|আপডেট/.test(t)) score += 1;
      if (/পাসওয়ার্ড|password/i.test(t) && !form.querySelector('input[type="file"]')) score -= 3;
      if (score > bestScore) { bestScore = score; best = form; }
    });
    return bestScore >= 6 ? best : null;
  }

  function isEditMode(form) {
    if (!form) return false;
    var saveText = all("button", form).map(textOf).join(" ");
    return /আপডেট|এডিট.*সেভ|পরিবর্তন.*সেভ/.test(saveText) || /পণ্য এডিট|সম্পাদনা/.test(textOf(form));
  }

  function isSaveButtonText(t) {
    return (t.length <= 30 && /সেভ|আপডেট/.test(t)) ||
      /^(পণ্য\s*)?যোগ করুন$/.test(t);
  }

  function openSheetSoon(allowAddButton) {
    var tries = 0;
    var clickedAdd = false;
    (function attempt() {
      var form = (activeTab === "products" || sheetOpen) ? productForm() : null;
      if (form) {
        sheetOpen = true;
        form.classList.add("da-product-form", "da-sheet");
        overlay.classList.add("da-show");
        sheetTitle.textContent = isEditMode(form) ? "পণ্য এডিট" : "নতুন পণ্য";
        sheetTitle.classList.add("da-show");
        sheetClose.classList.add("da-show");
        fab.classList.remove("da-show");
        form.scrollTop = 0;
        scheduleScan(60, true);
        return;
      }
      if (allowAddButton && !clickedAdd) {
        var addBtn = all("button, a").filter(function (el) {
          return !isOwn(el) && /নতুন পণ্য|পণ্য যোগ/.test(textOf(el)) && textOf(el).length <= 30;
        })[0];
        if (addBtn) { clickedAdd = true; addBtn.click(); }
      }
      tries += 1;
      if (tries < 24) setTimeout(attempt, 150);
    })();
  }

  function closeSheet(userClosed) {
    var form = productForm();
    var wasEdit = form && isEditMode(form);
    sheetOpen = false;
    if (form) form.classList.remove("da-sheet");
    if (overlay) overlay.classList.remove("da-show");
    if (sheetTitle) sheetTitle.classList.remove("da-show");
    if (sheetClose) sheetClose.classList.remove("da-show");
    /* Closing an edit must not leave the form silently editing that
       product when the shopkeeper next taps "+ নতুন পণ্য". Use the
       form's own cancel button if it has one. New-product typing is
       kept, so an accidental close does not lose work. */
    if (userClosed && wasEdit && form) {
      var cancel = all("button", form).filter(function (el) {
        return /^(বাতিল|ক্যানসেল|cancel)$/i.test(textOf(el));
      })[0];
      if (cancel) cancel.click();
    }
    scheduleScan(80);
  }

  function directChildOf(form, el) {
    var node = el;
    while (node && node.parentElement && node.parentElement !== form) node = node.parentElement;
    return node && node.parentElement === form ? node : null;
  }

  function labelTextFor(control) {
    var parts = [
      control.getAttribute("aria-label") || "",
      control.getAttribute("placeholder") || "",
      control.getAttribute("name") || "",
      control.id || ""
    ];
    if (control.id) {
      var linked = document.querySelector('label[for="' + control.id + '"]');
      if (linked) parts.push(textOf(linked));
    }
    var wrapping = control.closest("label");
    if (wrapping) parts.push(textOf(wrapping));
    var prev = control.previousElementSibling;
    if (prev && /LABEL|SPAN|P|DIV/.test(prev.tagName) && textOf(prev).length <= 40) parts.push(textOf(prev));
    if (control.parentElement) {
      var parentPrev = control.parentElement.previousElementSibling;
      if (parentPrev && textOf(parentPrev).length <= 40) parts.push(textOf(parentPrev));
    }
    return parts.join(" ").toLowerCase();
  }

  function fieldKind(control) {
    /* Sack-price controls are part of the price choice, not the
       product price field itself. */
    if (control.hasAttribute && control.hasAttribute("data-price-basis")) return "";
    var label = labelTextFor(control);
    if (control.type === "file" || /ছবি|image|photo/.test(label)) return "image";
    if (/কীভাবে বিক্রি|sell_mode/.test(label)) return "sell_mode";
    if (/বিবরণ|description|details/.test(label)) return "description";
    if (/ব্র্যান্ড|brand/.test(label)) return "brand";
    if (/দাম|মূল্য|price/.test(label)) return "price";
    if (/ক্যাটাগরি|category/.test(label)) return "category";
    if (/ইউনিট|unit/.test(label)) return "unit";
    if (/নাম|name|title/.test(label)) return "name";
    return "";
  }

  function markProductFields(form) {
    if (!form) return;
    form.classList.add("da-product-form");
    all("input, select, textarea", form).forEach(function (control) {
      var field = fieldKind(control);
      if (!field) return;
      var holder = directChildOf(form, control);
      if (!holder) return;
      var existing = holder.getAttribute("data-da-field");
      if (existing && existing !== field) holder.removeAttribute("data-da-field");
      else holder.setAttribute("data-da-field", field);
    });
  }

  function markFilePickers() {
    all('input[type="file"]').forEach(function (input) {
      if (isOwn(input) || input.hasAttribute("data-cat-icon")) return;
      input.classList.add("da-file-input-hidden");
      var parent = input.parentElement;
      if (!parent) return;
      var box = parent.querySelector(":scope > .da-file-box");
      if (!box) {
        box = make("div", "", "da-file-box",
          '<span aria-hidden="true" style="font-size:28px;line-height:1">🖼</span>' +
          '<span class="da-file-label">ছবি বাছুন</span>' +
          '<span class="da-file-change" style="display:none">বদলান</span>');
        var preview = document.createElement("img");
        preview.className = "da-file-preview";
        preview.alt = "";
        preview.style.display = "none";
        box.insertBefore(preview, box.firstChild);
        box.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          input.click();
        });
        input.addEventListener("change", function () {
          var file = input.files && input.files[0];
          if (!file) return;
          preview.src = URL.createObjectURL(file);
          preview.style.display = "";
          box.querySelector(".da-file-label").textContent = "ছবি বাছা হয়েছে";
          box.querySelector(".da-file-change").style.display = "";
        });
        parent.insertBefore(box, input);
      }
      /* Show the product's existing image while editing. */
      var form = input.closest("form, .admin-card, section");
      var previewImg = box.querySelector(".da-file-preview");
      if (form && previewImg && !(input.files && input.files[0])) {
        var existing = all("img", form).filter(function (img) {
          return !img.classList.contains("da-file-preview") && img.src;
        })[0];
        if (existing && previewImg.getAttribute("data-da-src") !== existing.src) {
          previewImg.src = existing.src;
          previewImg.setAttribute("data-da-src", existing.src);
          previewImg.style.display = "";
          box.querySelector(".da-file-label").textContent = "ছবি আছে";
          box.querySelector(".da-file-change").style.display = "";
        }
      }
    });
  }

  function markButtons() {
    all("button, input[type='submit'], a").forEach(function (btn) {
      if (isOwn(btn)) return;
      var t = textOf(btn) || btn.value || "";
      if (/সেভ|সংরক্ষণ|আপডেট করুন|লগইন/.test(t) && t.length <= 30) btn.classList.add("da-save-btn");
      if (/^(\+?\s*)?(নতুন পণ্য|পণ্য যোগ|যোগ করুন)/.test(t) && t.length <= 30) btn.classList.add("da-btn-orange");
      if (/^(এডিট|সম্পাদনা|edit)$/i.test(t)) btn.classList.add("da-btn-edit");
      if (/^(মুছুন|মুছে ফেলুন|ডিলিট|ছবি মুছুন|আইকন মুছুন|delete)$/i.test(t)) btn.classList.add("da-btn-delete");
      if (/^(আইকন বাছুন|আইকন বদলান)$/.test(t)) btn.classList.add("da-btn-edit");
      if (/^(বাতিল|ক্যানসেল|cancel)$/i.test(t)) btn.classList.add("da-btn-cancel");
      if (/^সক্রিয়/.test(t) && t.length <= 22) { btn.classList.add("da-btn-active"); btn.classList.remove("da-btn-inactive"); }
      if (/^নিষ্ক্রিয়/.test(t) && t.length <= 22) { btn.classList.add("da-btn-inactive"); btn.classList.remove("da-btn-active"); }
      if (/কল/.test(t) && t.length <= 20) btn.classList.add("da-btn-call");
      if (/WhatsApp/i.test(t) && t.length <= 40) btn.classList.add("da-btn-whatsapp");
    });

    /* Order filter chips, only if the existing UI already has them.
       No new filtering logic is invented here. */
    var checkedFilterParents = [];
    all("button").forEach(function (btn) {
      if (isOwn(btn) || !btn.parentElement) return;
      if (!/^(সব|নতুন|কনফার্মড|চলমান|শেষ)$/.test(textOf(btn))) return;
      var parent = btn.parentElement;
      if (checkedFilterParents.indexOf(parent) !== -1) return;
      checkedFilterParents.push(parent);
      var siblingButtons = all("button", parent);
      if (siblingButtons.length > 12) return;
      var siblings = siblingButtons.map(textOf);
      var isStatusFilter = siblings.indexOf("সব") !== -1 &&
        (siblings.indexOf("কনফার্মড") !== -1 || siblings.indexOf("চলমান") !== -1 || siblings.indexOf("শেষ") !== -1);
      if (!isStatusFilter) return;
      siblingButtons.forEach(function (chip) {
        if (isOwn(chip)) return;
        chip.classList.add("da-filter-chip");
        chip.classList.toggle("da-chip-on",
          chip.classList.contains("active") || chip.getAttribute("aria-pressed") === "true");
      });
    });
  }

  var STATUS_MAP = [
    { key: "new", pattern: /^নতুন$/ },
    { key: "confirmed", pattern: /^(কনফার্মড|কনফার্ম করা হয়েছে|নিশ্চিত)$/ },
    { key: "packing", pattern: /^(প্যাকিং)$/ },
    { key: "way", pattern: /^(রাস্তায়|ডেলিভারিতে|ডেলিভারির পথে|পথে আছে|পাঠানো হয়েছে)$/ },
    { key: "delivered", pattern: /^(ডেলিভারড|পৌঁছেছে|ডেলিভারি হয়েছে)$/ },
    { key: "cancelled", pattern: /^(বাতিল|বাতিল করা হয়েছে)$/ }
  ];

  function statusKeyFromText(t) {
    if (/^নতুন$/.test(t)) return "new";
    if (/কনফার্ম/.test(t)) return "confirmed";
    if (/প্যাকিং/.test(t)) return "packing";
    if (/ডেলিভারির পথে|রাস্তায়|ডেলিভারিতে/.test(t)) return "way";
    if (/ডেলিভারড|পৌঁছেছে/.test(t)) return "delivered";
    if (/^বাতিল/.test(t)) return "cancelled";
    return "";
  }

  function markStatuses() {
    if (activeTab !== "orders") return;
    all("span, p, div, small, strong, b").forEach(function (el) {
      if (isOwn(el) || el.children.length > 0) return;
      var t = textOf(el);
      STATUS_MAP.forEach(function (status) {
        if (status.pattern.test(t)) {
          el.classList.add("da-status-chip");
          if (el.getAttribute("data-status") !== status.key) {
            el.setAttribute("data-status", status.key);
          }
        }
      });
    });
    all("button").forEach(function (btn) {
      if (isOwn(btn)) return;
      if (btn.classList.contains("da-filter-chip")) {
        btn.classList.remove("da-status-btn", "da-status-current");
        return;
      }
      var t = textOf(btn);
      if (t.length > 32) return;
      var key = "";
      if (/^নতুন$/.test(t)) key = "new";
      else if (/কনফার্ম/.test(t)) key = "confirmed";
      else if (/প্যাকিং/.test(t)) key = "packing";
      else if (/রাস্তায়|ডেলিভারিতে|ডেলিভারির পথে/.test(t) && !/WhatsApp|SMS/i.test(t)) key = "way";
      else if (/ডেলিভারড|পৌঁছেছে|ডেলিভারি সম্পন্ন/.test(t)) key = "delivered";
      else if (/^বাতিল/.test(t)) key = "cancelled";
      if (key && (btn.closest(".da-order-card") || activeTab === "orders")) {
        btn.classList.add("da-status-btn");
        if (btn.getAttribute("data-status") !== key) {
          btn.setAttribute("data-status", key);
        }
      }
    });
  }

  /* Clicking a delivery step makes only that step the solid theme
     color right away. The record lasts a few seconds so scans do not
     flip it back before the order's own status label updates. */
  function rememberClickedStatus(btn) {
    var key = btn.getAttribute("data-status");
    if (!key || !btn.parentElement) return;
    var root = btn.closest(".da-order-card") || btn.parentElement;
    var parent = btn.parentElement;
    var now = Date.now();
    clickedStatusRecords = clickedStatusRecords.filter(function (record) {
      return record.root !== root && record.parent !== parent && now - record.at < 1500;
    });
    clickedStatusRecords.push({ root: root, parent: parent, key: key, at: now });
    setTimeout(function () { scheduleScan(0, false); }, 1600);
    all("button.da-status-btn", parent).forEach(function (other) {
      other.classList.toggle("da-status-current", other === btn);
    });
  }
  function clickedStatusForGroup(group) {
    var now = Date.now();
    var found = "";
    clickedStatusRecords = clickedStatusRecords.filter(function (record) {
      return now - record.at < 1500;
    });
    clickedStatusRecords.forEach(function (record) {
      if (record.parent === group.parent ||
          (record.root && group.parent && record.root.contains(group.parent))) {
        found = record.key;
      }
    });
    return found;
  }

  function markCurrentStatus() {
    var statusButtons = all("button.da-status-btn").filter(function (btn) { return !isOwn(btn); });
    var groups = [];
    statusButtons.forEach(function (btn) {
      var parent = btn.parentElement;
      var group = null;
      groups.forEach(function (g) { if (g.parent === parent) group = g; });
      if (!group) { group = { parent: parent, buttons: [] }; groups.push(group); }
      group.buttons.push(btn);
    });

    groups.forEach(function (group) {
      var current = clickedStatusForGroup(group);

      /* 1) Status label/chip inside the same order card. */
      if (!current && group.parent && group.parent.closest) {
        var card = group.parent.closest(".order-card, .da-order-card");
        if (card) {
          var cardChips = all(".da-status-chip", card);
          if (cardChips.length === 1) current = cardChips[0].getAttribute("data-status") || "";
        }
      }
      var node = group.parent;
      for (var depth = 0; node && depth < 7 && !current; depth++) {
        var btns = all("button.da-status-btn", node);
        if (btns.length > 6) break;
        var chips = all(".da-status-chip", node);
        if (chips.length === 1) current = chips[0].getAttribute("data-status") || "";
        node = node.parentElement;
      }

      /* 2) Original UI often disables only the current step. */
      if (!current) {
        var disabled = group.buttons.filter(function (btn) { return btn.disabled; });
        if (disabled.length === 1) current = disabled[0].getAttribute("data-status") || "";
      }

      /* 3) Pressed/active marker from the original UI. */
      if (!current) {
        group.buttons.forEach(function (btn) {
          if (!current && (btn.getAttribute("aria-pressed") === "true" ||
              btn.classList.contains("active") || btn.classList.contains("selected"))) {
            current = btn.getAttribute("data-status") || "";
          }
        });
      }

      /* 4) Plain text like: স্ট্যাটাস: প্যাকিং */
      if (!current) {
        var node2 = group.parent;
        for (var d2 = 0; node2 && d2 < 7 && !current; d2++) {
          if (all("button.da-status-btn", node2).length > 6) break;
          var m = textOf(node2).match(/স্ট্যাটাস\s*[:：]?\s*(নতুন|কনফার্মড|প্যাকিং|ডেলিভারির পথে|ডেলিভারড|বাতিল)/);
          if (m) current = statusKeyFromText(m[1]);
          node2 = node2.parentElement;
        }
      }

      group.buttons.forEach(function (btn) {
        btn.classList.toggle(
          "da-status-current",
          !!current && btn.getAttribute("data-status") === current
        );
      });
    });
  }

  function elementDepth(el) {
    var depth = 0;
    while (el && el.parentElement) { depth += 1; el = el.parentElement; }
    return depth;
  }
  function smallestOnly(candidates) {
    var kept = [];
    candidates.slice().sort(function (a, b) {
      return elementDepth(b) - elementDepth(a);
    }).forEach(function (el) {
      var containsKept = kept.some(function (other) { return el.contains(other); });
      if (!containsKept) kept.push(el);
    });
    return kept;
  }

  function markCards() {
    if (activeTab === "orders") {
      var orderCards = all(".order-card").filter(function (card) { return !isOwn(card); });
      if (!orderCards.length) {
        var blocks = all("div, li, article, section").filter(function (el) {
          return !isOwn(el) && !el.closest("form") && el.id !== "root";
        });
        orderCards = smallestOnly(blocks.filter(function (el) {
          var t = textOf(el);
          if (t.length < 20 || t.length > 1800) return false;
          var hasPhone = /(?:\+?880|0)1[3-9][0-9]{8}/.test(enDigits(t));
          var hasOrderWord = /অর্ডার নম্বর|অর্ডার নং|order/i.test(t) || /ঠিকানা/.test(t);
          var hasStatus = /নতুন|কনফার্ম|প্যাকিং|ডেলিভারির পথে|রাস্তায়|ডেলিভারড|বাতিল/.test(t);
          return hasPhone && hasOrderWord && hasStatus;
        }));
      }
      orderCards.forEach(function (card) {
        card.classList.add("da-card", "da-order-card");
        var isNew = !!card.querySelector('.da-status-chip[data-status="new"]') ||
          /স্ট্যাটাস\s*[:：]?\s*নতুন/.test(textOf(card));
        card.classList.toggle("da-order-new", isNew);
      });
      return lastProductCount;
    }

    if (activeTab !== "products") return lastProductCount;

    var productCards = all(".admin-card").filter(function (card) {
      if (isOwn(card) || card.querySelector('input[type="file"]')) return false;
      return all("button", card).some(function (b) {
        return /^(এডিট|সম্পাদনা|মুছুন|মুছে ফেলুন|ডিলিট)$/i.test(textOf(b));
      });
    });
    if (!productCards.length) {
      var productBlocks = all("div, li, article, section").filter(function (el) {
        return !isOwn(el) && !el.closest("form") && el.id !== "root";
      });
      productCards = smallestOnly(productBlocks.filter(function (el) {
        var t = textOf(el);
        if (t.length < 5 || t.length > 700) return false;
        if (el.querySelector('input[type="file"]')) return false;
        return all("button", el).some(function (b) {
          return /^(এডিট|সম্পাদনা|মুছুন|মুছে ফেলুন|ডিলিট)$/i.test(textOf(b));
        });
      }));
    }
    productCards.forEach(function (card) {
      card.classList.add("da-card", "da-product-card");
      var checkbox = card.querySelector('input[type="checkbox"]');
      var inactive = /নিষ্ক্রিয়/.test(textOf(card)) || (checkbox && !checkbox.checked);
      card.classList.toggle("da-is-inactive", !!inactive);
    });
    return productCards.length;
  }

  function markSearchAndTotal(productCount) {
    if (activeTab !== "products") return;
    var search = all("input").filter(function (input) {
      if (isOwn(input) || input.closest("form")) return false;
      var hint = ((input.getAttribute("placeholder") || "") + " " + (input.type || "")).toLowerCase();
      return /খুঁজ|সার্চ|search/.test(hint);
    })[0];

    var originalTotal = null;
    all("p, div, span, small").forEach(function (el) {
      if (!isOwn(el) && el.children.length === 0 && /মোট পণ্য/.test(textOf(el))) {
        originalTotal = el;
        el.classList.add("da-total-text");
      }
    });

    if (!search) {
      if (totalEl) { totalEl.remove(); totalEl = null; }
      return;
    }
    var wrap = search.parentElement;
    if (wrap && all("input, button", wrap).length <= 3 && wrap.getBoundingClientRect().height < 170) {
      wrap.classList.add("da-search-wrap");
    } else {
      wrap = search;
    }

    if (originalTotal) {
      if (totalEl) { totalEl.remove(); totalEl = null; }
      return;
    }
    if (activeTab !== "products") return;
    if (!totalEl) {
      totalEl = make("p", "", "da-total-text", "");
      if (wrap.parentElement) wrap.parentElement.insertBefore(totalEl, wrap.nextSibling);
    }
    var searching = !!(search.value && search.value.trim());
    setText(totalEl, searching
      ? "দেখাচ্ছে: " + bnDigits(productCount) + "টি পণ্য"
      : "মোট পণ্য: " + bnDigits(productCount) + "টি");
  }

  function markMessagesAndPhones() {
    var messageEls = activeTab === "orders"
      ? all("p, div, span, small")
      : all(".msg, .empty, p.note, small");
    messageEls.forEach(function (el) {
      if (isOwn(el) || el.children.length > 0) return;
      var t = textOf(el);
      if (!t || t.length > 180) return;
      if (/লোড হচ্ছে|অপেক্ষা করুন/.test(t) || /কোনো .* নেই|পাওয়া যায়নি|এখনো .* আসেনি/.test(t)) {
        el.classList.add("da-msg");
      } else if (/ভুল হয়েছে|ব্যর্থ|সমস্যা হয়েছে|error/i.test(t)) {
        el.classList.add("da-msg", "da-msg-error");
      } else if (/সফল|সেভ হয়েছে|সংরক্ষণ হয়েছে/.test(t)) {
        el.classList.add("da-msg", "da-msg-success");
      }
      var phone = enDigits(t).match(/(?:\+?880|0)1[3-9][0-9]{8}/);
      if (phone && t.length <= 40 && !el.closest("button, a")) {
        el.classList.add("da-phone");
        el.setAttribute("data-da-phone", phone[0]);
      }
    });
  }

  function updateBadge() {
    var badge = tabButtons.orders ? tabButtons.orders.querySelector(".da-badge") : null;
    if (!badge) return;
    var count = 0;
    var orderTabText = originalTabs.orders ? enDigits(textOf(originalTabs.orders)) : "";
    var tabMatch = orderTabText.match(/([0-9]+)/);
    if (tabMatch) count = Number(tabMatch[1]);
    if (!tabMatch) {
      if (Date.now() - lastBadgeBodyCheckAt > 15000) {
        lastBadgeBodyCheckAt = Date.now();
        lastBadgeBodyCount = 0;
        var bodyText = enDigits(textOf(adminRoot()));
        var match = bodyText.match(/([0-9]+)\s*(?:টি\s*)?নতুন\s*(?:অর্ডার)?/) ||
          bodyText.match(/নতুন অর্ডার\s*[:：]?\s*([0-9]+)/);
        if (match) lastBadgeBodyCount = Number(match[1]);
      }
      count = lastBadgeBodyCount;
    }
    setText(badge, count > 0 ? bnDigits(count) : "");
    badge.classList.toggle("da-show", count > 0);
  }


  function daClient() {
    try {
      return (typeof daSupabaseClient !== "undefined" && daSupabaseClient) ? daSupabaseClient : null;
    } catch (e) { return null; }
  }

  function showToast(text, isError) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.className = (isError ? "da-toast-error" : "da-toast-ok") + " da-show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("da-show"); }, 3400);
  }

  function sortValue(p) {
    var v = Number(p && p.sort);
    return isFinite(v) ? v : 999999;
  }
  function bySortThenId(a, b) {
    var d = sortValue(a) - sortValue(b);
    if (d !== 0) return d;
    return String(a.id) < String(b.id) ? -1 : 1;
  }
  function daCatName(c) { return c ? (c.label || c.name || c.short || "ক্যাটাগরি") : "ক্যাটাগরি"; }

  function daProductInCategory(p, cat) { if (!p || !cat) return false; var catText = String(p.category || ""); return catText === String(cat.label || "") || catText === String(cat.short || "") || String(p.category_id || "") === String(cat.id || ""); }

  function panelCategories() {
    return panelData ? panelData.categories.slice().sort(bySortThenId) : [];
  }
  function panelProductsInCategory(categoryId) {
    if (!panelData) return [];
    var cat = null;
    panelData.categories.forEach(function (c) { if (String(c.id) === String(categoryId)) cat = c; });
    return panelData.products.filter(function (p) { return cat ? daProductInCategory(p, cat) : String(p.category || "") === String(categoryId || ""); }).sort(bySortThenId);
  }
  function selectedProduct() {
    if (!panelData) return null;
    var found = null;
    panelData.products.forEach(function (p) {
      if (String(p.id) === String(selectedProductId)) found = p;
    });
    return found;
  }
  function popularProducts() {
    if (!panelData) return [];
    return panelData.products
      .filter(function (p) { return !!p[DA_POPULAR_FIELD]; })
      .sort(function (a, b) {
        var av = Number(a.popular_sort), bv = Number(b.popular_sort);
        if (!isFinite(av)) av = 999999;
        if (!isFinite(bv)) bv = 999999;
        if (av !== bv) return av - bv;
        return bySortThenId(a, b);
      });
  }

  function buildPositionPanel() {
    panelEl = make("section", "da-position-panel", "", "");
    panelEl.innerHTML =
      '<div class="da-panel-head"><h3>পণ্যের জায়গা ও জনপ্রিয়</h3>' +
      '<button type="button" class="da-panel-refresh">↻ তালিকা নতুন করো</button></div>' +
      '<p class="da-panel-note">ক্যাটাগরি আর পণ্য বেছে নাও। তারপর ঠিক করো পণ্যটা ওই ক্যাটাগরির কোথায় থাকবে।</p>' +
      '<label class="da-panel-label">১. ক্যাটাগরি বাছুন</label>' +
      '<select class="da-panel-category"></select>' +
      '<label class="da-panel-label">২. পণ্য বাছুন</label>' +
      '<select class="da-panel-product"></select>' +
      '<p class="da-panel-position"></p>' +
      '<div class="da-panel-move-row">' +
      '<button type="button" data-move="top">⬆ সবার উপরে</button>' +
      '<button type="button" data-move="middle">মাঝখানে</button>' +
      '<button type="button" data-move="bottom">⬇ একদম নিচে</button>' +
      '</div>' +
      '<button type="button" class="da-panel-popular"></button>' +
      '<p class="da-panel-popular-title">এখন জনপ্রিয়তে আছে</p>' +
      '<div class="da-panel-chips"></div>' +
      '<p class="da-panel-error"></p>' +
      '<p class="da-panel-note">নতুন পণ্য যোগ বা এডিট করার ফর্মের ভেতরেও জায়গা বেছে দেওয়া যায়। পরে বদলাতে চাইলে এখান থেকে বদলাও। জনপ্রিয়তে যে order-এ যোগ করবে, কাস্টমার সাইটে সেই order-এই দেখাবে।</p>';

    panelEl.querySelector(".da-panel-category").addEventListener("change", function (e) {
      selectedCategoryId = e.target.value;
      var list = panelProductsInCategory(selectedCategoryId);
      selectedProductId = list.length ? String(list[0].id) : "";
      panelProductSignature = "";
      renderPositionPanel();
    });
    panelEl.querySelector(".da-panel-product").addEventListener("change", function (e) {
      selectedProductId = e.target.value;
      renderPositionPanel();
    });
    panelEl.querySelector(".da-panel-refresh").addEventListener("click", function () {
      fetchPanelData(true);
    });
    all("[data-move]", panelEl).forEach(function (btn) {
      btn.addEventListener("click", function () { moveSelectedProduct(btn.getAttribute("data-move")); });
    });
    panelEl.querySelector(".da-panel-popular").addEventListener("click", function () {
      var p = selectedProduct();
      if (p) setPopular(p, !p[DA_POPULAR_FIELD]);
    });
  }

  function fetchPanelData(force) {
    var client = daClient();
    if (!client) {
      panelError = "Supabase connection পাইনি। এই পেজের screenshot আমাকে পাঠাও।";
      renderPositionPanel();
      return;
    }
    if (panelLoading) return;
    if (!force && panelData && Date.now() - panelLoadedAt < 60000) return;
    panelLoading = true;
    panelError = "";
    renderPositionPanel();
    Promise.all([
      client.from("categories").select("*"),
      client.from("products").select("*")
    ]).then(function (results) {
      panelLoading = false;
      var catRes = results[0], prodRes = results[1];
      if (catRes.error || prodRes.error) {
        panelError = "তালিকা আনা যায়নি। ↻ তালিকা নতুন করো চাপ দাও। তবু না হলে screenshot পাঠাও।";
        renderPositionPanel();
        return;
      }
      panelData = {
        categories: catRes.data || [],
        products: prodRes.data || []
      };
      panelLoadedAt = Date.now();
      try {
        var saved = JSON.parse(sessionStorage.getItem("da-position-panel") || "null");
        if (saved && saved.categoryId) selectedCategoryId = String(saved.categoryId);
        if (saved && saved.productId) selectedProductId = String(saved.productId);
      } catch (e) {}
      var cats = panelCategories();
      if (!cats.some(function (c) { return String(c.id) === String(selectedCategoryId); })) {
        selectedCategoryId = cats.length ? String(cats[0].id) : "";
      }
      var list = panelProductsInCategory(selectedCategoryId);
      if (!list.some(function (p) { return String(p.id) === String(selectedProductId); })) {
        selectedProductId = list.length ? String(list[0].id) : "";
      }
      panelCatSignature = "";
      panelProductSignature = "";
      panelChipSignature = "";
      renderPositionPanel();
    }).catch(function () {
      panelLoading = false;
      panelError = "তালিকা আনা যায়নি। ইন্টারনেট দেখে ↻ চাপ দাও।";
      renderPositionPanel();
    });
  }

  function renderPositionPanel() {
    if (!panelEl) return;
    var catSelect = panelEl.querySelector(".da-panel-category");
    var prodSelect = panelEl.querySelector(".da-panel-product");
    var posEl = panelEl.querySelector(".da-panel-position");
    var popBtn = panelEl.querySelector(".da-panel-popular");
    var chipsEl = panelEl.querySelector(".da-panel-chips");
    var errEl = panelEl.querySelector(".da-panel-error");
    setText(errEl, panelError || "");
    errEl.style.display = panelError ? "" : "none";

    if (!panelData) {
      setText(posEl, panelLoading ? "তালিকা আসছে..." : "");
      setText(popBtn, "☆ জনপ্রিয়তে যোগ করুন");
      popBtn.disabled = true;
      all("[data-move]", panelEl).forEach(function (b) { b.disabled = true; });
      return;
    }

    var cats = panelCategories();
    var catSig = cats.map(function (c) {
      return c.id + ":" + daCatName(c) + ":" + panelProductsInCategory(c.id).length;
    }).join("|");
    if (catSig !== panelCatSignature) {
      panelCatSignature = catSig;
      catSelect.innerHTML = "";
      cats.forEach(function (c) {
        var opt = document.createElement("option");
        opt.value = String(c.id);
        opt.textContent = daCatName(c) + " (" + bnDigits(panelProductsInCategory(c.id).length) + "টা পণ্য)";
        catSelect.appendChild(opt);
      });
    }
    if (catSelect.value !== String(selectedCategoryId)) catSelect.value = String(selectedCategoryId);

    var list = panelProductsInCategory(selectedCategoryId);
    var prodSig = selectedCategoryId + "|" + list.map(function (p) {
      return p.id + ":" + p.name + ":" + (p.unit || p.unit_label || "") + ":" + p.active;
    }).join("|");
    if (prodSig !== panelProductSignature) {
      panelProductSignature = prodSig;
      prodSelect.innerHTML = "";
      list.forEach(function (p, i) {
        var opt = document.createElement("option");
        opt.value = String(p.id);
        var unit = p.unit || p.unit_label || "";
        opt.textContent = bnDigits(i + 1) + ". " + p.name +
          (unit ? " (" + unit + ")" : "") +
          (p.active === false ? " (নিষ্ক্রিয়)" : "");
        prodSelect.appendChild(opt);
      });
      if (!list.length) {
        var empty = document.createElement("option");
        empty.value = "";
        empty.textContent = "এই ক্যাটাগরিতে পণ্য নেই";
        prodSelect.appendChild(empty);
      }
    }
    if (prodSelect.value !== String(selectedProductId)) prodSelect.value = String(selectedProductId);

    var p = selectedProduct();
    var index = -1;
    list.forEach(function (item, i) { if (String(item.id) === String(selectedProductId)) index = i; });
    if (p && index >= 0) {
      setText(posEl, "এখন এই ক্যাটাগরিতে " + bnDigits(index + 1) + " নম্বরে আছে, মোট " +
        bnDigits(list.length) + "টা পণ্য।" +
        (p.active === false ? " পণ্যটা নিষ্ক্রিয়, কাস্টমার এখন দেখবে না।" : ""));
    } else {
      setText(posEl, list.length ? "" : "এই ক্যাটাগরিতে এখনো পণ্য নেই।");
    }

    var noProduct = !p || panelBusy;
    all("[data-move]", panelEl).forEach(function (b) { b.disabled = noProduct; });
    popBtn.disabled = noProduct;
    if (p && p[DA_POPULAR_FIELD]) {
      setText(popBtn, "★ জনপ্রিয়তে আছে, বাদ দিতে চাপ দিন");
      popBtn.classList.add("da-panel-popular-on");
    } else {
      setText(popBtn, "☆ জনপ্রিয়তে যোগ করুন");
      popBtn.classList.remove("da-panel-popular-on");
    }

    var popular = popularProducts();
    var chipSig = popular.map(function (item) { return item.id + ":" + item.name; }).join("|");
    if (chipSig !== panelChipSignature) {
      panelChipSignature = chipSig;
      chipsEl.innerHTML = "";
      if (!popular.length) {
        var none = document.createElement("span");
        none.className = "da-panel-none";
        none.textContent = "এখনো কোনো পণ্য জনপ্রিয়তে যোগ করা হয়নি।";
        chipsEl.appendChild(none);
      }
      popular.forEach(function (item) {
        var chip = document.createElement("span");
        chip.className = "da-panel-chip";
        var label = document.createElement("span");
        label.textContent = "★ " + item.name;
        var remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "✕";
        remove.setAttribute("aria-label", item.name + " জনপ্রিয় থেকে বাদ দিন");
        remove.addEventListener("click", function () { setPopular(item, false); });
        chip.appendChild(label);
        chip.appendChild(remove);
        chipsEl.appendChild(chip);
      });
    }
  }

  function moveSelectedProduct(where) {
    var client = daClient();
    var p = selectedProduct();
    if (!client || !p || panelBusy) return;
    var list = panelProductsInCategory(selectedCategoryId);
    var currentIndex = -1;
    list.forEach(function (item, i) { if (String(item.id) === String(p.id)) currentIndex = i; });
    if (currentIndex < 0) return;
    if (list.length < 2) { showToast("এই ক্যাটাগরিতে একটাই পণ্য আছে।"); return; }
    var targetIndex = where === "top" ? 0
      : where === "bottom" ? list.length - 1
      : Math.floor((list.length - 1) / 2);
    if (targetIndex === currentIndex) {
      showToast("পণ্যটা আগেই ওই জায়গায় আছে।");
      return;
    }
    var without = list.filter(function (item) { return String(item.id) !== String(p.id); });
    without.splice(targetIndex, 0, p);
    panelBusy = true;
    renderPositionPanel();
    var chain = Promise.resolve();
    without.forEach(function (item, i) {
      var newSort = (i + 1) * 10;
      if (Number(item.sort) === newSort) return;
      chain = chain.then(function () {
        return client.from("products").update({ sort: newSort }).eq("id", item.id)
          .then(function (res) {
            if (res.error) throw res.error;
            item.sort = newSort;
          });
      });
    });
    chain.then(function () {
      panelBusy = false;
      try {
        sessionStorage.setItem("da-position-panel", JSON.stringify({
          categoryId: selectedCategoryId, productId: selectedProductId
        }));
      } catch (e) {}
      showToast("সেভ হয়েছে। নতুন order দেখাতে পেজ refresh হচ্ছে...");
      renderPositionPanel();
      setTimeout(function () { window.location.reload(); }, 1000);
    }).catch(function () {
      panelBusy = false;
      showToast("সেভ হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করো।", true);
      fetchPanelData(true);
    });
  }

  function setPopular(product, turnOn) {
    var client = daClient();
    if (!client || !product || panelBusy) return;
    var payload = {};
    payload[DA_POPULAR_FIELD] = !!turnOn;
    if (DA_POPULAR_FIELD === "is_popular") {
      if (turnOn) {
        var max = 0;
        popularProducts().forEach(function (item) {
          var v = Number(item.popular_sort);
          if (isFinite(v) && v > max) max = v;
        });
        payload.popular_sort = max + 10;
      } else {
        payload.popular_sort = null;
      }
    }
    panelBusy = true;
    renderPositionPanel();
    client.from("products").update(payload).eq("id", product.id)
      .then(function (res) {
        panelBusy = false;
        if (res.error) throw res.error;
        product[DA_POPULAR_FIELD] = !!turnOn;
        if (DA_POPULAR_FIELD === "is_popular") product.popular_sort = payload.popular_sort;
        panelChipSignature = "";
        renderPositionPanel();
        showToast(turnOn ? "জনপ্রিয়তে যোগ হয়েছে।" : "জনপ্রিয় থেকে বাদ গেছে।");
      })
      .catch(function () {
        panelBusy = false;
        renderPositionPanel();
        showToast("সেভ হয়নি। আগে Supabase SQL চালানো হয়েছে কিনা দেখো।", true);
      });
  }


  /* Position choice inside the new-product / edit-product form.
     New product: "bottom" is preselected, the owner can pick top or
     middle instead. Edit: nothing is preselected, so saving a price
     change never moves the product; picking one moves it on save.
     The choice is applied right after the form's own save succeeds,
     by rewriting products.sort inside that category only. */
  function resetFormPosition(mode, productId) {
    formPositionMode = mode;
    formPositionProductId = productId ? String(productId) : "";
    formPositionChoice = mode === "edit" ? "" : "bottom";
  }
  function normalizeText(value) {
    return enDigits(String(value == null ? "" : value))
      .replace(/\s+/g, " ").trim().toLowerCase();
  }
  function formControl(form, field) {
    if (!form) return null;
    var found = all("input, select, textarea", form).filter(function (control) {
      return !isOwn(control) && fieldKind(control) === field;
    });
    var radios = found.filter(function (control) { return control.type === "radio"; });
    if (radios.length) {
      return radios.filter(function (control) { return control.checked; })[0] || radios[0];
    }
    return found.length ? found[0] : null;
  }
  function readProductForm(form) {
    function valueOf(field) {
      var control = formControl(form, field);
      return control ? String(control.value || "").trim() : "";
    }
    var categoryControl = formControl(form, "category");
    var categoryText = "";
    if (categoryControl) {
      if (categoryControl.tagName === "SELECT" && categoryControl.selectedIndex >= 0) {
        var option = categoryControl.options[categoryControl.selectedIndex];
        categoryText = option ? textOf(option) : "";
      } else if (categoryControl.type === "radio" && categoryControl.closest("label")) {
        categoryText = textOf(categoryControl.closest("label"));
      } else {
        categoryText = String(categoryControl.value || "").trim();
      }
      categoryText = categoryText.replace(/\s*\([^)]*\)\s*$/, "").trim();
    }
    var price = valueOf("price");
    if (!price && form) {
      var sackKgControl = form.querySelector('[data-price-basis="sack-kg"]');
      var sackPriceControl = form.querySelector('[data-price-basis="sack-price"]');
      var sackKg = sackKgControl ? Number(enDigits(sackKgControl.value || "").replace(/[^0-9.]/g, "")) : NaN;
      var sackPrice = sackPriceControl ? Number(enDigits(sackPriceControl.value || "").replace(/[^0-9.]/g, "")) : NaN;
      if (sackKg > 0 && sackPrice > 0) {
        price = String(Math.round((sackPrice / sackKg) * 100) / 100);
      }
    }
    return {
      name: valueOf("name"),
      brand: valueOf("brand"),
      price: price,
      unit: valueOf("unit"),
      categoryValue: categoryControl ? String(categoryControl.value || "").trim() : "",
      categoryText: categoryText
    };
  }
  function categoryFromValues(values, categories) {
    var cats = categories || (panelData ? panelData.categories : []);
    var raw = values ? (values.categoryId || values.category_id || values.category || values.categoryText || values.categoryLabel || "") : "";
    var text = normalizeText(raw);
    if (!text) return null;
    var exact = null;
    cats.forEach(function (c) { if (String(c.id) === String(raw) || normalizeText(c.label) === text || normalizeText(c.short) === text || normalizeText(c.name) === text) exact = c; });
    if (exact) return exact;
    var prefix = null;
    cats.forEach(function (c) {
      var label = normalizeText(c.label), short = normalizeText(c.short);
      if ((label && (label.indexOf(text) === 0 || text.indexOf(label) === 0)) || (short && (short.indexOf(text) === 0 || text.indexOf(short) === 0))) prefix = c;
    });
    return prefix;
  }
  function productById(id, products) {
    var found = null;
    (products || []).forEach(function (p) {
      if (String(p.id) === String(id)) found = p;
    });
    return found;
  }
  function productScoreForValues(product, values) {
    var score = 0;
    if (values.brand && normalizeText(product.brand) === normalizeText(values.brand)) score += 2;
    var unit = product.unit || product.unit_label || "";
    if (values.unit && normalizeText(unit) === normalizeText(values.unit)) score += 2;
    var price = Number(enDigits(values.price || "").replace(/[^0-9.]/g, ""));
    if (isFinite(price) && price > 0 && Number(product.price) === price) score += 2;
    return score;
  }
  function matchProductForValues(values, products, categories) {
    var cat = categoryFromValues(values, categories);
    var candidates = (products || []).filter(function (p) {
      return normalizeText(p.name) === normalizeText(values.name) &&
        (!cat || daProductInCategory($1, $2));
    });
    if (!candidates.length) return null;
    candidates.sort(function (a, b) {
      return productScoreForValues(b, values) - productScoreForValues(a, values);
    });
    if (candidates.length === 1) return candidates[0];
    var top = productScoreForValues(candidates[0], values);
    var second = productScoreForValues(candidates[1], values);
    return top > second ? candidates[0] : null;
  }
  function buildFormPosition() {
    formPositionEl = make("div", "", "da-form-position",
      '<p class="da-form-position-label">এই ক্যাটাগরিতে পণ্যের জায়গা</p>' +
      '<p class="da-form-position-note"></p>' +
      '<div class="da-form-position-row">' +
      '<button type="button" data-form-move="top">↑ সবার উপরে</button>' +
      '<button type="button" data-form-move="middle">মাঝখানে</button>' +
      '<button type="button" data-form-move="bottom">↓ একদম নিচে</button>' +
      '</div>');
    all("[data-form-move]", formPositionEl).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var choice = btn.getAttribute("data-form-move");
        /* In edit, tapping the chosen one again goes back to
           "keep the current place". */
        if (formPositionMode === "edit" && formPositionChoice === choice) {
          formPositionChoice = "";
        } else {
          formPositionChoice = choice;
        }
        renderFormPosition(productForm());
      });
    });
  }
  function renderFormPosition(form) {
    if (!formPositionEl || !form) return;
    var values = readProductForm(form);
    var mode = isEditMode(form) ? "edit" : "new";
    var cat = categoryFromValues(values);
    var catName = cat ? daCatName($1) : values.categoryText;
    var note = "";
    if (mode === "edit") {
      if (!formPositionProductId && panelData) {
        var matched = matchProductForValues(values, panelData.products, panelData.categories);
        if (matched) formPositionProductId = String(matched.id);
      }
      var current = formPositionProductId && panelData
        ? productById(formPositionProductId, panelData.products) : null;
      if (current && cat && !daProductInCategory($1, $2)) {
        note = "ক্যাটাগরি বদলেছো। না বাছলে " + catName +
          " ক্যাটাগরির একদম নিচে যাবে।";
      } else if (current && panelData) {
        var list = panelProductsInCategory($1.category);
        var index = -1;
        list.forEach(function (item, i) {
          if (String(item.id) === String(current.id)) index = i;
        });
        var currentCat = null;
        panelData.categories.forEach(function (c) {
          if (String(c.id) === String(current.category_id)) currentCat = c;
        });
        note = "এখন " + (currentCat ? daCatName($1) : catName) + " ক্যাটাগরিতে " +
          bnDigits(index + 1) + " নম্বরে আছে। বদলাতে চাইলে বাছুন, " +
          "না বাছলে আগের জায়গায় থাকবে।";
      } else {
        note = catName
          ? catName + " ক্যাটাগরিতে কোথায় থাকবে? না বাছলে আগের জায়গায় থাকবে।"
          : "যে ক্যাটাগরি বেছেছো, তার ভেতরে কোথায় থাকবে? না বাছলে আগের জায়গায় থাকবে।";
      }
    } else {
      note = catName
        ? catName + " ক্যাটাগরিতে কোথায় থাকবে? সেভের সময় ওই জায়গায় বসবে।"
        : "যে ক্যাটাগরি বাছবে, তার ভেতরে কোথায় থাকবে? সেভের সময় ওই জায়গায় বসবে।";
    }
    var noteEl = formPositionEl.querySelector(".da-form-position-note");
    if (noteEl && noteEl.textContent !== note) noteEl.textContent = note;
    all("[data-form-move]", formPositionEl).forEach(function (btn) {
      var on = btn.getAttribute("data-form-move") === formPositionChoice;
      btn.classList.toggle("da-form-position-on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function ensureFormPosition(form) {
    try {
      if (!form || !sheetOpen) return;
      var mode = isEditMode(form) ? "edit" : "new";
      if (mode !== formPositionMode) resetFormPosition(mode, "");
      if (!panelData || Date.now() - panelLoadedAt > 60000) fetchPanelData(false);
      if (!formPositionEl) buildFormPosition();
      if (formPositionEl.parentElement !== form) {
        var saveBtn = all("button", form).filter(function (btn) {
          return !isOwn(btn) && isSaveButtonText(textOf(btn));
        })[0];
        var holder = saveBtn ? directChildOf(form, saveBtn) : null;
        if (holder && holder.parentElement === form) {
          form.insertBefore(formPositionEl, holder);
        } else {
          form.appendChild(formPositionEl);
        }
      }
      var categoryControl = formControl(form, "category");
      if (categoryControl && !categoryControl.getAttribute("data-da-position-bound")) {
        categoryControl.setAttribute("data-da-position-bound", "1");
        categoryControl.addEventListener("change", function () { scheduleScan(60); });
      }
      renderFormPosition(form);
    } catch (e) {
      /* Form position trouble must never break saving the product. */
    }
  }
  function captureFormPosition(form) {
    pendingFormPosition = null;
    if (!form) return;
    var values = readProductForm(form);
    if (!values.name) return;
    var mode = isEditMode(form) ? "edit" : "new";
    var cat = categoryFromValues(values);
    var productId = mode === "edit" ? formPositionProductId : "";
    if (mode === "edit" && !productId && panelData) {
      var matched = matchProductForValues(values, panelData.products, panelData.categories);
      if (matched) productId = String(matched.id);
    }
    var categoryChanged = false;
    if (mode === "edit" && productId && panelData && cat) {
      var before = productById(productId, panelData.products);
      if (before && !daProductInCategory($1, $2)) categoryChanged = true;
    }
    var choice = formPositionChoice || (categoryChanged ? "bottom" : "");
    if (!choice) return;
    pendingFormPosition = {
      mode: mode,
      choice: choice,
      values: values,
      categoryId: cat ? String(cat.id) : "",
      categoryName: cat ? daCatName($1) : values.categoryText,
      productId: productId,
      beforeIds: panelData
        ? panelData.products.map(function (p) { return String(p.id); }) : []
    };
    if (mode === "new") scheduleFormPositionFallback();
  }
  function scheduleFormPositionFallback() {
    formPositionFallbackTimers.forEach(function (timer) { clearTimeout(timer); });
    formPositionFallbackTimers = [3500, 8000, 15000].map(function (delay) {
      return setTimeout(function () {
        /* A brand-new product row appearing is proof the save worked,
           even if the success message was missed. */
        if (pendingFormPosition && pendingFormPosition.mode === "new") {
          applyFormPosition(true);
        }
      }, delay);
    });
  }
  function findSavedProduct(pending, products, categories) {
    if (pending.productId) {
      var byId = productById(pending.productId, products);
      if (byId) return byId;
    }
    var cat = pending.categoryId
      ? (categories || []).filter(function (c) {
          return String(c.id) === String(pending.categoryId);
        })[0]
      : categoryFromValues(pending.values, categories);
    var candidates = (products || []).filter(function (p) {
      return normalizeText(p.name) === normalizeText(pending.values.name) &&
        (!cat || daProductInCategory($1, $2));
    });
    if (pending.mode === "new" && pending.beforeIds.length) {
      var fresh = candidates.filter(function (p) {
        return pending.beforeIds.indexOf(String(p.id)) === -1;
      });
      if (fresh.length) candidates = fresh;
      else if (pending.beforeIds.length) return null;
    }
    if (!candidates.length) return null;
    candidates.sort(function (a, b) {
      var scoreDiff = productScoreForValues(b, pending.values) -
        productScoreForValues(a, pending.values);
      if (scoreDiff !== 0) return scoreDiff;
      var aTime = Date.parse(a.created_at || "") || 0;
      var bTime = Date.parse(b.created_at || "") || 0;
      if (bTime !== aTime) return bTime - aTime;
      return String(b.id) < String(a.id) ? -1 : 1;
    });
    return candidates[0];
  }
  function reorderCategoryList(list, target, where) {
    var without = list.filter(function (item) {
      return String(item.id) !== String(target.id);
    });
    var targetIndex = where === "top" ? 0
      : where === "bottom" ? without.length
      : Math.floor((list.length - 1) / 2);
    without.splice(targetIndex, 0, target);
    return without;
  }
  function positionLabel(where) {
    return where === "top" ? "সবার উপরে"
      : where === "bottom" ? "একদম নিচে" : "মাঝখানে";
  }
  function applyFormPosition(isFallback) {
    var pending = pendingFormPosition;
    if (!pending || formPositionApplying) return Promise.resolve(false);
    var client = daClient();
    if (!client) {
      if (!isFallback) {
        pendingFormPosition = null;
        showToast("পণ্য সেভ হয়েছে, কিন্তু জায়গা বদলানো যায়নি। " +
          "নিচের প্যানেল থেকে আবার চেষ্টা করো।", true);
      }
      return Promise.resolve(false);
    }
    formPositionApplying = true;
    return Promise.all([
      client.from("categories").select("*"),
      client.from("products").select("*")
    ]).then(function (results) {
      if (results[0].error || results[1].error) throw new Error("fetch failed");
      panelData = {
        categories: results[0].data || [],
        products: results[1].data || []
      };
      panelLoadedAt = Date.now();
      var target = findSavedProduct(pending, panelData.products, panelData.categories);
      if (!target) {
        formPositionApplying = false;
        if (!isFallback) {
          if (pendingFormPosition === pending) pendingFormPosition = null;
          showToast("পণ্য সেভ হয়েছে, কিন্তু কোন পণ্যটা তা চিনতে পারিনি। " +
            "নিচের প্যানেল থেকে জায়গা ঠিক করে নাও।", true);
        }
        return false;
      }
      var ordered = reorderCategoryList(
        panelProductsInCategory($1.category), target, pending.choice);
      var chain = Promise.resolve();
      ordered.forEach(function (item, i) {
        var newSort = (i + 1) * 10;
        if (Number(item.sort) === newSort) return;
        chain = chain.then(function () {
          return client.from("products").update({ sort: newSort }).eq("id", item.id)
            .then(function (res) {
              if (res.error) throw res.error;
              item.sort = newSort;
            });
        });
      });
      return chain.then(function () {
        formPositionApplying = false;
        if (pendingFormPosition === pending) pendingFormPosition = null;
        selectedCategoryId = String(target.category_id);
        selectedProductId = String(target.id);
        panelCatSignature = "";
        panelProductSignature = "";
        panelChipSignature = "";
        try {
          sessionStorage.setItem("da-position-panel", JSON.stringify({
            categoryId: selectedCategoryId, productId: selectedProductId
          }));
        } catch (e) {}
        renderPositionPanel();
        var catName = pending.categoryName;
        panelData.categories.forEach(function (c) {
          if (String(c.id) === String(target.category_id)) catName = c.name;
        });
        showToast("সেভ হয়েছে। " + (catName ? catName + " ক্যাটাগরিতে " : "") +
          positionLabel(pending.choice) + " রাখা হয়েছে।");
        setTimeout(function () {
          if (!sheetOpen && activeTab === "products") window.location.reload();
        }, 1400);
        return true;
      });
    }).catch(function () {
      formPositionApplying = false;
      if (!isFallback) {
        if (pendingFormPosition === pending) pendingFormPosition = null;
        showToast("পণ্য সেভ হয়েছে, কিন্তু জায়গা বদলানো যায়নি। " +
          "ইন্টারনেট দেখে নিচের প্যানেল থেকে আবার চেষ্টা করো।", true);
      }
      return false;
    });
  }
  function productIdFromEditButton(btn) {
    if (!panelData || !btn) return "";
    var card = btn.closest ? btn.closest(".da-product-card") : null;
    if (!card) {
      var node = btn.parentElement;
      for (var depth = 0; node && depth < 6; depth++) {
        if (textOf(node).length <= 700 && /মুছুন|ডিলিট/.test(textOf(node))) {
          card = node;
          break;
        }
        node = node.parentElement;
      }
    }
    if (!card) return "";
    var cardText = textOf(card);
    var candidates = panelData.products.filter(function (p) {
      return p.name && cardText.indexOf(p.name) !== -1;
    });
    if (!candidates.length) return "";
    candidates.sort(function (a, b) {
      return String(b.name).length - String(a.name).length;
    });
    if (candidates.length > 1 &&
        String(candidates[0].name).length === String(candidates[1].name).length &&
        String(candidates[0].id) !== String(candidates[1].id)) {
      return "";
    }
    return String(candidates[0].id);
  }

  function ensurePositionPanel() {
    try {
      if (activeTab !== "products" || sheetOpen) {
        if (panelEl) panelEl.style.display = "none";
        return;
      }
      var shouldShow = document.body.classList.contains("da-has-tabs") &&
        activeTab === "products" && !sheetOpen;
      var anchor = document.querySelector(".da-search-wrap") ||
        document.querySelector(".da-product-card");
      if (!shouldShow || !anchor || !anchor.parentElement) {
        if (panelEl) panelEl.style.display = "none";
        return;
      }
      if (!panelEl) buildPositionPanel();
      panelEl.style.display = "";
      if (panelEl.parentElement !== anchor.parentElement ||
          panelEl.previousElementSibling !== anchor) {
        anchor.parentElement.insertBefore(panelEl, anchor.nextSibling);
      }
      if (!panelData || Date.now() - panelLoadedAt > 60000) fetchPanelData(false);
      else renderPositionPanel();
    } catch (e) {
      /* Panel trouble must never break the rest of the admin. */
    }
  }

  function scan(heavy) {
    if (!document.body || !header) return;
    findTabs();
    findHeaderPieces();
    var form = productForm();
    markProductFields(form);
    ensureFormPosition(form);
    if (sheetOpen && form && !form.classList.contains("da-sheet")) {
      form.classList.add("da-sheet");
      sheetTitle.textContent = isEditMode(form) ? "পণ্য এডিট" : "নতুন পণ্য";
    }
    if (sheetOpen && !form) closeSheet(false);
    markButtons();
    if (activeTab === "orders") markStatuses();
    var productCount = lastProductCount;
    if (heavy) {
      productCount = markCards();
      lastProductCount = productCount;
      if (activeTab === "orders") markStatuses();
    }
    if (activeTab === "orders") markCurrentStatus();
    if (heavy) {
      if (activeTab === "products") {
        markSearchAndTotal(productCount);
        markFilePickers();
      }
      markMessagesAndPhones();
    }
    ensurePositionPanel();
    checkSaveResult();
    updateBadge();
    fab.classList.toggle(
      "da-show",
      document.body.classList.contains("da-has-tabs") && activeTab === "products" && !sheetOpen
    );
  }

  function checkSaveResult() {
    if (!awaitingSave || !toastEl) return;
    var msgEl = all(".msg").filter(function (el) { return !isOwn(el); })[0];
    if (!msgEl) return;
    var t = textOf(msgEl);
    if (!t || t === msgBeforeSave) return;
    awaitingSave = false;
    if (msgEl.classList.contains("err")) {
      pendingFormPosition = null;
    } else if (pendingFormPosition) {
      applyFormPosition(false);
    }
    toastEl.textContent = t;
    toastEl.className = msgEl.classList.contains("err") ? "da-toast-error da-show" : "da-toast-ok da-show";
    setTimeout(function () { toastEl.classList.remove("da-show"); }, 3200);
    if (!msgEl.classList.contains("err") && sheetOpen) {
      setTimeout(function () { closeSheet(false); }, 900);
    }
  }

  function isTyping() {
    var el = document.activeElement;
    if (!el || isOwn(el)) return false;
    if (!/INPUT|TEXTAREA|SELECT/.test(el.tagName || "")) return false;
    return !/checkbox|radio|file|button|submit|hidden/.test(el.type || "");
  }

  function scheduleScan(delay, heavy) {
    if (!heavy) {
      clearTimeout(scanTimer);
      scanTimer = setTimeout(function () {
        if (document.hidden) return;
        if (window.requestAnimationFrame) {
          window.requestAnimationFrame(function () { scan(false); });
        } else {
          scan(false);
        }
      }, delay || 0);
      return;
    }
    pendingHeavyScan = true;
    clearTimeout(heavyScanTimer);
    heavyScanTimer = setTimeout(function () {
      if (document.hidden) {
        scheduleScan(1000, true);
        return;
      }
      if (isTyping()) {
        scheduleScan(700, true);
        return;
      }
      var run = function () {
        if (document.hidden) { scheduleScan(1000, true); return; }
        if (isTyping()) { scheduleScan(700, true); return; }
        pendingHeavyScan = false;
        scan(true);
      };
      if (window.requestIdleCallback) {
        window.requestIdleCallback(run, { timeout: 350 });
      } else if (window.requestAnimationFrame) {
        window.requestAnimationFrame(run);
      } else {
        run();
      }
    }, delay == null ? 160 : delay);
  }

  document.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("button") : null;
    if (btn && !isOwn(btn)) {
      var btnText = textOf(btn);
      var openForm = sheetOpen ? productForm() : null;
      if (openForm && openForm.contains(btn) && isSaveButtonText(btnText)) {
        var currentMsg = all(".msg").filter(function (el) { return !isOwn(el); })[0];
        msgBeforeSave = currentMsg ? textOf(currentMsg) : "";
        awaitingSave = true;
        captureFormPosition(openForm);
      }
      if (/^(এডিট|সম্পাদনা|edit)$/i.test(btnText)) {
        activeTab = "products";
        resetFormPosition("edit", productIdFromEditButton(btn));
        setTimeout(function () { openSheetSoon(false); }, 260);
      } else if (/^(?:\+\s*)?নতুন পণ্য$/.test(btnText)) {
        resetFormPosition("new", "");
      }
      if (btn.classList.contains("da-status-btn")) {
        rememberClickedStatus(btn);
      }
      if (btn.classList.contains("da-filter-chip") && btn.parentElement) {
        all(".da-filter-chip", btn.parentElement).forEach(function (chip) {
          chip.classList.toggle("da-chip-on", chip === btn);
        });
      }
    }
    var phoneEl = e.target.closest ? e.target.closest(".da-phone") : null;
    if (phoneEl && !e.target.closest("button, a")) {
      var number = phoneEl.getAttribute("data-da-phone");
      if (number) {
        e.preventDefault();
        e.stopPropagation();
        window.location.href = "tel:" + number;
      }
    }
  }, true);

  function start() {
    buildChrome();
    scan(true);
    setTimeout(function () { scan(false); }, 600);
    var observer = new MutationObserver(function (mutations) {
      var relevant = mutations.some(function (m) {
        if (m.target && m.target.closest && m.target.closest("[data-da-own]")) return false;
        var nodes = [];
        Array.prototype.forEach.call(m.addedNodes || [], function (n) { nodes.push(n); });
        Array.prototype.forEach.call(m.removedNodes || [], function (n) { nodes.push(n); });
        var ownOnly = nodes.length > 0 && nodes.every(function (n) {
          return n.nodeType === 1 && n.hasAttribute("data-da-own");
        });
        return !ownOnly;
      });
      if (relevant) {
        scheduleScan(0, false);
        scheduleScan(160, true);
      }
    });
    observer.observe(adminRoot(), { childList: true, subtree: true });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        scheduleScan(0, false);
        scheduleScan(160, true);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();

/* DUARE V30 TIMER FOLLOWUP START */
/* DUARE V30.4 telegram timer alert */
;(function () {
  'use strict';
  var STEPS = [
    { label: 'Order confirm', detail: 'মোট টাকা ও পৌঁছানোর সময় জানানো', status: 'packing' },
    { label: 'পাইকারিকে list পাঠানো', detail: 'list ঠিকমতো গেছে কিনা দেখা', status: 'packing' },
    { label: 'মাল তোলা', detail: 'ওজন, expiry date, list মিলিয়ে দেখা', status: 'out_for_delivery' },
    { label: 'রাস্তায় পৌঁছানো', detail: 'বের হওয়ার সময় customer কে জানানো', status: 'out_for_delivery' },
    { label: 'দরজায় পৌঁছে দেওয়া', detail: 'টাকা নেওয়া, ধন্যবাদ জানানো', status: 'delivered' }
  ];
  var OFFSETS = [3, 4, 13, 25, 30];
  var STARTS = [0, 3, 4, 13, 25];
  var STATUS_LABEL = { new: 'নতুন', confirmed: 'কনফার্মড', packing: 'প্যাকিং', out_for_delivery: 'ডেলিভারির পথে', delivered: 'ডেলিভারড', cancelled: 'বাতিল' };
  var DEFAULT_MESSAGE = 'প্রিয় গ্রাহক, আজকের order-এ সব ঠিক ছিল তো? কোনো সমস্যা হলে জানাবেন। ধন্যবাদ।';

  function parseTime(v) { var t = v ? Date.parse(v) : NaN; return isFinite(t) ? t : null; }
  function bn(v) { return String(v).replace(/[0-9]/g, function (d) { return '০১২৩৪৫৬৭৮৯'[Number(d)]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function targetTime(order) {
    var t = parseTime(order.timer_target_at);
    if (t) return t;
    var c = parseTime(order.created_at) || Date.now();
    return c + 30 * 60000;
  }
  function deadlines(order) {
    var created = parseTime(order.created_at) || Date.now();
    var target = targetTime(order);
    var d = (target - created) / 60000;
    var out;
    if (d > 30) {
      out = [created + 3 * 60000, target - 26 * 60000, target - 17 * 60000, target - 5 * 60000, target];
    } else if (d > 0) {
      out = OFFSETS.map(function (off) { return created + off * (d / 30) * 60000; });
    } else {
      out = OFFSETS.map(function () { return target; });
    }
    for (var i = 1; i < out.length; i++) if (out[i] < out[i - 1]) out[i] = out[i - 1];
    return out;
  }
  function windowStarts(order) {
    var created = parseTime(order.created_at) || Date.now();
    var target = targetTime(order);
    var d = (target - created) / 60000;
    if (d > 30) return [created, target - 30 * 60000, target - 26 * 60000, target - 17 * 60000, target - 5 * 60000];
    if (d > 0) return STARTS.map(function (off) { return created + off * (d / 30) * 60000; });
    return STARTS.map(function () { return target; });
  }
  function impliedStep(status) {
    if (status === 'delivered') return 5;
    if (status === 'cancelled') return -1;
    if (status === 'confirmed' || status === 'packing') return 1;
    if (status === 'out_for_delivery') return 3;
    return 0;
  }
  function currentStep(order) {
    if (order.status === 'delivered') return 5;
    if (order.status === 'cancelled') return -1;
    if (order.timer_step !== null && order.timer_step !== undefined && order.timer_step !== '') {
      var s = Number(order.timer_step);
      if (isFinite(s)) return Math.max(0, Math.min(5, s));
    }
    return impliedStep(order.status);
  }
  function stepDoneAt(order, step) {
    var m = order.timer_step_done_at || {};
    return parseTime(m[String(step)] || m[step]);
  }
  function effectiveStart(order, step) {
    var ws = windowStarts(order)[step];
    if (step === 0) return ws;
    var prev = stepDoneAt(order, step - 1);
    return prev ? Math.max(ws, prev) : ws;
  }
  function colorState(deadline, now, yellowMinutes) {
    if (now >= deadline) return 'red';
    if (deadline - now <= yellowMinutes * 60000) return 'yellow';
    return 'green';
  }
  function dhakaParts(ts) {
    var d = new Date(ts + 6 * 3600000);
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, da: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() };
  }
  function dhakaWallToTs(str) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(str || '');
    if (!m) return null;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 6, +m[5]);
  }
  function tsToDhakaWall(ts) {
    var p = dhakaParts(ts);
    return p.y + '-' + pad(p.mo) + '-' + pad(p.da) + 'T' + pad(p.h) + ':' + pad(p.mi);
  }
  function fmtTime(ts) {
    if (!ts) return '';
    var p = dhakaParts(ts);
    var suffix = p.h < 6 ? 'রাত' : p.h < 12 ? 'সকাল' : p.h < 16 ? 'দুপুর' : p.h < 19 ? 'বিকাল' : 'রাত';
    var h12 = p.h % 12; if (h12 === 0) h12 = 12;
    return suffix + ' ' + bn(h12) + ':' + bn(pad(p.mi));
  }
  function fmtDateTime(ts) {
    if (!ts) return '';
    var p = dhakaParts(ts);
    return bn(p.da) + '/' + bn(p.mo) + ' ' + fmtTime(ts);
  }
  function fmtDuration(ms) {
    var neg = ms < 0;
    var total = Math.floor(Math.abs(ms) / 1000);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var text = h > 0 ? h + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
    return (neg ? '-' : '') + bn(text);
  }
  function followupPeriod(now) {
    var p = dhakaParts(now);
    var end = Date.UTC(p.y, p.mo - 1, p.da, 20 - 6, 0);
    var start = end - 24 * 3600000;
    return { start: start, end: end, prevStart: start - 7 * 24 * 3600000, dateKey: p.y + '-' + pad(p.mo) + '-' + pad(p.da) };
  }
  function isNight(ts) { var h = dhakaParts(ts).h; return h >= 20 || h < 6; }
  function phoneIntl(phone) {
    var d = String(phone || '').replace(/\D/g, '');
    if (d.indexOf('880') === 0) return d;
    if (d.indexOf('01') === 0) return '88' + d;
    if (d.indexOf('1') === 0 && d.length === 10) return '880' + d;
    return d;
  }
  function completedAt(order) {
    return parseTime(order.timer_completed_at) || (order.status === 'delivered' ? parseTime(order.status_updated_at) : null);
  }
  function endedAt(order) {
    if (order.status === 'delivered') return completedAt(order);
    if (order.status === 'cancelled') return parseTime(order.cancelled_at) || parseTime(order.status_updated_at);
    return null;
  }
  function orderLabel(order) {
    var v = order.order_no || order.serial_no || order.id;
    v = String(v);
    return v.charAt(0) === '#' ? v : '#' + v;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { deadlines: deadlines, windowStarts: windowStarts, currentStep: currentStep, impliedStep: impliedStep, colorState: colorState, followupPeriod: followupPeriod, isNight: isNight, phoneIntl: phoneIntl, dhakaWallToTs: dhakaWallToTs, tsToDhakaWall: tsToDhakaWall, targetTime: targetTime };
  }
  if (typeof document === 'undefined') return;
  var client = (typeof daSupabaseClient !== 'undefined') ? daSupabaseClient : null;
  if (!client) return;

  var state = {
    session: null, active: [], finished: [], settings: null, failures: [],
    sqlReady: true, message: DEFAULT_MESSAGE, messageDirty: false,
    alertOn: false, audioCtx: null, alerts: [], shown: {}, ackLocal: {},
    editingNote: {}, editingTime: {}, lastStatus: {}, fetching: false,
    testSent: false, notice: '', fetchQueued: false, lastTopic: '', busy: {}, fetchTimer: null, loaded: false, authChecked: false, sessionMissing: false
  };
  try {
    state.alertOn = localStorage.getItem('da-v30-alert-on') === '1';
    state.shown = JSON.parse(localStorage.getItem('da-v30-shown') || '{}');
  } catch (e) {}

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function saveShown() {
    try {
      var cutoff = Date.now() - 2 * 24 * 3600000;
      Object.keys(state.shown).forEach(function (k) { if (state.shown[k] < cutoff) delete state.shown[k]; });
      localStorage.setItem('da-v30-shown', JSON.stringify(state.shown));
    } catch (e) {}
  }

  var style = document.createElement('style');
  style.textContent = [
    '#da-v30-timer,#da-v30-follow{grid-column:1/-1;width:100%;box-sizing:border-box;background:#fff;border:1px solid #c9d8e8;border-radius:18px;padding:14px;margin:12px 0;color:#102A4A;font-family:system-ui,sans-serif}',
    '#da-v30-timer h3,#da-v30-follow h3{margin:0 0 6px;font-size:18px}',
    '.da-v30-sub{margin:0 0 10px;color:#5b6b7f;font-size:13px;line-height:1.5}',
    '.da-v30-warn{background:#e8eff6;border:1px solid #e8eff6;color:#16365e;border-radius:12px;padding:10px;margin:8px 0;font-size:13px;line-height:1.5}',
    '.da-v30-ok{background:#e8eff6;border:1px solid #c9d8e8;color:#102a4a;border-radius:12px;padding:10px;margin:8px 0;font-size:13px;line-height:1.5}',
    '.da-v30-box{background:#e8eff6;border:1px solid #c9d8e8;border-radius:14px;padding:10px;margin:8px 0}',
    '.da-v30-order{border:1px solid #e5e7eb;border-left:6px solid #3d6184;border-radius:14px;padding:10px;margin:10px 0;background:#fff}',
    '.da-v30-order.yellow{border-left-color:#3d6184}.da-v30-order.red{border-left-color:#3d6184}',
    '.da-v30-head{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between}',
    '.da-v30-badge{background:#102A4A;color:#fff;border-radius:999px;padding:3px 9px;font-size:12px}',
    '.da-v30-night{background:#16365e;color:#fff;border-radius:999px;padding:3px 9px;font-size:12px}',
    '.da-v30-timers{display:grid;grid-template-columns:1fr 1.4fr;gap:8px;margin:10px 0}',
    '.da-v30-timerbox{border-radius:12px;padding:9px;background:#e8eff6;border:1px solid #e8eff6}',
    '.da-v30-timerbox.yellow{background:#e8eff6;border-color:#c9d8e8}.da-v30-timerbox.red{background:#e8eff6;border-color:#e8eff6}',
    '.da-v30-timerbox small{display:block;color:#5b6b7f;font-size:12px;line-height:1.4}',
    '.da-v30-timerbox b{display:block;font-size:20px;margin:2px 0}',
    '.da-v30-steps{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}',
    '.da-v30-step{font-size:11px;border-radius:999px;padding:4px 8px;background:#f1f5f9;color:#64748b}',
    '.da-v30-step.done{background:#e8eff6;color:#102a4a}.da-v30-step.now{background:#102A4A;color:#fff;font-weight:700}',
    '.da-v30-note{background:#e8eff6;border:1px solid #c9d8e8;border-radius:10px;padding:8px;margin:8px 0;font-size:13px;line-height:1.5}',
    '.da-v30-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
    '.da-v30-btns button{flex:1 1 135px}',
    '.da-v30-btns a{flex:1 1 135px;display:flex}.da-v30-btns a button{width:100%}',
    '#da-v30-timer button,#da-v30-follow button,.da-v30-alert button{min-height:44px;border:0;border-radius:12px;padding:10px 14px;background:#eef2f7;color:#102A4A;font-weight:700;font-size:14px;cursor:pointer}',
    '#da-v30-timer button.primary,#da-v30-follow button.primary,.da-v30-alert button.primary{background:#3d6184;color:#fff}',
    '#da-v30-timer button.navy,#da-v30-follow button.navy{background:#102A4A;color:#fff}',
    '#da-v30-timer button.danger{background:#e8eff6;color:#16365e}',
    '.da-v30-input{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:12px;padding:11px;font-size:15px;margin:6px 0;background:#fff;color:#102A4A}',
    '.da-v30-follow-row{border:1px solid #e5e7eb;border-radius:14px;padding:10px;margin:10px 0}',
    '.da-v30-follow-row.done{opacity:.72;background:#e8eff6}',
    '.da-v30-small{font-size:13px;color:#5b6b7f;line-height:1.55}',
    '#da-v30-alerts{position:fixed;top:78px;left:10px;right:10px;z-index:99999;font-family:system-ui,sans-serif;pointer-events:none}',
    '#da-v30-alerts:empty{display:none}',
    '.da-v30-alert{pointer-events:auto;background:#102A4A;color:#fff;border-radius:16px;padding:12px;margin-bottom:8px;box-shadow:0 10px 30px rgba(0,0,0,.25)}',
    '.da-v30-alert.red{background:#16365e}.da-v30-alert.yellow{background:#16365e}',
    '.da-v30-alert b{font-size:16px}.da-v30-alert p{margin:5px 0;line-height:1.5}',
    '.da-v30-mini{margin:0 0 12px;padding:10px 12px;border-radius:12px;background:#e8eff6;border:1px solid #e8eff6;color:#102A4A;font-family:system-ui,sans-serif;font-size:14px;font-weight:700;line-height:1.5}',
    '.da-v30-mini.yellow{background:#e8eff6;border-color:#c9d8e8}.da-v30-mini.red{background:#e8eff6;border-color:#e8eff6;color:#16365e}',
    '@media(max-width:520px){.da-v30-timers{grid-template-columns:1fr 1fr}.da-v30-timerbox b{font-size:17px}}'
  ].join('\n');
  document.head.appendChild(style);

  var alertBox = document.createElement('div'); alertBox.id = 'da-v30-alerts';
  var timerPanel = document.createElement('section'); timerPanel.id = 'da-v30-timer';
  var followPanel = document.createElement('section'); followPanel.id = 'da-v30-follow';
  document.body.appendChild(alertBox);

  function captureInputs(panel) {
    var values = {}, focusKey = null, selStart = null, selEnd = null;
    panel.querySelectorAll('[data-preserve]').forEach(function (el) {
      values[el.getAttribute('data-preserve')] = el.value;
      if (document.activeElement === el) {
        focusKey = el.getAttribute('data-preserve');
        try { selStart = el.selectionStart; selEnd = el.selectionEnd; } catch (e) {}
      }
    });
    return { values: values, focusKey: focusKey, selStart: selStart, selEnd: selEnd };
  }
  function restoreInputs(panel, saved) {
    panel.querySelectorAll('[data-preserve]').forEach(function (el) {
      var k = el.getAttribute('data-preserve');
      if (Object.prototype.hasOwnProperty.call(saved.values, k)) el.value = saved.values[k];
      if (saved.focusKey === k) {
        try { el.focus(); } catch (e) {}
        try { if (saved.selStart !== null) el.setSelectionRange(saved.selStart, saved.selEnd); } catch (e) {}
      }
    });
  }
  function testStorageKey(topic) { return 'da-v30-test-ok:' + String(topic || '').slice(-8); }
  function loadTestSent(topic) {
    try { return !!topic && localStorage.getItem(testStorageKey(topic)) === '1'; } catch (e) { return false; }
  }
  function saveTestSent(topic) {
    try { if (topic) localStorage.setItem(testStorageKey(topic), '1'); } catch (e) {}
  }
  function clearTestSent(topic) {
    try { if (topic) localStorage.removeItem(testStorageKey(topic)); } catch (e) {}
  }
  function setPanel(panel, html) {
    var saved = captureInputs(panel);
    if (panel._lastHtml === html) return;
    panel._lastHtml = html;
    panel.innerHTML = html;
    restoreInputs(panel, saved);
  }

  function timerOrders() {
    return state.active.filter(function (o) { return o.timer_enabled === true || o.timer_enabled === 'true' || o.timer_enabled === 1; });
  }
  function followLists(now) {
    var period = followupPeriod(now || Date.now());
    var delivered = state.finished.filter(function (o) { return o.status === 'delivered'; });
    var today = [], prev = [], missing = [];
    delivered.forEach(function (o) {
      var done = completedAt(o);
      if (!done) { missing.push(o); return; }
      if (done >= period.start && done < period.end) today.push(o);
      else if (done < period.start && done >= period.prevStart && !o.followup_done_at) prev.push(o);
    });
    today.sort(function (a, b) { return completedAt(a) - completedAt(b); });
    prev.sort(function (a, b) { return completedAt(a) - completedAt(b); });
    return { period: period, today: today, prev: prev, missing: missing,
      remaining: today.filter(function (o) { return !o.followup_done_at; }).length };
  }

  function renderTimer() {
    var now = Date.now();
    var orders = timerOrders();
    var html = '<h3>⏱ Order Delivery Timer</h3>';
    if (!state.loaded) {
      html += '<p class="da-v30-sub">' + (state.sessionMissing ? 'Login session পাওয়া যাচ্ছে না। Page refresh করো, না হলে আবার login করো।' : 'Timer load হচ্ছে...') + '</p>';
      setPanel(timerPanel, html);
      return;
    }
    html += '<p class="da-v30-sub">চলমান timer: <b>' + bn(orders.length) + 'টা</b>। ধাপ শেষ হলে সম্পন্ন চাপো।</p>';
    if (state.settings && !state.settings.ntfy_enabled) {
      html += '<div class="da-v30-warn"><b>Server alert বন্ধ আছে।</b> Admin app বন্ধ থাকলে phone এ alert আসবে না। নিচে Telegram test করে server alert চালু করো।</div>';
    }
    if (!state.sqlReady) html += '<div class="da-v30-warn">আগে v30 SQL Run করো। SQL ছাড়া timer, note আর tick save হবে না।</div>';
    if (state.notice) html += '<div class="da-v30-ok">' + esc(state.notice) + '</div>';
    if (state.failures.length) {
      html += '<div class="da-v30-warn">Telegram alert পাঠানো ব্যর্থ হয়েছে: ' + state.failures.map(function (f) {
        return esc(f.alert_type || 'alert') + ' (' + esc(fmtDateTime(parseTime(f.created_at))) + ')';
      }).join(', ') + '</div>';
    }
    html += '<div class="da-v30-btns"><button type="button" class="navy" data-v30-action="enable-alert">' +
      (state.alertOn ? '🔔 Alert চালু আছে, আবার test করো' : '🔔 Alert চালু করুন') + '</button></div>';

    var serverOn = !!(state.settings && state.settings.ntfy_enabled);
    html += '<div class="da-v30-box"><b>Phone alert (Telegram)</b>' +
      '<p class="da-v30-small">Server alert: <b>' + (serverOn ? 'চালু' : 'বন্ধ') + '</b>। Timer এর warn আর late alert Telegram bot এ যাবে। Phone lock বা browser বন্ধ থাকলেও যাবে।</p>' +
      '<div class="da-v30-btns"><button type="button" data-v30-action="ntfy-test">Test notification পাঠাও</button>';
    if (!serverOn) {
      html += '<button type="button" class="primary" data-v30-action="ntfy-enable"' + (state.testSent ? '' : ' disabled style="opacity:.45"') + '>Test পেয়েছি, server alert চালু করো</button>';
    } else {
      html += '<button type="button" class="danger" data-v30-action="ntfy-disable">Server alert বন্ধ করো</button>';
    }
    html += '</div>';
    if (!state.testSent && !serverOn) html += '<p class="da-v30-small">আগে test পাঠাও। Telegram এ test পেলে তবেই server alert চালু করার button খুলবে।</p>';
    html += '</div>';

    if (!orders.length) html += '<p class="da-v30-sub">এখন timer চলা কোনো order নেই। Update এর আগের চলমান order এ timer চলবে না।</p>';
    orders.forEach(function (o) {
      var step = currentStep(o);
      var target = targetTime(o);
      var dls = deadlines(o);
      var dl = step >= 0 && step < 5 ? dls[step] : target;
      var start = step >= 0 && step < 5 ? effectiveStart(o, step) : now;
      var waiting = step > 0 && step < 5 && now < start;
      var c1 = colorState(target, now, 5);
      var c2 = waiting ? 'green' : colorState(dl, now, 1);
      var rowColor = c2 === 'red' || c1 === 'red' ? 'red' : (c2 === 'yellow' || c1 === 'yellow' ? 'yellow' : 'green');
      html += '<div class="da-v30-order ' + rowColor + '">';
      html += '<div class="da-v30-head"><b>' + esc(orderLabel(o)) + '</b><span>' + esc(o.name || '') + ' · ' + esc(o.phone || '') + '</span>' +
        '<span class="da-v30-badge">' + esc(STATUS_LABEL[o.status] || o.status) + '</span></div>';
      if (o.address) html += '<div class="da-v30-small">' + esc(o.address) + '</div>';
      html += '<div class="da-v30-timers">' +
        '<div class="da-v30-timerbox ' + c1 + '"><small>Timer 1, মোট বাকি</small><b data-t1="' + o.id + '">--:--</b><small>দরজায়: ' + esc(fmtDateTime(target)) + '</small></div>' +
        '<div class="da-v30-timerbox ' + c2 + '"><small>Timer 2, এখনকার ধাপ</small><b>' + esc(step >= 0 && step < 5 ? STEPS[step].label : '') + '</b>' +
        '<span data-t2="' + o.id + '">বাকি --:--</span>' +
        '<small>' + esc(step >= 0 && step < 5 ? STEPS[step].detail : '') + ' · শেষ: ' + esc(fmtTime(dl)) + '</small></div></div>';
      if (waiting) html += '<div class="da-v30-small">অপেক্ষা। কাজ শুরু হবে ' + esc(fmtDateTime(start)) + '।</div>';
      if (!waiting && now > dl) html += '<div class="da-v30-warn">' + (now - dl < 60000 ? '১ মিনিটের কম দেরি' : bn(Math.floor((now - dl) / 60000)) + ' মিনিট দেরি') + '</div>';
      html += '<div class="da-v30-steps">' + STEPS.map(function (s, i) {
        var cls = i < step ? 'done' : i === step ? 'now' : '';
        var mark = i < step ? '✓ ' : '';
        return '<span class="da-v30-step ' + cls + '">' + mark + bn(i + 1) + '. ' + esc(s.label) + ' ' + esc(fmtTime(dls[i])) + '</span>';
      }).join('') + '</div>';
      if (o.note) html += '<div class="da-v30-note"><b>গ্রাহকের note:</b> ' + esc(o.note) + '</div>';
      if (o.admin_note) html += '<div class="da-v30-note"><b>আমার note:</b> ' + esc(o.admin_note) + '</div>';
      html += '<div class="da-v30-btns">' +
        '<button type="button" class="primary" data-v30-action="complete" data-id="' + o.id + '">✓ ' + esc(step >= 0 && step < 5 ? STEPS[step].label : '') + ' সম্পন্ন</button>' +
        '<button type="button" data-v30-action="toggle-time" data-id="' + o.id + '">সময় বদলান</button>' +
        '<button type="button" data-v30-action="toggle-note" data-id="' + o.id + '">' + (o.admin_note ? 'Note বদলান' : 'Note যোগ করো') + '</button></div>';
      if (state.editingTime[o.id]) {
        html += '<div class="da-v30-box"><b>Delivery সময় বদলান</b>' +
          '<input type="datetime-local" class="da-v30-input" data-preserve="time-' + o.id + '" value="' + tsToDhakaWall(target) + '">' +
          '<div class="da-v30-btns"><button type="button" class="primary" data-v30-action="save-time" data-id="' + o.id + '">সময় save করো</button>' +
          '<button type="button" data-v30-action="clear-time" data-id="' + o.id + '">আগের ৩০ মিনিটে ফেরত</button></div></div>';
      }
      if (state.editingNote[o.id]) {
        html += '<div class="da-v30-box"><b>আমার note</b>' +
          '<textarea class="da-v30-input" rows="2" data-preserve="note-' + o.id + '" placeholder="যেমন: রাত ৯টায় দিতে হবে">' + esc(o.admin_note || '') + '</textarea>' +
          '<div class="da-v30-btns"><button type="button" class="primary" data-v30-action="save-note" data-id="' + o.id + '">Note save করো</button>' +
          (o.admin_note ? '<button type="button" class="danger" data-v30-action="delete-note" data-id="' + o.id + '">Note delete করো</button>' : '') + '</div></div>';
      }
      html += '</div>';
    });

    var period = followupPeriod(now);
    var doneRows = state.finished.filter(function (o) {
      var end = endedAt(o);
      return end && end >= period.start && end < period.end + 12 * 3600000;
    }).slice(-10).reverse();
    if (doneRows.length) {
      html += '<div class="da-v30-box"><b>শেষ হওয়া order</b>';
      doneRows.forEach(function (o) {
        var end = endedAt(o);
        var created = parseTime(o.created_at);
        var target = targetTime(o);
        var scheduled = target - created > 30 * 60000 + 1000;
        var text;
        if (o.status === 'cancelled') text = 'বাতিল, মোট ' + bn(Math.max(0, Math.round((end - created) / 60000))) + ' মিনিট';
        else if (scheduled) text = end <= target ? 'সময়মতো' : bn(Math.ceil((end - target) / 60000)) + ' মিনিট দেরি';
        else text = 'মোট ' + bn(Math.max(0, Math.round((end - created) / 60000))) + ' মিনিট' + (end > target ? ', ' + bn(Math.ceil((end - target) / 60000)) + ' মিনিট দেরি' : ', সময়মতো');
        html += '<div class="da-v30-small">' + esc(orderLabel(o)) + ' ' + esc(o.name || '') + ' · ' + esc(STATUS_LABEL[o.status] || o.status) + ' · ' + esc(text) + ' · ' + esc(fmtTime(end)) + '</div>';
      });
      html += '</div>';
    }
    setPanel(timerPanel, html);
    updateCountdowns();
  }

  function followRow(o, isPrev) {
    var done = completedAt(o);
    var intl = phoneIntl(o.phone);
    var msg = encodeURIComponent(state.message || DEFAULT_MESSAGE);
    var ticked = !!o.followup_done_at;
    var html = '<div class="da-v30-follow-row' + (ticked ? ' done' : '') + '">';
    html += '<div class="da-v30-head"><b>' + esc(orderLabel(o)) + '</b><span>' + esc(o.name || '') + ' · ' + esc(o.phone || '') + '</span>';
    if (done && isNight(done)) html += '<span class="da-v30-night">রাতের order</span>';
    if (isPrev) html += '<span class="da-v30-badge">আগের বাকি</span>';
    html += '</div>';
    html += '<div class="da-v30-small">Delivery শেষ: ' + (done ? esc(fmtDateTime(done)) : '<b>সময় save নেই</b>') + '</div>';
    if (o.admin_note) html += '<div class="da-v30-note"><b>আমার note:</b> ' + esc(o.admin_note) + '</div>';
    if (o.note) html += '<div class="da-v30-note"><b>গ্রাহকের note:</b> ' + esc(o.note) + '</div>';
    html += '<div class="da-v30-btns">' +
      '<a href="https://wa.me/' + intl + '?text=' + msg + '" target="_blank" rel="noopener"><button type="button" class="primary">WhatsApp</button></a>' +
      '<a href="sms:+' + intl + '?&body=' + msg + '"><button type="button">SMS</button></a>' +
      '<a href="tel:+' + intl + '"><button type="button">Call</button></a>' +
      '<button type="button" class="' + (ticked ? '' : 'navy') + '" data-v30-action="toggle-tick" data-id="' + o.id + '">' + (ticked ? '✓ খোঁজ নেওয়া হয়েছে, ফেরত নাও' : 'খোঁজ নেওয়া হয়েছে ✓') + '</button></div>';
    html += '</div>';
    return html;
  }

  function renderFollow() {
    var lists = followLists(Date.now());
    var html = '<h3>আজকের খোঁজ নেওয়া</h3>';
    if (!state.loaded) {
      html += '<p class="da-v30-sub">Load হচ্ছে...</p>';
      setPanel(followPanel, html);
      return;
    }
    html += '<p class="da-v30-sub">মোট <b>' + bn(lists.today.length) + ' জন</b>, বাকি <b>' + bn(lists.remaining) + ' জন</b>' +
      (lists.prev.length ? ', আগের বাকি <b>' + bn(lists.prev.length) + ' জন</b>' : '') + '। আগের রাত ৮টা থেকে আজ রাত ৮টা পর্যন্ত delivered order।</p>';
    if (!state.sqlReady) html += '<div class="da-v30-warn">আগে v30 SQL Run করো। SQL ছাড়া tick আর message save হবে না।</div>';
    if (lists.missing.length) {
      html += '<div class="da-v30-warn">Delivery সময় save নেই: ' + lists.missing.map(function (o) { return esc(orderLabel(o)); }).join(', ') + '। এই order গুলো নিচে আলাদা দেখানো হয়েছে।</div>';
    }
    html += '<div class="da-v30-box"><b>খোঁজ নেওয়ার message</b>' +
      '<textarea class="da-v30-input" rows="3" data-preserve="follow-message">' + esc(state.message) + '</textarea>' +
      '<div class="da-v30-btns"><button type="button" class="primary" data-v30-action="save-message">Message save করো</button></div></div>';
    if (!lists.today.length) html += '<p class="da-v30-sub">আজকের list এ এখনো কোনো delivered order নেই।</p>';
    lists.today.forEach(function (o) { html += followRow(o, false); });
    if (lists.prev.length) {
      html += '<h3 style="margin-top:16px">আগের বাকি</h3>';
      lists.prev.forEach(function (o) { html += followRow(o, true); });
    }
    if (lists.missing.length) {
      html += '<h3 style="margin-top:16px">সময় save নেই</h3>';
      lists.missing.forEach(function (o) { html += followRow(o, false); });
    }
    setPanel(followPanel, html);
  }

  function renderAlerts() {
    alertBox.innerHTML = state.alerts.slice(0, 3).map(function (a) {
      return '<div class="da-v30-alert ' + esc(a.type || '') + '"><b>' + esc(a.title) + '</b><p>' + esc(a.body) + '</p>' +
        '<div class="da-v30-btns"><button type="button" class="primary" data-v30-action="ack" data-key="' + esc(a.key) + '">দেখেছি</button>' +
        (a.orderId ? '<button type="button" data-v30-action="complete" data-id="' + a.orderId + '">ধাপ সম্পন্ন</button>' : '') + '</div></div>';
    }).join('');
  }
  function beep() {
    if (!state.alertOn) return;
    try {
      if (!state.audioCtx) state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume();
      [880, 660, 880].forEach(function (freq, i) {
        var osc = state.audioCtx.createOscillator();
        var gain = state.audioCtx.createGain();
        osc.frequency.value = freq; osc.type = 'sine';
        gain.gain.value = 0.12;
        osc.connect(gain); gain.connect(state.audioCtx.destination);
        var t = state.audioCtx.currentTime + i * 0.22;
        osc.start(t); osc.stop(t + 0.18);
      });
    } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
  }
  function notify(title, body, tag) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(function (reg) {
          if (reg.showNotification) reg.showNotification(title, { body: body, tag: tag });
          else new Notification(title, { body: body, tag: tag });
        }).catch(function () { try { new Notification(title, { body: body, tag: tag }); } catch (e) {} });
      } else {
        new Notification(title, { body: body, tag: tag });
      }
    } catch (e) {}
  }
  function pushAlert(alert) {
    var existing = state.alerts.filter(function (a) { return a.key === alert.key; })[0];
    if (existing) {
      var changed = existing.title !== alert.title || existing.body !== alert.body || existing.type !== alert.type;
      existing.title = alert.title; existing.body = alert.body; existing.type = alert.type;
      if (changed) renderAlerts();
      if (alert.repeat && changed) { beep(); notify(alert.title, alert.body, alert.key); }
      return;
    }
    state.alerts.unshift(alert);
    renderAlerts(); beep(); notify(alert.title, alert.body, alert.key);
  }

  function checkAlerts() {
    if (!state.session) return;
    var now = Date.now();
    timerOrders().forEach(function (o) {
      var step = currentStep(o);
      if (step < 0 || step >= 5) return;
      var target = targetTime(o);
      var created = parseTime(o.created_at);
      var dl = deadlines(o)[step];
      var start = effectiveStart(o, step);
      var label = orderLabel(o);
      var stepLabel = STEPS[step].label;
      if (target - created > 30 * 60000) {
        var workAt = target - 30 * 60000;
        var workKey = o.id + ':work:' + workAt;
        if (now >= workAt && now < workAt + 5 * 60000 && !state.shown[workKey]) {
          state.shown[workKey] = now; saveShown();
          pushAlert({ key: workKey, orderId: o.id, type: 'yellow', title: label + ' এখন কাজ শুরু করুন', body: stepLabel + ', delivery ' + fmtTime(target) });
        }
      }
      var ackBase = o.id + ':' + step + ':' + Math.floor(dl / 1000);
      var ackLegacy = o.id + ':' + step + ':' + dl;
      if (now >= dl) {
        if (o.timer_alert_ack_key === ackBase || o.timer_alert_ack_key === ackLegacy || state.ackLocal[ackBase]) return;
        var bucket = Math.floor((now - dl) / 60000);
        var lateKey = ackBase + ':late:' + bucket;
        if (!state.shown[lateKey]) {
          state.shown[lateKey] = now; saveShown();
          pushAlert({ key: ackBase + ':late', orderId: o.id, step: step, ackBase: ackBase, type: 'red', repeat: true,
            title: label + ' ' + stepLabel + ' দেরি', body: (now - dl < 60000 ? '১ মিনিটের কম দেরি' : bn(Math.floor((now - dl) / 60000)) + ' মিনিট দেরি') + '। শেষ সময় ছিল ' + fmtTime(dl) });
        }
        return;
      }
      var warnAt = dl - 60000;
      if (step === 1) {
        var mergedKey = o.id + ':1:warn:' + dl;
        if (now >= start && now >= warnAt - 5000 && !state.shown[mergedKey]) {
          state.shown[mergedKey] = now; saveShown();
          pushAlert({ key: mergedKey, orderId: o.id, type: 'yellow', title: label + ' ' + stepLabel, body: 'ধাপ শুরু, ১ মিনিট বাকি। শেষ ' + fmtTime(dl) });
        }
        return;
      }
      var startKey = o.id + ':' + step + ':start:' + start;
      if (now >= start && now < warnAt && now - start < 2 * 60000 && !state.shown[startKey]) {
        state.shown[startKey] = now; saveShown();
        pushAlert({ key: startKey, orderId: o.id, type: '', title: label + ' ' + stepLabel + ' শুরু', body: STEPS[step].detail + '। শেষ ' + fmtTime(dl) });
      }
      var warnKey = o.id + ':' + step + ':warn:' + dl;
      if (now >= warnAt && now < dl && !state.shown[warnKey]) {
        state.shown[warnKey] = now; saveShown();
        pushAlert({ key: warnKey, orderId: o.id, type: 'yellow', title: label + ' ' + stepLabel, body: '১ মিনিট বাকি। শেষ ' + fmtTime(dl) });
      }
    });
    var p = dhakaParts(now);
    if (p.h === 19) {
      var lists = followLists(now);
      var key = 'follow-reminder:' + lists.period.dateKey;
      if ((lists.remaining > 0 || lists.prev.length > 0) && !state.shown[key]) {
        state.shown[key] = now; saveShown();
        pushAlert({ key: key, type: 'yellow', title: 'খোঁজ নেওয়া বাকি',
          body: 'আজকের ' + bn(lists.remaining) + ' জন, আগের বাকি ' + bn(lists.prev.length) + ' জন' });
      }
    }
  }

  function findOrder(id) {
    return state.active.concat(state.finished).filter(function (o) { return String(o.id) === String(id); })[0] || null;
  }
  function mergeLocal(updated) {
    ['active', 'finished'].forEach(function (list) {
      state[list] = state[list].map(function (o) { return String(o.id) === String(updated.id) ? Object.assign({}, o, updated) : o; });
    });
    if (updated.status) state.lastStatus[updated.id] = updated.status;
  }
  async function updateOrder(id, payload) {
    var res = await client.from('shop_orders').update(payload).eq('id', id).select('*').single();
    if (res.error) throw res.error;
    mergeLocal(res.data);
    return res.data;
  }
  async function completeStep(id) {
    if (state.busy[id]) return;
    state.busy[id] = true;
    try {
    var o = findOrder(id);
    if (!o) return;
    var step = currentStep(o);
    if (step < 0 || step >= 5) return;
    var done = Object.assign({}, o.timer_step_done_at || {});
    done[String(step)] = new Date().toISOString();
    var payload = {
      timer_step: step + 1,
      timer_step_done_at: done,
      status: STEPS[step].status,
      status_updated_at: new Date().toISOString(),
      timer_alert_ack_key: null
    };
    if (step === 4) payload.timer_completed_at = new Date().toISOString();
    state.alerts = state.alerts.filter(function (a) { return String(a.orderId) !== String(id); });
    renderAlerts();
    await updateOrder(id, payload);
    state.notice = orderLabel(o) + ' ' + STEPS[step].label + ' সম্পন্ন হয়েছে।';
    renderTimer(); renderFollow();
    fetchAll(false);
    } finally { delete state.busy[id]; }
  }

  async function fetchAll(force) {
    if (state.fetching) { state.fetchQueued = true; return; }
    state.fetching = true;
    try {
      var sess = await client.auth.getSession();
      var session = sess && sess.data ? sess.data.session : null;
      state.authChecked = true;
      if (!session) {
        state.session = null;
        state.sessionMissing = true;
        renderTimer();
        return;
      }
      state.session = session;
      state.sessionMissing = false;
      var fullCols = 'id,order_no,serial_no,name,phone,address,note,admin_note,total_items,status,created_at,status_updated_at,cancelled_at,timer_enabled,timer_target_at,timer_step,timer_step_done_at,timer_completed_at,timer_alert_ack_key,followup_done_at';
      var basicCols = 'id,order_no,serial_no,name,phone,address,note,total_items,status,created_at,status_updated_at,cancelled_at';
      var since = new Date(Date.now() - 8 * 24 * 3600000).toISOString();
      var results = await Promise.all([
        client.from('shop_orders').select(fullCols)
          .in('status', ['new', 'confirmed', 'packing', 'out_for_delivery'])
          .order('created_at', { ascending: false }).limit(200),
        client.from('shop_orders').select(fullCols)
          .in('status', ['delivered', 'cancelled'])
          .or('timer_completed_at.gte.' + since + ',status_updated_at.gte.' + since + ',cancelled_at.gte.' + since)
          .order('status_updated_at', { ascending: false }).limit(300),
        client.from('duare_timer_settings').select('*').eq('id', 1).maybeSingle(),
        client.from('duare_timer_alert_log').select('*')
          .eq('status', 'failed').gte('created_at', new Date(Date.now() - 24 * 3600000).toISOString())
          .order('created_at', { ascending: false }).limit(5)
      ]);
      var activeRes = results[0], finishedRes = results[1], settingsRes = results[2], failRes = results[3];
      if (activeRes.error || finishedRes.error) {
        var errText = String((activeRes.error && activeRes.error.message) || (finishedRes.error && finishedRes.error.message) || '');
        var missingCol = /timer_|admin_note|followup_done_at|column|schema cache/i.test(errText);
        if (missingCol && !state.active.length && !state.finished.length) {
          state.sqlReady = false;
          var basic = await Promise.all([
            client.from('shop_orders').select(basicCols)
              .in('status', ['new', 'confirmed', 'packing', 'out_for_delivery'])
              .order('created_at', { ascending: false }).limit(200),
            client.from('shop_orders').select(basicCols)
              .in('status', ['delivered', 'cancelled']).gte('created_at', since)
              .order('created_at', { ascending: false }).limit(300)
          ]);
          if (!basic[0].error) state.active = (basic[0].data || []).slice().reverse();
          if (!basic[1].error) state.finished = (basic[1].data || []).slice().reverse();
        } else {
          state.notice = 'তথ্য refresh হয়নি, আগের তথ্যই দেখাচ্ছে। Internet দেখো।';
        }
      } else {
        state.sqlReady = true;
        if (state.notice.indexOf('তথ্য refresh হয়নি') === 0) state.notice = '';
        state.active = (activeRes.data || []).slice().sort(function (a, b) { return parseTime(a.created_at) - parseTime(b.created_at); });
        state.finished = (finishedRes.data || []).slice().sort(function (a, b) { return (endedAt(a) || 0) - (endedAt(b) || 0); });
      }
      state.active.forEach(function (o) { state.lastStatus[o.id] = o.status; });
      if (!settingsRes.error && settingsRes.data) {
        state.settings = settingsRes.data;
        var topic = settingsRes.data.ntfy_topic || '';
        if (topic) {
          if (state.lastTopic && state.lastTopic !== topic) {
            state.testSent = false;
            state.notice = 'Server alert setting বদলেছে। আবার test করো।';
          }
          state.lastTopic = topic;
          if (!state.testSent) state.testSent = loadTestSent(topic);
        }
        if (!state.messageDirty && settingsRes.data.followup_message) state.message = settingsRes.data.followup_message;
      }
      if (!failRes.error) state.failures = failRes.data || [];
      state.loaded = true;
      renderTimer(); renderFollow(); checkAlerts();
    } catch (e) {
      state.notice = (state.active.length || state.finished.length)
        ? 'তথ্য refresh হয়নি, আগের তথ্যই দেখাচ্ছে। Internet দেখো।'
        : 'তথ্য আনতে সমস্যা হয়েছে। Internet দেখে আবার চেষ্টা করো।';
      renderTimer();
    } finally {
      state.fetching = false;
      if (state.fetchQueued) {
        state.fetchQueued = false;
        setTimeout(function () { fetchAll(false); }, 300);
      }
    }
  }

  function visible(el) {
    return !!(el && el.getClientRects && el.getClientRects().length);
  }
  function findText(text, exact) {
    var selectors = ['h1,h2,h3,button,a', 'div,span,p'];
    for (var sIdx = 0; sIdx < selectors.length; sIdx++) {
      var nodes = document.querySelectorAll(selectors[sIdx]);
      var best = null;
      nodes.forEach(function (el) {
        if (timerPanel.contains(el) || followPanel.contains(el) || alertBox.contains(el)) return;
        if (sIdx === 1 && el.childElementCount > 2) return;
        var t = (el.textContent || '').trim();
        if (!t || t.length > 90) return;
        var match = exact ? t === text : t.indexOf(text) !== -1;
        if (match && visible(el)) {
          if (!best || t.length < (best.textContent || '').trim().length) best = el;
        }
      });
      if (best) return best;
    }
    return null;
  }
  function visibleOrderCard() {
    var cards = document.querySelectorAll('.da-order-card');
    for (var i = 0; i < cards.length; i++) {
      if (visible(cards[i]) && !cards[i].contains(timerPanel)) return cards[i];
    }
    return null;
  }
  function syncMiniTimers() {
    if (!state.loaded) return;
    var now = Date.now();
    var orders = timerOrders();
    var cards = document.querySelectorAll('.da-order-card');
    cards.forEach(function (card) {
      if (!visible(card)) return;
      var mini = card.querySelector(':scope > .da-v30-mini');
      var order = null;
      if (mini && mini.getAttribute('data-mini-id')) {
        order = orders.filter(function (o) { return String(o.id) === mini.getAttribute('data-mini-id'); })[0] || null;
      }
      if (!order) {
        var text = card.textContent || '';
        order = orders.filter(function (o) { return text.indexOf(orderLabel(o)) !== -1; })[0] || null;
      }
      if (!order) {
        if (mini && mini.parentNode) mini.parentNode.removeChild(mini);
        return;
      }
      var step = currentStep(order);
      if (step < 0 || step >= 5) {
        if (mini && mini.parentNode) mini.parentNode.removeChild(mini);
        return;
      }
      var target = targetTime(order);
      var dl = deadlines(order)[step];
      var start = effectiveStart(order, step);
      var waiting = step > 0 && now < start;
      var c1 = colorState(target, now, 5);
      var c2 = waiting ? 'green' : colorState(dl, now, 1);
      var cls = 'da-v30-mini' + (c1 === 'red' || c2 === 'red' ? ' red' : (c1 === 'yellow' || c2 === 'yellow' ? ' yellow' : ''));
      var stepText = waiting
        ? STEPS[step].label + ' শুরু হতে বাকি ' + fmtDuration(start - now)
        : STEPS[step].label + (now > dl ? ' দেরি ' + fmtDuration(now - dl) : ' বাকি ' + fmtDuration(dl - now));
      var label = '⏱ Timer 1 বাকি ' + fmtDuration(target - now) + ' · ' + stepText;
      if (!mini) {
        mini = document.createElement('div');
        mini.setAttribute('data-mini-id', String(order.id));
        card.insertBefore(mini, card.firstChild);
      }
      if (mini.className !== cls) mini.className = cls;
      if (mini.textContent !== label) mini.textContent = label;
    });
  }
  function ensurePlacement() {
    var tabText = '';
    document.querySelectorAll('.da-tab-on').forEach(function (el) {
      var t = (el.textContent || '').trim();
      if ((t.indexOf('অর্ডার') !== -1 || t.indexOf('আরও') !== -1) && (!tabText || t.length < tabText.length)) tabText = t;
    });
    var ordersVisible, moreVisible;
    if (tabText && !(tabText.indexOf('অর্ডার') !== -1 && tabText.indexOf('আরও') !== -1)) {
      ordersVisible = tabText.indexOf('অর্ডার') !== -1;
      moreVisible = tabText.indexOf('আরও') !== -1;
    } else {
      ordersVisible = !!visibleOrderCard() || !!findText('নতুন অর্ডারে আওয়াজ', false);
      moreVisible = !ordersVisible && !!findText('রিপোর্ট', true) && !!findText('পাসওয়ার্ড', false);
    }
    if (ordersVisible && !moreVisible) {
      if (followPanel.parentNode) followPanel.parentNode.removeChild(followPanel);
      if (!timerPanel.parentNode || !visible(timerPanel)) {
        var card = visibleOrderCard();
        if (card && card.parentNode) card.parentNode.insertBefore(timerPanel, card);
        else {
          var sound = findText('নতুন অর্ডারে আওয়াজ', false);
          if (sound) {
            var box = sound;
            for (var i = 0; i < 3 && box.parentNode; i++) box = box.parentNode;
            if (box.parentNode) box.parentNode.insertBefore(timerPanel, box.nextSibling);
          }
        }
      }
      renderTimer();
      syncMiniTimers();
    } else if (moreVisible) {
      if (timerPanel.parentNode) timerPanel.parentNode.removeChild(timerPanel);
      if (!followPanel.parentNode || !visible(followPanel)) {
        var report = findText('রিপোর্ট', true);
        if (report) {
          var cardEl = report;
          for (var j = 0; j < 5 && cardEl.parentNode; j++) {
            var parentText = cardEl.parentNode.textContent || '';
            if (parentText.indexOf('পাসওয়ার্ড') !== -1) break;
            cardEl = cardEl.parentNode;
          }
          if (cardEl.parentNode) cardEl.parentNode.insertBefore(followPanel, cardEl);
        }
      }
      renderFollow();
    } else {
      if (timerPanel.parentNode) timerPanel.parentNode.removeChild(timerPanel);
      if (followPanel.parentNode) followPanel.parentNode.removeChild(followPanel);
    }
  }

  function updateCountdowns() {
    var now = Date.now();
    timerOrders().forEach(function (o) {
      var step = currentStep(o);
      if (step < 0 || step >= 5) return;
      var target = targetTime(o);
      var dl = deadlines(o)[step];
      var start = effectiveStart(o, step);
      var t1 = timerPanel.querySelector('[data-t1="' + o.id + '"]');
      var t2 = timerPanel.querySelector('[data-t2="' + o.id + '"]');
      if (t1) t1.textContent = fmtDuration(target - now);
      if (t2) t2.textContent = now < start && step > 0 ? 'শুরু হতে বাকি ' + fmtDuration(start - now) : 'বাকি ' + fmtDuration(dl - now);
    });
    syncMiniTimers();
  }

  function pollTestStatus(alertKey) {
    [3000, 9000].forEach(function (delay) {
      setTimeout(async function () {
        try {
          var r = await client.rpc('duare_timer_alert_status', { p_alert_key: alertKey });
          if (r.error || !r.data) return;
          if (r.data.status === 'failed') {
            state.notice = 'Telegram server test ব্যর্থ: ' + (r.data.error || ('HTTP ' + (r.data.http_status || '')));
            timerPanel._lastHtml = ''; renderTimer();
          } else if (r.data.http_status >= 200 && r.data.http_status < 300) {
            state.notice = 'Telegram server test পৌঁছেছে ✓ Phone এ না এলে Telegram notification setting দেখো।';
            timerPanel._lastHtml = ''; renderTimer();
          }
        } catch (e) {}
      }, delay);
    });
  }

  async function handleAction(action, el) {
    var id = el.getAttribute('data-id');
    try {
      if (action === 'enable-alert') {
        state.alertOn = true;
        try { localStorage.setItem('da-v30-alert-on', '1'); } catch (e) {}
        if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
        beep();
        state.notice = 'Alert চালু হয়েছে। Sound আর popup আসবে।';
        renderTimer();
      } else if (action === 'complete') {
        await completeStep(id);
      } else if (action === 'ack') {
        var key = el.getAttribute('data-key');
        var alert = state.alerts.filter(function (a) { return a.key === key; })[0];
        state.alerts = state.alerts.filter(function (a) { return a.key !== key; });
        renderAlerts();
        if (alert && alert.ackBase && alert.orderId) {
          state.ackLocal[alert.ackBase] = true;
          await updateOrder(alert.orderId, { timer_alert_ack_key: alert.ackBase });
        }
      } else if (action === 'toggle-time') {
        state.editingTime[id] = !state.editingTime[id]; timerPanel._lastHtml = ''; renderTimer();
      } else if (action === 'toggle-note') {
        state.editingNote[id] = !state.editingNote[id]; timerPanel._lastHtml = ''; renderTimer();
      } else if (action === 'save-time') {
        var input = timerPanel.querySelector('[data-preserve="time-' + id + '"]');
        var ts = input ? dhakaWallToTs(input.value) : null;
        if (!ts) { state.notice = 'সময় ঠিকমতো বাছো।'; renderTimer(); return; }
        await updateOrder(id, { timer_target_at: new Date(ts).toISOString(), timer_alert_ack_key: null });
        state.editingTime[id] = false;
        state.notice = 'Delivery সময় বদলানো হয়েছে: ' + fmtDateTime(ts);
        timerPanel._lastHtml = ''; renderTimer(); fetchAll(false);
      } else if (action === 'clear-time') {
        await updateOrder(id, { timer_target_at: null, timer_alert_ack_key: null });
        state.editingTime[id] = false;
        state.notice = 'আগের ৩০ মিনিটের হিসাবে ফেরত গেছে।';
        timerPanel._lastHtml = ''; renderTimer(); fetchAll(false);
      } else if (action === 'save-note') {
        var noteEl = timerPanel.querySelector('[data-preserve="note-' + id + '"]');
        await updateOrder(id, { admin_note: noteEl ? noteEl.value.trim() : '' });
        state.editingNote[id] = false;
        state.notice = 'Note save হয়েছে।';
        timerPanel._lastHtml = ''; renderTimer(); renderFollow();
      } else if (action === 'delete-note') {
        await updateOrder(id, { admin_note: null });
        state.editingNote[id] = false;
        state.notice = 'Note delete হয়েছে।';
        timerPanel._lastHtml = ''; renderTimer(); renderFollow();
      } else if (action === 'toggle-tick') {
        var o = findOrder(id);
        await updateOrder(id, { followup_done_at: o && o.followup_done_at ? null : new Date().toISOString() });
        followPanel._lastHtml = ''; renderFollow();
      } else if (action === 'save-message') {
        var msgEl = followPanel.querySelector('[data-preserve="follow-message"]');
        var text = msgEl ? msgEl.value.trim() : '';
        if (!text) return;
        var res = await client.from('duare_timer_settings')
          .upsert({ id: 1, followup_message: text, updated_at: new Date().toISOString() }, { onConflict: 'id' });
        if (res.error) throw res.error;
        state.message = text; state.messageDirty = false;
        state.notice = 'Message save হয়েছে।';
        followPanel._lastHtml = ''; renderFollow(); renderTimer();
      } else if (action === 'copy-topic') {
        var topic = state.settings && state.settings.ntfy_topic;
        var copied = false;
        try {
          if (topic && navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(topic);
            copied = true;
          }
        } catch (e) {}
        if (!copied && topic) {
          var topicInput = timerPanel.querySelector('[data-preserve="ntfy-topic"]');
          if (topicInput) {
            topicInput.focus(); topicInput.select();
            try { copied = document.execCommand('copy'); } catch (e) {}
          }
        }
        state.notice = copied ? 'Topic copy হয়েছে। ntfy app এ subscribe করো।' : 'Copy হয়নি। Topic টা চেপে ধরে copy করো।';
        renderTimer();
      } else if (action === 'ntfy-test') {
        var rpc = await client.rpc('duare_timer_test_ntfy');
        if (rpc.error) throw rpc.error;
        var alertKey = rpc.data && rpc.data.alert_key ? rpc.data.alert_key : '';
        state.testSent = true;
        saveTestSent(state.settings && state.settings.ntfy_topic ? state.settings.ntfy_topic : 'telegram');
        state.notice = 'Server থেকে Telegram এ test পাঠানো হয়েছে। পেলে নিচের button চাপো। না পেলে v30.4 SQL Run হয়েছে কিনা দেখো।';
        timerPanel._lastHtml = ''; renderTimer();
        if (alertKey) pollTestStatus(alertKey);
      } else if (action === 'ntfy-enable') {
        var url = client.supabaseUrl || '';
        var key = client.supabaseKey || '';
        if (!url && client.rest && client.rest.url) url = String(client.rest.url).replace(/\/rest\/v1\/?$/, '');
        if (!key && client.headers && client.headers.apikey) key = client.headers.apikey;
        var res2 = await client.from('duare_timer_settings')
          .update({ ntfy_enabled: true, supabase_url: url || null, anon_key: key || null, updated_at: new Date().toISOString() })
          .eq('id', 1);
        if (res2.error) throw res2.error;
        if (state.settings) state.settings.ntfy_enabled = true;
        state.notice = 'Server alert চালু হয়েছে। এখন browser বন্ধ থাকলেও Telegram alert যাবে।';
        timerPanel._lastHtml = ''; renderTimer();
      } else if (action === 'ntfy-disable') {
        var res3 = await client.from('duare_timer_settings')
          .update({ ntfy_enabled: false, updated_at: new Date().toISOString() }).eq('id', 1);
        if (res3.error) throw res3.error;
        if (state.settings) state.settings.ntfy_enabled = false;
        state.testSent = false;
        clearTestSent(state.settings && state.settings.ntfy_topic);
        state.notice = 'Server alert বন্ধ করা হয়েছে।';
        timerPanel._lastHtml = ''; renderTimer();
      }
    } catch (e) {
      state.notice = 'কাজটা হয়নি। Internet আর SQL Run হয়েছে কিনা দেখো।';
      timerPanel._lastHtml = ''; followPanel._lastHtml = '';
      renderTimer(); renderFollow();
    }
  }

  document.addEventListener('click', function (event) {
    var el = event.target.closest ? event.target.closest('[data-v30-action]') : null;
    if (!el || el.disabled || el.getAttribute('data-v30-busy')) return;
    el.setAttribute('data-v30-busy', '1');
    el.disabled = true;
    Promise.resolve(handleAction(el.getAttribute('data-v30-action'), el)).finally(function () {
      el.removeAttribute('data-v30-busy');
      el.disabled = false;
    });
  });
  document.addEventListener('input', function (event) {
    if (event.target && event.target.getAttribute && event.target.getAttribute('data-preserve') === 'follow-message') {
      state.messageDirty = true;
      state.message = event.target.value;
    }
  });

  function scheduleFetch() {
    if (state.fetchTimer) clearTimeout(state.fetchTimer);
    state.fetchTimer = setTimeout(function () { fetchAll(false); }, 800);
  }
  ensurePlacement();
  fetchAll(true);
  try {
    var placeTimer = null;
    var observer = new MutationObserver(function () {
      if (placeTimer) return;
      placeTimer = setTimeout(function () { placeTimer = null; ensurePlacement(); }, 120);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  } catch (e) {}
  setInterval(function () {
    ensurePlacement();
    updateCountdowns();
    checkAlerts();
  }, 1000);
  setInterval(function () {
    if (!document.hidden) fetchAll(false);
  }, 20000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) scheduleFetch(); });
  window.addEventListener('focus', scheduleFetch);
  window.addEventListener('online', scheduleFetch);
  try {
    client.channel('duare-v30-timer')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shop_orders' }, scheduleFetch)
      .subscribe();
  } catch (e) {}
  try {
    client.auth.onAuthStateChange(function (event, session) {
      if (session) { state.session = session; state.sessionMissing = false; }
      fetchAll(true);
    });
  } catch (e) {}
})();
/* DUARE V30 TIMER FOLLOWUP END */

// DA-FIX-ALL-V1 START
;(function(){
if(window.__daFixAllV1)return;window.__daFixAllV1=true;
var fixing=false,timer=null;
function T(el){return ((el&& (el.innerText||el.textContent))||"").replace(/\s+/g," ").trim();}
function all(sel,root){return Array.prototype.slice.call((root||document).querySelectorAll(sel));}
function btns(){return all("button,a,[role=\"button\"]").filter(function(b){return !b.closest("#da-tabbar")&&!b.closest("#da-header");});}
function findBtn(text){var bs=btns();for(var i=0;i<bs.length;i++){if(T(bs[i]).indexOf(text)>-1)return bs[i];}return null;}
function climb(el,test,max){var n=el;for(var i=0;i<(max||8)&&n&&n!==document.body;i++){if(test(n))return n;n=n.parentElement;}return null;}
function cardOf(el,needles,maxH){return climb(el,function(n){var t=T(n);if(t.length<10)return false;for(var i=0;i<needles.length;i++){if(t.indexOf(needles[i])<0)return false;}var r=n.getBoundingClientRect();return r.width>window.innerWidth*0.62&&r.height>50&&r.height<(maxH||560);},9);}
function markCards(){all("div,section,article,li").forEach(function(n){if(n.closest("#da-header")||n.closest("#da-tabbar")||n.closest("#da-menu"))return;var r=n.getBoundingClientRect();if(r.width<window.innerWidth*0.8||r.height<76||r.height>640)return;var s=getComputedStyle(n);var bg=s.backgroundColor;if(bg!=="rgb(255, 255, 255)"&&bg!=="rgba(255, 255, 255, 1)")return;if(parseFloat(s.borderTopLeftRadius)<11)return;n.classList.add("da-fix-card");});}
function killBlank(){var hdr=document.querySelector("#da-header");var hb=hdr?hdr.getBoundingClientRect().bottom:0;all("div,section").forEach(function(n){if(n.closest("#da-header")||n.closest("#da-tabbar"))return;var r=n.getBoundingClientRect();if(r.height>105&&T(n)===""&&!n.querySelector("img,button,input,select,textarea,svg")&&r.top>hb+24){n.classList.add("da-fix-hide");}var mt=parseFloat(getComputedStyle(n).marginTop)||0;if(mt>64&&r.top>hb+24)n.classList.add("da-fix-gapfix");});}
function unfloat(){var b=findBtn("নতুন পণ্য");if(!b||b.dataset.daFixMoved)return;var inp=null;all("input").forEach(function(i){if((i.placeholder||"").indexOf("পণ্য খুঁজুন")>-1)inp=i;});if(inp&&inp.parentElement){try{inp.parentElement.insertBefore(b,inp.nextSibling);b.classList.remove("da-fix-newbtn-float");b.classList.add("da-fix-newbtn");b.dataset.daFixMoved="1";return;}catch(e){}}var pos=getComputedStyle(b).position;if(pos==="fixed"){b.classList.add("da-fix-newbtn-float");}}
function collapse(heading){var cands=all("h1,h2,h3,h4,strong,b,div,span,p").filter(function(n){var t=T(n);return t.indexOf(heading)===0&&t.length<heading.length+34;});if(!cands.length)return;cands.sort(function(a,b){return T(a).length-T(b).length;});var head=cands[0];var card=climb(head,function(n){var t=T(n);var r=n.getBoundingClientRect();return t.length>heading.length+24&&r.width>window.innerWidth*0.66&&r.height>86&&t.indexOf("মোট পণ্য")<0&&t.indexOf("পণ্য খুঁজুন")<0;},7);if(!card||card.dataset.daFixCollapse)return;var box=card;if(box.children.length===1&&box.firstElementChild&&box.firstElementChild.children.length>1)box=box.firstElementChild;var headChild=null;Array.prototype.forEach.call(box.children,function(ch){if(ch.contains(head))headChild=ch;});if(!headChild)return;var others=Array.prototype.filter.call(box.children,function(ch){return ch!==headChild;});if(!others.length)return;card.dataset.daFixCollapse="closed";card.classList.add("da-fix-collapsed");headChild.classList.add("da-fix-collapse-head");head.classList.add("da-fix-section-title");others.forEach(function(ch){ch.classList.add("da-fix-hide");});var tg=document.createElement("button");tg.type="button";tg.className="da-fix-toggle";tg.textContent="খুলুন ▾";tg.addEventListener("click",function(ev){ev.preventDefault();ev.stopPropagation();var open=card.dataset.daFixCollapse==="open";card.dataset.daFixCollapse=open?"closed":"open";others.forEach(function(ch){ch.classList.toggle("da-fix-hide",open);});tg.textContent=open?"খুলুন ▾":"বন্ধ করুন ▴";});headChild.appendChild(tg);}
function notifyCompact(){var b=all("div,span,strong,b,p").filter(function(n){return T(n).indexOf("নতুন অর্ডারে আওয়াজ")===0&&T(n).length<70;});if(!b.length)return;var card=cardOf(b[0],["নতুন অর্ডারে আওয়াজ"],340);if(!card||card.dataset.daFixNotify)return;card.dataset.daFixNotify="1";card.classList.add("da-fix-card");all("div,p,span",card).forEach(function(n){var t=T(n);if(t.indexOf("Admin খোলা বা background")===0&&t.length<180)n.classList.add("da-fix-muted-small");});}
function filterRow(){var names=["সব","নতুন","কনফার্মড","প্যাকিং","ডেলিভারির পথে","ডেলিভারড","বাতিল"];var found=btns().filter(function(b){return names.indexOf(T(b))>-1;});if(found.length<5)return;var row=climb(found[0],function(n){var t=T(n);var c=0;names.forEach(function(x){if(t.indexOf(x)>-1)c++;});return c>=5&&t.length<320;},6);if(row)row.classList.add("da-fix-filterrow");}
function segmented(names,minCount){var found=btns().filter(function(b){var t=T(b);return names.some(function(x){return t===x||t.indexOf(x)>-1&&t.length<x.length+8;});});if(found.length<minCount)return;var sig={};found.forEach(function(b){var s=getComputedStyle(b).backgroundColor+"|"+b.className+"|"+(b.getAttribute("aria-pressed")||"");sig[s]=(sig[s]||0)+1;});var unique=null;found.forEach(function(b){var s=getComputedStyle(b).backgroundColor+"|"+b.className+"|"+(b.getAttribute("aria-pressed")||"");if(sig[s]===1)unique=b;});found.forEach(function(b){if(b.dataset.daFixSeg)return;b.dataset.daFixSeg="1";b.classList.add("da-fix-period");b.addEventListener("click",function(){found.forEach(function(x){x.classList.remove("da-fix-selected");});b.classList.add("da-fix-selected");});});if(!found.some(function(b){return b.classList.contains("da-fix-selected");})){var sel=unique||found[0];sel.classList.add("da-fix-selected");}}
function khonj(){btns().forEach(function(b){var t=T(b);if(t.indexOf("খোঁজ নেওয়া হয়েছে")>-1)b.classList.add("da-fix-done");if(t==="WhatsApp"){b.classList.add("da-fix-contact");b.classList.add("da-fix-wa");}if(t==="SMS"){b.classList.add("da-fix-contact");b.classList.add("da-fix-sms");}if(t==="Call"){b.classList.add("da-fix-contact");b.classList.add("da-fix-call");}});var cards=[];btns().filter(function(b){return T(b).indexOf("খোঁজ নেওয়া হয়েছে")>-1;}).forEach(function(b){var c=cardOf(b,["WhatsApp","খোঁজ নেওয়া হয়েছে"],460);if(c&&cards.indexOf(c)<0)cards.push(c);});var groups={};cards.forEach(function(c){c.classList.add("da-fix-khonj-card");var m=T(c).match(/01[0-9]{9}/);if(!m)return;var phone=m[0];groups[phone]=groups[phone]||[];groups[phone].push(c);});Object.keys(groups).forEach(function(phone){var g=groups[phone];if(g.length<2)return;var first=g[0];var open=first.dataset.daFixDupeOpen==="1";g.slice(1).forEach(function(c){c.classList.toggle("da-fix-hide",!open);c.dataset.daFixDupe="1";});var note=first.querySelector(".da-fix-dupe-note");if(!note){note=document.createElement("span");note.className="da-fix-dupe-note";first.insertBefore(note,first.firstChild);}var nt="একই নম্বরে আরো "+(g.length-1)+"টা অর্ডার আছে। একবার message পাঠালেই হবে, বাকিগুলো বাদ যায়নি, নিচের বাটনে দেখা যাবে।";if(note.textContent!==nt)note.textContent=nt;var tg=first.querySelector(".da-fix-dupe-toggle");if(!tg){tg=document.createElement("button");tg.type="button";tg.className="da-fix-toggle da-fix-dupe-toggle";first.insertBefore(tg,note.nextSibling);}var tt=open?"একই নম্বরের বাকিগুলো লুকান ▴":"একই নম্বরের আরো "+(g.length-1)+"টা অর্ডার দেখুন ▾";if(tg.textContent!==tt)tg.textContent=tt;tg.onclick=function(ev){ev.preventDefault();ev.stopPropagation();var now=first.dataset.daFixDupeOpen!=="1";first.dataset.daFixDupeOpen=now?"1":"0";g.slice(1).forEach(function(c){c.classList.toggle("da-fix-hide",!now);});tg.textContent=now?"একই নম্বরের বাকিগুলো লুকান ▴":"একই নম্বরের আরো "+(g.length-1)+"টা অর্ডার দেখুন ▾";};});}
function productCards(){btns().forEach(function(b){var t=T(b);if(t.indexOf("আইকন বাছুন")>-1||t.indexOf("আইকন বদলান")>-1){var c=cardOf(b,["পণ্য"],430);if(c)c.classList.add("da-fix-cat-card");}});all("div,section,li").forEach(function(n){var t=T(n);if(t.indexOf("আইকন নেই, ইমোজি দেখাচ্ছে")>-1&&t.length<90)n.classList.add("da-fix-muted-small");});btns().forEach(function(b){var t=T(b);if(t==="✏️"||t==="✏"||t==="🗑️"||t==="🗑"){var c=climb(b,function(n){var x=T(n);var r=n.getBoundingClientRect();return (x.indexOf("৳")>-1||x.indexOf("কেজি")>-1||x.indexOf("লিটার")>-1)&&r.width>window.innerWidth*0.66&&r.height>70&&r.height<430;},8);if(c)c.classList.add("da-fix-product-card");}});}
function orderCards(){all("div,span,strong,b").forEach(function(n){var t=T(n);if(/^#D-/.test(t)&&t.length<24){n.classList.add("da-fix-order-id");var c=climb(n,function(x){var r=x.getBoundingClientRect();return r.width>window.innerWidth*0.66&&r.height>110&&r.height<760&&T(x).length>60;},8);if(c)c.classList.add("da-fix-order-card");}});}
function homeRows(){all("div,button,a,li").forEach(function(n){var t=T(n);if(!/^[▶►]s*[১২৩৪৫0-9]/.test(t)||t.length>=110)return;var inner=false;Array.prototype.forEach.call(n.children,function(ch){if(/^[▶►]s*[১২৩৪৫0-9]/.test(T(ch)))inner=true;});if(inner)return;n.classList.add("da-fix-home-row");n.classList.add("da-fix-home-card");});var seen=0;all("div,p,span").forEach(function(n){var t=T(n);if(t==="এখানে বদলালে অ্যাপে নিজে নিজে দেখা যাবে। অ্যাপ আপডেট লাগবে না।"){seen++;n.classList.add("da-fix-muted-small");if(seen>1)n.classList.add("da-fix-hide");}});}
function moreRows(){["রিপোর্ট","পাসওয়ার্ড","লগআউট"].forEach(function(name){all("div,button,a,li").forEach(function(n){var t=T(n);if(t.indexOf(name)===0&&t.length<95&&n.getBoundingClientRect().height<130)n.classList.add("da-fix-row");});});}
function headerVar(){var hdr=document.querySelector("#da-header");if(hdr){var h=Math.round(hdr.getBoundingClientRect().height);if(h>20)document.documentElement.style.setProperty("--da-fix-header-h",h+"px");}}
function searchFix(){all("input").forEach(function(i){if((i.placeholder||"").indexOf("খুঁজুন")>-1)i.classList.add("da-fix-search");});}
function sectionTitles(){var names=["লাইভ ব্যানার","হোম পেজ সাজানো","পণ্যের জায়গা ও জনপ্রিয়","পেজ ডিজাইন","খোঁজ নেওয়া","রিপোর্ট","ক্যাটাগরি","হোম সাজানো"];all("h1,h2,h3,h4").forEach(function(n){if(n.closest("#da-tabbar")||n.closest("#da-header"))return;var t=T(n);for(var i=0;i<names.length;i++){if(t.indexOf(names[i])===0&&t.length<names[i].length+24){n.classList.add("da-fix-section-title");break;}}});}
function statusBadges(){var map={"নতুন":"da-fix-badge-new","কনফার্মড":"da-fix-badge-confirm","প্যাকিং":"da-fix-badge-packing","ডেলিভারির পথে":"da-fix-badge-way","ডেলিভারড":"da-fix-badge-done","বাতিল":"da-fix-badge-cancel","আগের বাকি":"da-fix-badge-warn"};all("span,div,strong,b,small").forEach(function(n){if(n.closest("#da-tabbar")||n.closest("button"))return;var t=T(n);var cls=map[t];if(!cls&&t.indexOf("রাতের")>-1&&t.length<24)cls="da-fix-badge-warn";if(!cls)return;var r=n.getBoundingClientRect();if(r.height>42||r.width>200||r.width<24)return;var inner=false;Array.prototype.forEach.call(n.children,function(ch){if(T(ch)===t)inner=true;});if(inner)return;n.classList.add("da-fix-badge");n.classList.add(cls);});all("span,div,strong,b,small").forEach(function(n){var t=T(n);if(/^৳[০-৯0-9]/.test(t)&&t.length<22&&n.children.length===0)n.classList.add("da-fix-price");if(/^[০-৯0-9]+টা পণ্য$/.test(t))n.classList.add("da-fix-count-pill");});}
function priceFix(){all(".da-fix-product-card").forEach(function(card){var walker=document.createTreeWalker(card,NodeFilter.SHOW_TEXT);var node;while(node=walker.nextNode()){var v=node.nodeValue;var nv=v.replace(/৳([০-৯0-9]+)\.\s+([০-৯0-9])/g,function(m,a,b){return "৳"+a+"."+b;});if(nv!==v)node.nodeValue=nv;}});}
function fix(){if(fixing)return;fixing=true;var steps=[headerVar,markCards,killBlank,unfloat,searchFix,sectionTitles,statusBadges,function(){collapse("পণ্যের জায়গা ও জনপ্রিয়");},function(){collapse("পেজ ডিজাইন");},notifyCompact,filterRow,function(){segmented(["আজ","এই সপ্তাহ","এই মাস","সব সময়","কাস্টম"],3);},function(){segmented(["সবার উপরে","মাঝখানে","একদম নিচে"],2);},khonj,productCards,orderCards,homeRows,moreRows,priceFix];steps.forEach(function(fn){try{fn();}catch(e){}});fixing=false;}
function schedule(){clearTimeout(timer);timer=setTimeout(fix,220);}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",fix);else fix();
new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true});
document.addEventListener("click",function(){setTimeout(fix,350);},true);
})();
// DA-FIX-ALL-V1 END
