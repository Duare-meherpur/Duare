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

    header = make("div", "da-header", "", '<span class="da-header-title">Admin</span>');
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
  function panelCategories() {
    return panelData ? panelData.categories.slice().sort(bySortThenId) : [];
  }
  function panelProductsInCategory(categoryId) {
    if (!panelData) return [];
    return panelData.products
      .filter(function (p) { return String(p.category_id) === String(categoryId); })
      .sort(bySortThenId);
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
      return c.id + ":" + c.name + ":" + panelProductsInCategory(c.id).length;
    }).join("|");
    if (catSig !== panelCatSignature) {
      panelCatSignature = catSig;
      catSelect.innerHTML = "";
      cats.forEach(function (c) {
        var opt = document.createElement("option");
        opt.value = String(c.id);
        opt.textContent = c.name + " (" + bnDigits(panelProductsInCategory(c.id).length) + "টা পণ্য)";
        catSelect.appendChild(opt);
      });
    }
    if (catSelect.value !== String(selectedCategoryId)) catSelect.value = String(selectedCategoryId);

    var list = panelProductsInCategory(selectedCategoryId);
    var prodSig = selectedCategoryId + "|" + list.map(function (p) {
      return p.id + ":" + p.name + ":" + (p.unit || p.unit_label || "") + ":" + p.is_active;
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
          (p.is_active === false ? " (নিষ্ক্রিয়)" : "");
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
        (p.is_active === false ? " পণ্যটা নিষ্ক্রিয়, কাস্টমার এখন দেখবে না।" : ""));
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
    var list = categories || (panelData ? panelData.categories : []);
    var value = String((values && values.categoryValue) || "").trim();
    var text = String((values && values.categoryText) || "").trim();
    var exact = list.filter(function (c) {
      return String(c.id) === value ||
        (c.slug && String(c.slug) === value) ||
        String(c.name || "") === value ||
        String(c.name || "") === text;
    });
    if (exact.length) return exact[0];
    var byLongestName = list.slice().sort(function (a, b) {
      return String(b.name || "").length - String(a.name || "").length;
    });
    var prefix = byLongestName.filter(function (c) {
      return c.name && text.indexOf(c.name) === 0;
    });
    return prefix.length ? prefix[0] : null;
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
        (!cat || String(p.category_id) === String(cat.id));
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
    var catName = cat ? cat.name : values.categoryText;
    var note = "";
    if (mode === "edit") {
      if (!formPositionProductId && panelData) {
        var matched = matchProductForValues(values, panelData.products, panelData.categories);
        if (matched) formPositionProductId = String(matched.id);
      }
      var current = formPositionProductId && panelData
        ? productById(formPositionProductId, panelData.products) : null;
      if (current && cat && String(current.category_id) !== String(cat.id)) {
        note = "ক্যাটাগরি বদলেছো। না বাছলে " + catName +
          " ক্যাটাগরির একদম নিচে যাবে।";
      } else if (current && panelData) {
        var list = panelProductsInCategory(current.category_id);
        var index = -1;
        list.forEach(function (item, i) {
          if (String(item.id) === String(current.id)) index = i;
        });
        var currentCat = null;
        panelData.categories.forEach(function (c) {
          if (String(c.id) === String(current.category_id)) currentCat = c;
        });
        note = "এখন " + (currentCat ? currentCat.name : catName) + " ক্যাটাগরিতে " +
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
      if (before && String(before.category_id) !== String(cat.id)) categoryChanged = true;
    }
    var choice = formPositionChoice || (categoryChanged ? "bottom" : "");
    if (!choice) return;
    pendingFormPosition = {
      mode: mode,
      choice: choice,
      values: values,
      categoryId: cat ? String(cat.id) : "",
      categoryName: cat ? cat.name : values.categoryText,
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
        (!cat || String(p.category_id) === String(cat.id));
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
        panelProductsInCategory(target.category_id), target, pending.choice);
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

