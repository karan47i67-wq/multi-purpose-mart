(function () {
  const isStaff = location.pathname.includes("staff.html") || location.search.includes("manager");
  let vMap = {};

  // Initialize global map
  window.martVariantsMap = {};

  async function loadAllVariants() {
    if (typeof sb === "undefined" || !sb) return;
    try {
      const { data, error } = await sb.from("product_variants").select("*").order("price", { ascending: true }).range(0, 9999);
      if (error) throw error;
      if (Array.isArray(data)) {
        const newMap = {};
        data.forEach(v => {
          const pid = String(v.product_id);
          if (!newMap[pid]) newMap[pid] = [];
          newMap[pid].push(v);
        });
        vMap = newMap;
        window.martVariantsMap = vMap;
      }
    } catch (e) {
      console.warn("Variants load error:", e);
    }
  }

  function buildVariantSelectorUI(prefix, initialList) {
    const box = document.createElement("div");
    box.id = prefix + "_varBox";
    box.style.cssText = "width:100%;box-sizing:border-box;background:var(--surface-2, #f1f5f9);border:1px solid var(--border, #e2e8f0);border-radius:12px;padding:12px;margin:10px 0;text-align:left;";

    let mode = (initialList && initialList.length > 0)
      ? (initialList.every(x => String(x.variant_name || "").trim().startsWith("₹")) ? "RATE" : "WEIGHT")
      : "NONE";
    let rateItems = Array.isArray(initialList)
      ? initialList.filter(x => String(x.variant_name || "").trim().startsWith("₹")).map(x => ({ name: x.variant_name, price: Number(x.price) }))
      : [];
    let weightItems = Array.isArray(initialList)
      ? initialList.filter(x => !String(x.variant_name || "").trim().startsWith("₹")).map(x => ({ name: x.variant_name, price: Number(x.price) }))
      : [];

    box.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--gold, #16a34a);margin-bottom:8px;">Add Variants / Options?</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:8px;">
        <button type="button" data-m="NONE" class="btn btn-sm">No (Single)</button>
        <button type="button" data-m="RATE" class="btn btn-sm">💵 Rate Only</button>
        <button type="button" data-m="WEIGHT" class="btn btn-sm">⚖️ Weight + Rate</button>
      </div>
      <div data-role="list" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;"></div>
      <div data-role="rateForm" style="display:none;gap:6px;align-items:center;">
        <input data-role="rateInp" class="input" type="number" step="1" placeholder="Rate ₹ (e.g. 10, 20)" style="flex:1;min-width:0;" />
        <button type="button" data-role="addRateBtn" class="btn btn-gold btn-sm" style="white-space:nowrap;">+ Add Rate</button>
      </div>
      <div data-role="weightForm" style="display:none;grid-template-columns:1fr 1fr auto;gap:6px;align-items:center;">
        <input data-role="wNameInp" class="input" placeholder="Weight (500g, 1kg)" style="min-width:0;" />
        <input data-role="wPriceInp" class="input" type="number" step="1" placeholder="Rate ₹" style="min-width:0;" />
        <button type="button" data-role="addWeightBtn" class="btn btn-gold btn-sm" style="white-space:nowrap;">+ Add</button>
      </div>
    `;

    const listEl = box.querySelector('[data-role="list"]');
    const rateForm = box.querySelector('[data-role="rateForm"]');
    const weightForm = box.querySelector('[data-role="weightForm"]');

    function syncUI() {
      box.querySelectorAll("button[data-m]").forEach(b => {
        const isAct = b.dataset.m === mode;
        b.style.background = isAct ? "var(--gold, #16a34a)" : "var(--surface, #ffffff)";
        b.style.color = isAct ? "#ffffff" : "var(--text, #0f172a)";
        b.style.border = "1px solid var(--border, #e2e8f0)";
      });
      rateForm.style.display = mode === "RATE" ? "flex" : "none";
      weightForm.style.display = mode === "WEIGHT" ? "grid" : "none";
      listEl.innerHTML = "";
      const activeList = mode === "RATE" ? rateItems : (mode === "WEIGHT" ? weightItems : []);
      activeList.forEach((it, idx) => {
        const pill = document.createElement("span");
        pill.className = "btn btn-ghost btn-sm";
        pill.style.cssText = "font-size:12px;padding:4px 10px;border-color:var(--gold);background:#fff;";
        pill.textContent = (mode === "RATE" ? ("₹" + it.price) : (it.name + " · ₹" + it.price)) + " ✕";
        pill.onclick = () => { activeList.splice(idx, 1); syncUI(); };
        listEl.appendChild(pill);
      });
    }

    box.querySelectorAll("button[data-m]").forEach(b => {
      b.onclick = () => { mode = b.dataset.m; syncUI(); };
    });

    box.querySelector('[data-role="addRateBtn"]').onclick = () => {
      const inp = box.querySelector('[data-role="rateInp"]');
      const pr = Math.round(Number(inp.value || 0));
      if (pr <= 0) { if (typeof showToast === "function") showToast("Enter valid ₹ rate"); return; }
      rateItems.push({ name: "₹" + pr, price: pr });
      inp.value = "";
      syncUI();
    };

    box.querySelector('[data-role="addWeightBtn"]').onclick = () => {
      const wInp = box.querySelector('[data-role="wNameInp"]');
      const pInp = box.querySelector('[data-role="wPriceInp"]');
      const wn = wInp.value.trim();
      const pr = Math.round(Number(pInp.value || 0));
      if (!wn || pr <= 0) { if (typeof showToast === "function") showToast("Enter weight & rate"); return; }
      weightItems.push({ name: wn, price: pr });
      wInp.value = ""; pInp.value = "";
      syncUI();
    };

    box.getVariants = () => (mode === "RATE" ? rateItems : (mode === "WEIGHT" ? weightItems : []));
    box.resetVariants = () => { mode = "NONE"; rateItems = []; weightItems = []; syncUI(); };
    syncUI();
    return box;
  }

  async function saveProductVariantsToDB(productId, variantsList) {
    if (typeof sb === "undefined" || !sb || !productId) return;
    const cleanList = (variantsList || []).map(v => ({
      variant_name: String(v.name).trim(),
      price: Math.round(Number(v.price))
    })).filter(v => v.variant_name && v.price > 0);

    try {
      // First, clear existing variants
      await sb.from("product_variants").delete().eq("product_id", productId);
      
      if (cleanList.length > 0) {
        const { error: insErr } = await sb.from("product_variants").insert(cleanList.map(v => ({
          product_id: productId,
          variant_name: v.variant_name,
          price: v.price,
          stock_qty: 999999
        })));
        if (insErr) throw insErr;
      }
      await loadAllVariants();
    } catch (e) {
      console.error("Variant save error:", e);
      if (typeof showToast === "function") showToast("⚠️ Variant Save Error: " + e.message);
    }
  }

  if (isStaff) {
    function mountStaffForms() {
      // 1. Add Single Item Form
      const addBtn = document.getElementById("addProdBtn");
      if (addBtn && !document.getElementById("newProd_varBox")) {
        const vUI = buildVariantSelectorUI("newProd", []);
        addBtn.parentElement.insertBefore(vUI, addBtn);
        
        // Wrap original add function
        const originalAdd = addBtn.onclick;
        addBtn.onclick = async (e) => {
          const list = vUI.getVariants();
          const nameInp = document.getElementById("newProdName");
          const targetName = nameInp ? nameInp.value.trim() : "";
          
          if (originalAdd) await originalAdd(e);
          
          if (list.length > 0 && targetName) {
            // Wait for product to be created
            let tries = 0;
            const timer = setInterval(async () => {
              tries++;
              if (tries > 20) { clearInterval(timer); return; }
              const { data } = await sb.from("products").select("id").eq("name", targetName).order("id", { ascending: false }).limit(1);
              if (data && data[0]) {
                clearInterval(timer);
                await saveProductVariantsToDB(data[0].id, list);
                vUI.resetVariants();
                if (typeof showToast === "function") showToast("✅ Item + " + list.length + " Variants Saved!");
              }
            }, 500);
          }
        };
      }

      // 2. Edit Modal Mounting
      const modals = document.querySelectorAll(".modal-bg");
      modals.forEach(modal => {
        if (modal.classList.contains("hidden")) return;
        const h3 = modal.querySelector("h3");
        if (h3 && h3.textContent.includes("Edit Store Item")) {
          const nameInp = modal.querySelector("input[type='text']");
          const saveBtn = Array.from(modal.querySelectorAll("button")).find(b => b.textContent.includes("Save Changes"));
          
          if (nameInp && saveBtn && modal.dataset.varMounted !== nameInp.value) {
            const prod = (window.allProducts || []).find(p => String(p.name).trim() === nameInp.value.trim());
            if (prod) {
              const oldBox = modal.querySelector("#editProd_varBox");
              if (oldBox) oldBox.remove();
              
              const vUI = buildVariantSelectorUI("editProd", vMap[String(prod.id)] || []);
              const btnRow = saveBtn.parentElement;
              btnRow.parentElement.insertBefore(vUI, btnRow);
              modal.dataset.varMounted = nameInp.value;
              
              if (!saveBtn.dataset.varSaveBound) {
                saveBtn.dataset.varSaveBound = "1";
                const originalSave = saveBtn.onclick;
                saveBtn.onclick = async (e) => {
                  const updated = vUI.getVariants();
                  await saveProductVariantsToDB(prod.id, updated);
                  if (originalSave) await originalSave(e);
                  modal.dataset.varMounted = ""; // Reset for next use
                };
              }
            }
          }
        }
      });
    }
    setInterval(mountStaffForms, 1000);
  } else {
    // Customer Side Pill Selection
    const st = document.createElement("style");
    st.textContent = `
      .mv-pill-bar { display: flex; gap: 6px; overflow-x: auto; padding: 4px 0; margin: 6px 0; scrollbar-width: none; }
      .mv-pill-bar::-webkit-scrollbar { display: none; }
      .mv-pill { flex-shrink: 0; border: 1px solid var(--border, #e2e8f0); background: var(--surface, #fff); color: var(--text, #0f172a); border-radius: 8px; padding: 4px 10px; font-size: 12px; font-weight: 700; cursor: pointer; transition: all 0.2s; }
      .mv-pill.active { border-color: var(--gold, #16a34a); background: #dcfce7; color: #15803d; font-weight: 800; transform: scale(1.05); }
    `;
    document.head.appendChild(st);

    const pickedVariants = {};

    function drawPills() {
      if (!window.allProducts || !Array.isArray(window.allProducts)) return;
      
      const cards = document.querySelectorAll("#productGrid > .card, .grid > .card");
      cards.forEach(card => {
        const nameEl = card.querySelector(".card-name");
        if (!nameEl) return;
        
        const prod = window.allProducts.find(p => p.name === nameEl.textContent.trim());
        if (!prod) return;
        
        const variants = vMap[String(prod.id)];
        if (!variants || variants.length === 0) {
          const oldBar = card.querySelector(".mv-pill-bar");
          if (oldBar) oldBar.remove();
          return;
        }

        const sig = variants.map(v => v.variant_name + v.price).join("|");
        const existingBar = card.querySelector(".mv-pill-bar");
        if (existingBar && existingBar.dataset.sig === sig) return;
        if (existingBar) existingBar.remove();

        const bar = document.createElement("div");
        bar.className = "mv-pill-bar";
        bar.dataset.sig = sig;

        const priceEl = card.querySelector(".card-price");
        const addBtn = card.querySelector(".btn-gold");

        function updatePrice(v) {
          if (priceEl) priceEl.textContent = "₹" + Math.round(Number(v.price));
          pickedVariants[prod.id] = v;
        }

        variants.forEach((v, idx) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "mv-pill" + (idx === 0 ? " active" : "");
          b.textContent = v.variant_name;
          b.onclick = (e) => {
            e.stopPropagation();
            bar.querySelectorAll(".mv-pill").forEach(p => p.classList.remove("active"));
            b.classList.add("active");
            updatePrice(v);
          };
          bar.appendChild(b);
          if (idx === 0) updatePrice(v);
        });

        nameEl.insertAdjacentElement("afterend", bar);

        if (addBtn) {
          addBtn.onclick = (e) => {
            e.stopPropagation();
            const v = pickedVariants[prod.id] || variants[0];
            const key = String(prod.id) + "_v_" + v.id;
            const displayName = prod.name + " (" + v.variant_name + ")";
            
            if (typeof window.cart !== "undefined") {
              if (!window.cart[key]) {
                window.cart[key] = { id: key, name: displayName, price: Math.round(Number(v.price)), qty: 0 };
              }
              window.cart[key].qty += 1;
              if (typeof window.playSound === "function") window.playSound("tap");
              if (typeof window.updateCartBar === "function") window.updateCartBar();
              if (typeof window.showToast === "function") window.showToast("Added " + displayName);
              if (typeof window.renderGrid === "function") window.renderGrid();
            }
          };
        }
      });
    }
    setInterval(drawPills, 1000);
  }

  // Boot sequence
  const bootInterval = setInterval(async () => {
    if (typeof sb !== "undefined" && sb) {
      clearInterval(bootInterval);
      await loadAllVariants();
      if (!isStaff && typeof window.renderGrid === "function") window.renderGrid();
    }
  }, 500);

  // Expose loadAllVariants for external refresh
  window.loadAllMartVariants = loadAllVariants;
})();

// ==========================================
// CUSTOMER ITEM TAP DETAIL & VARIANT PICKER POPUP (CLEAN WHITE UI)
// ==========================================
(function initCustomerItemTapModal() {
  if (location.pathname.includes("staff")) return;

  const modalHtml =
    '<div id="martCustItemModal" class="modal-bg hidden" style="z-index:99999;" onclick="if(event.target===this)this.classList.add(\'hidden\')">' +
      '<div class="modal" style="max-width:400px;background:#ffffff;color:#0f172a;border-radius:18px;padding:16px;text-align:left;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
          '<span id="mcimCat" style="font-size:11px;font-weight:800;color:#15803d;background:#dcfce7;padding:3px 10px;border-radius:999px;">Category</span>' +
          '<button type="button" class="btn btn-ghost btn-sm" style="color:#0f172a;" onclick="document.getElementById(\'martCustItemModal\').classList.add(\'hidden\')">✕</button>' +
        '</div>' +
        '<div style="display:flex;gap:12px;align-items:center;margin-bottom:12px;">' +
          '<img id="mcimImg" src="" alt="Item" style="width:84px;height:84px;object-fit:contain;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:6px;flex-shrink:0;" />' +
          '<div style="flex:1;min-width:0;">' +
            '<div id="mcimName" style="font-size:16px;font-weight:800;color:#0f172a;line-height:1.25;margin-bottom:4px;">Item Name</div>' +
            '<div id="mcimSub" style="font-size:13px;font-weight:800;color:#16a34a;">₹0</div>' +
          '</div>' +
        '</div>' +
        '<div id="mcimBody" style="max-height:220px;overflow-y:auto;border-top:1px solid #e2e8f0;padding-top:10px;"></div>' +
        '<button type="button" class="btn btn-green w-full" style="margin-top:12px;font-weight:800;" onclick="document.getElementById(\'martCustItemModal\').classList.add(\'hidden\')">✓ Done</button>' +
      '</div>' +
    '</div>';

  function ensureModal() {
    if (!document.getElementById("martCustItemModal")) {
      document.body.insertAdjacentHTML("beforeend", modalHtml);
    }
  }

  function makeStepperRow(label, price, cartKey, itemNameForCart, productId) {
    const row = document.createElement("div");
    row.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:6px;";

    const left = document.createElement("div");
    const lSpan = document.createElement("span");
    lSpan.style.cssText = "font-weight:800;font-size:13px;color:#0f172a;";
    lSpan.textContent = label;
    left.appendChild(lSpan);
    if (!String(label).trim().startsWith("₹")) {
      const pSpan = document.createElement("span");
      pSpan.style.cssText = "font-weight:800;font-size:13px;color:#16a34a;margin-left:6px;";
      pSpan.textContent = "· ₹" + price;
      left.appendChild(pSpan);
    }

    const ctrl = document.createElement("div");
    ctrl.style.cssText = "display:flex;align-items:center;gap:8px;";

    const qSpan = document.createElement("span");
    qSpan.style.cssText = "font-weight:900;font-size:14px;min-width:18px;text-align:center;color:#0f172a;";
    qSpan.textContent = String((typeof cart !== "undefined" && cart[cartKey]) ? (cart[cartKey].qty || 0) : 0);

    const bMin = document.createElement("button");
    bMin.type = "button";
    bMin.textContent = "−";
    bMin.style.cssText = "width:28px;height:28px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:900;font-size:16px;cursor:pointer;";
    bMin.onclick = () => {
      if (typeof cart === "undefined" || !cart[cartKey]) return;
      cart[cartKey].qty = (Number(cart[cartKey].qty) || 1) - 1;
      if (cart[cartKey].qty <= 0) delete cart[cartKey];
      qSpan.textContent = String(cart[cartKey] ? cart[cartKey].qty : 0);
      if (typeof playSound === "function") playSound("tap");
      if (typeof updateCartBar === "function") updateCartBar();
    };

    const bPlus = document.createElement("button");
    bPlus.type = "button";
    bPlus.textContent = "+";
    bPlus.style.cssText = "width:28px;height:28px;border-radius:8px;border:1px solid #16a34a;background:#16a34a;color:#fff;font-weight:900;font-size:16px;cursor:pointer;";
    bPlus.onclick = () => {
      if (typeof cart === "undefined") return;
      if (!cart[cartKey]) {
        cart[cartKey] = { id: cartKey, product_id: productId, name: itemNameForCart, price: price, qty: 0 };
      }
      cart[cartKey].qty = (Number(cart[cartKey].qty) || 0) + 1;
      qSpan.textContent = String(cart[cartKey].qty);
      if (typeof playSound === "function") playSound("tap");
      if (typeof updateCartBar === "function") updateCartBar();
    };

    ctrl.append(bMin, qSpan, bPlus);
    row.append(left, ctrl);
    return row;
  }

  window.openMartCustomerItemPopup = async function (prod) {
    if (!prod) return;
    ensureModal();
    if (typeof window.loadAllMartVariants === "function") {
      await window.loadAllMartVariants();
    }
    const vars = (window.martVariantsMap && window.martVariantsMap[String(prod.id)]) || [];

    document.getElementById("mcimCat").textContent = prod.category || "Store Item";
    document.getElementById("mcimImg").src = prod.image_url || "icon-512.png";
    document.getElementById("mcimName").textContent = prod.name;
    document.getElementById("mcimSub").textContent = vars.length > 0
      ? (vars.length + " Pack / Weight Options Available")
      : ("₹" + Math.round(Number(prod.price) || 0));

    const body = document.getElementById("mcimBody");
    body.innerHTML = "";

    if (vars.length > 1) {
      vars.forEach(v => {
        const pr = Math.round(Number(v.price) || 0);
        const lbl = String(v.variant_name).trim();
        const cartLbl = lbl.startsWith("₹") ? (lbl + " Pack") : lbl;
        const key = String(prod.id) + "_v_" + v.id;
        body.appendChild(makeStepperRow(lbl, pr, key, prod.name + " (" + cartLbl + ")", prod.id));
      });
    } else {
      const basePr = Math.round(Number(prod.price) || 0);
      body.appendChild(makeStepperRow("Standard Pack", basePr, String(prod.id), prod.name, prod.id));
    }

    document.getElementById("martCustItemModal").classList.remove("hidden");
  };

  document.addEventListener("click", (e) => {
    if (e.target.closest("button") || e.target.closest("input") || e.target.closest("#martCustItemModal")) return;
    const card = e.target.closest("#productGrid > div");
    if (!card || typeof allProducts === "undefined") return;
    const titleEl = Array.from(card.querySelectorAll("div,h3,h4,strong")).find(el =>
      el.children.length === 0 && allProducts.some(p => String(p.name).trim() === el.textContent.trim())
    );
    if (!titleEl) return;
    const prod = allProducts.find(p => String(p.name).trim() === titleEl.textContent.trim());
    if (prod) window.openMartCustomerItemPopup(prod);
  });
})();

// ==========================================
// STAFF QUICK VARIANTS BUTTON NEXT TO EVERY INVENTORY ITEM
// ==========================================
(function initStaffQuickVariantsButton() {
  if (!location.pathname.includes("staff")) return;

  const qModalHtml =
    '<div id="staffQuickVarModal" class="modal-bg hidden" style="z-index:99999;" onclick="if(event.target===this)this.classList.add(\'hidden\')">' +
      '<div class="modal" style="max-width:410px;padding:16px;text-align:left;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
          '<h3 id="sqvTitle" style="margin:0;color:var(--gold);font-size:16px;">⚖️ Quick Variants</h3>' +
          '<button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById(\'staffQuickVarModal\').classList.add(\'hidden\')">✕</button>' +
        '</div>' +
        '<div id="sqvMount"></div>' +
        '<div style="display:flex;gap:8px;margin-top:12px;">' +
          '<button type="button" class="btn btn-ghost" style="flex:1;" onclick="document.getElementById(\'staffQuickVarModal\').classList.add(\'hidden\')">Cancel</button>' +
          '<button type="button" id="sqvSaveBtn" class="btn btn-green" style="flex:1.4;font-weight:800;">✓ Save Variants</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  function ensureQuickVarModal() {
    if (!document.getElementById("staffQuickVarModal")) {
      document.body.insertAdjacentHTML("beforeend", qModalHtml);
    }
  }

  window.openStaffQuickVariants = async function (prod) {
    if (!prod) return;
    ensureQuickVarModal();
    if (typeof window.loadAllMartVariants === "function") {
      await window.loadAllMartVariants();
    }
    const existing = (window.martVariantsMap && window.martVariantsMap[String(prod.id)]) || [];
    document.getElementById("sqvTitle").textContent = "⚖️ " + prod.name;

    const mount = document.getElementById("sqvMount");
    mount.innerHTML = "";

    let mode = existing.length > 0
      ? (existing.every(x => String(x.variant_name || "").trim().startsWith("₹")) ? "RATE" : "WEIGHT")
      : "NONE";
    let qRateItems = existing.filter(x => String(x.variant_name || "").trim().startsWith("₹")).map(x => ({ name: x.variant_name, price: Number(x.price) }));
    let qWeightItems = existing.filter(x => !String(x.variant_name || "").trim().startsWith("₹")).map(x => ({ name: x.variant_name, price: Number(x.price) }));

    const wrap = document.createElement("div");
    wrap.style.cssText = "background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:12px;";
    wrap.innerHTML =
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:10px;">' +
        '<button type="button" data-m="NONE" class="btn btn-sm" style="padding:7px 4px;font-size:11px;">No (Single)</button>' +
        '<button type="button" data-m="RATE" class="btn btn-sm" style="padding:7px 4px;font-size:11px;">💵 Rate Only</button>' +
        '<button type="button" data-m="WEIGHT" class="btn btn-sm" style="padding:7px 4px;font-size:11px;">⚖️ Weight + Rate</button>' +
      '</div>' +
      '<div data-role="list" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;"></div>' +
      '<div data-role="rateForm" style="display:none;gap:6px;">' +
        '<input data-role="rateInp" class="input" type="number" step="0.01" placeholder="Rate ₹ (e.g. 5, 10, 20)" style="flex:1;min-width:0;" />' +
        '<button type="button" data-role="addRateBtn" class="btn btn-gold btn-sm">+ Add</button>' +
      '</div>' +
      '<div data-role="weightForm" style="display:none;grid-template-columns:1fr 1fr auto;gap:6px;">' +
        '<input data-role="wNameInp" class="input" placeholder="Weight (500g, 1kg)" style="min-width:0;" />' +
        '<input data-role="wPriceInp" class="input" type="number" step="0.01" placeholder="Rate ₹" style="min-width:0;" />' +
        '<button type="button" data-role="addWeightBtn" class="btn btn-gold btn-sm">+ Add</button>' +
      '</div>';

    const listEl = wrap.querySelector('[data-role="list"]');
    const rateForm = wrap.querySelector('[data-role="rateForm"]');
    const weightForm = wrap.querySelector('[data-role="weightForm"]');

    function render() {
      wrap.querySelectorAll("button[data-m]").forEach(b => {
        b.className = "btn btn-sm " + (b.dataset.m === mode ? "btn-gold" : "btn-ghost");
      });
      rateForm.style.display = mode === "RATE" ? "flex" : "none";
      weightForm.style.display = mode === "WEIGHT" ? "grid" : "none";
      listEl.innerHTML = "";
      const qActive = mode === "RATE" ? qRateItems : (mode === "WEIGHT" ? qWeightItems : []);
      qActive.forEach((it, idx) => {
        const chip = document.createElement("span");
        chip.className = "btn btn-ghost btn-sm";
        chip.style.cssText = "font-size:12px;padding:4px 10px;border-color:var(--gold);background:#fff;";
        chip.textContent = (mode === "RATE" ? ("₹" + it.price) : (it.name + " · ₹" + it.price)) + " ✕";
        chip.onclick = () => { qActive.splice(idx, 1); render(); };
        listEl.appendChild(chip);
      });
    }

    wrap.querySelectorAll("button[data-m]").forEach(b => {
      b.onclick = () => { mode = b.dataset.m; render(); };
    });

    wrap.querySelector('[data-role="addRateBtn"]').onclick = () => {
      const inp = wrap.querySelector('[data-role="rateInp"]');
      const pr = Number(inp.value || 0);
      if (pr <= 0) { if (typeof showToast === "function") showToast("Enter valid ₹ rate"); return; }
      qRateItems.push({ name: "₹" + pr, price: pr });
      inp.value = "";
      render();
    };

    wrap.querySelector('[data-role="addWeightBtn"]').onclick = () => {
      const wInp = wrap.querySelector('[data-role="wNameInp"]');
      const pInp = wrap.querySelector('[data-role="wPriceInp"]');
      const wn = wInp.value.trim();
      const pr = Number(pInp.value || 0);
      if (!wn || pr <= 0) { if (typeof showToast === "function") showToast("Enter weight & rate"); return; }
      qWeightItems.push({ name: wn, price: pr });
      wInp.value = ""; pInp.value = "";
      render();
    };

    render();
    mount.appendChild(wrap);

    const saveBtn = document.getElementById("sqvSaveBtn");
    saveBtn.onclick = async () => {
      if (typeof sb === "undefined" || !sb) return;
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      try {
        const finalItems = mode === "RATE" ? qRateItems : (mode === "WEIGHT" ? qWeightItems : []);
        await sb.from("product_variants").delete().eq("product_id", prod.id);
        if (finalItems.length > 0) {
          await sb.from("product_variants").insert(finalItems.map(v => ({
            product_id: prod.id,
            variant_name: String(v.name).trim(),
            price: Number(v.price),
            stock_qty: 999999
          })));
        }
        if (typeof window.loadAllMartVariants === "function") await window.loadAllMartVariants();
        document.getElementById("staffQuickVarModal").classList.add("hidden");
        if (typeof filterInvList === "function") filterInvList();
        if (typeof showToast === "function") showToast("✅ Variants Saved for " + prod.name + "!");
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = "✓ Save Variants";
      }
    };

    document.getElementById("staffQuickVarModal").classList.remove("hidden");
  };

  // Attach clean Quick Variants button next to Edit button on every row in #invList
  setInterval(() => {
    const invBox = document.getElementById("invList");
    if (!invBox || typeof allProducts === "undefined") return;
    invBox.querySelectorAll(".row-item").forEach(row => {
      if (row.querySelector(".sqv-row-btn")) return;
      const editBtn = Array.from(row.querySelectorAll("button")).find(b => b.textContent.includes("Edit"));
      if (!editBtn) return;
      const rowTxt = row.textContent || "";
      const sortedProds = [...allProducts].filter(p => p && p.name).sort((a, b) => String(b.name).trim().length - String(a.name).trim().length);
      const prod = sortedProds.find(p => rowTxt.includes(String(p.name).trim()));
      if (!prod) return;

      const count = (window.martVariantsMap && window.martVariantsMap[String(prod.id)] || []).length;
      if (count > 0) {
        const rateInp = row.querySelector("input[type=number]");
        if (rateInp) rateInp.style.display = "none";
      }
      const qb = document.createElement("button");
      qb.type = "button";
      qb.className = "btn btn-ghost btn-sm sqv-row-btn";
      qb.style.cssText = "border-color:var(--gold);color:var(--gold);font-size:11px;padding:4px 8px;white-space:nowrap;";
      qb.textContent = count > 0 ? ("⚖️ Variants (" + count + ")") : "⚖️ + Variants";
      qb.onclick = (e) => { e.stopPropagation(); window.openStaffQuickVariants(prod); };
      editBtn.parentElement.insertBefore(qb, editBtn);
    });
  }, 500);
})();


// ==========================================
// EXACT B2C HORIZONTAL CARD + VISIBLE VARIANT PILLS RENDERER (MOBILE & LAPTOP)
// ==========================================
(function initExactB2CCardRenderer() {
  if (location.pathname.includes("staff")) return;

  const css = document.createElement("style");
  css.id = "martBulletproofB2CCss";
  css.textContent =
    "#productGrid{display:grid!important;grid-template-columns:1fr!important;gap:12px!important;padding:8px 0 95px!important}" +
    "@media(min-width:768px){#productGrid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:14px!important}}" +
    "@media(min-width:1100px){#productGrid{grid-template-columns:repeat(3,minmax(0,1fr))!important}}" +
    "#productGrid > .b2c-card{display:block!important;background:#ffffff!important;border:1px solid #e2e8f0!important;border-radius:16px!important;padding:12px!important;box-shadow:0 2px 8px rgba(15,23,42,0.04)!important;width:100%!important;box-sizing:border-box!important}" +
    ".b2c-top{display:flex!important;flex-direction:row!important;gap:12px!important;align-items:center!important;width:100%!important}" +
    ".b2c-left{width:104px!important;flex-shrink:0!important;text-align:center!important}" +
    ".b2c-left img{width:104px!important;height:106px!important;object-fit:contain!important;background:#f8fafc!important;border:1px solid #eef2f6!important;border-radius:12px!important;padding:2px!important;display:block!important;margin:0!important}" +
    ".b2c-cat{display:inline-block!important;margin-top:5px!important;font-size:10px!important;font-weight:800!important;color:#4f46e5!important;background:#eef2ff!important;padding:2px 7px!important;border-radius:6px!important;max-width:88px!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}" +
    ".b2c-right{flex:1!important;min-width:0!important;display:flex!important;flex-direction:column!important;align-items:stretch!important;text-align:left!important}" +
    ".b2c-name{font-size:15px!important;font-weight:800!important;color:#0f172a!important;line-height:1.25!important;margin-bottom:4px!important;word-break:break-word!important}" +
    ".b2c-rate-row{display:flex!important;align-items:baseline!important;gap:6px!important;margin-bottom:8px!important}" +
    ".b2c-rate-lbl{font-size:10px!important;font-weight:700!important;color:#64748b!important;text-transform:uppercase!important}" +
    ".b2c-rate{font-size:18px!important;font-weight:900!important;color:#16a34a!important}" +
    ".b2c-add{display:block!important;width:100%!important;padding:9px 14px!important;border-radius:10px!important;border:1.5px solid #2563eb!important;background:#eff6ff!important;color:#1d4ed8!important;font-size:13px!important;font-weight:800!important;text-align:center!important;cursor:pointer!important;white-space:nowrap!important}" +
    ".b2c-pills{display:flex!important;flex-wrap:wrap!important;gap:7px!important;margin-top:10px!important;padding-top:9px!important;border-top:1px dashed #e2e8f0!important;width:100%!important}" +
    ".b2c-pill{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:auto!important;min-width:58px!important;padding:6px 14px!important;border-radius:999px!important;border:1.5px solid #cbd5e1!important;background:#ffffff!important;color:#0f172a!important;font-size:12px!important;font-weight:800!important;cursor:pointer!important;white-space:nowrap!important}" +
    ".b2c-pill.active{border-color:#2563eb!important;background:#eff6ff!important;color:#1d4ed8!important}";
  document.head.appendChild(css);

  const selectedVar = {};

  function formatCleanPillLabel(v) {
    const raw = String(v.variant_name || "").trim();
    const pr = Math.round(Number(v.price) || 0);
    if (!raw || raw.toUpperCase() === "RS" || raw === "₹") return "₹" + pr;
    return raw;
  }

  function rebuildB2CCards() {
    if (typeof allProducts === "undefined" || !Array.isArray(allProducts)) return;
    const grid = document.getElementById("productGrid");
    if (!grid) return;

    Array.from(grid.children).forEach(card => {
      const rawTxt = card.textContent || "";
      let prod = card.dataset.prodId ? allProducts.find(p => String(p.id) === card.dataset.prodId) : null;
      if (!prod) {
        const sortedProds = [...allProducts].filter(p => p && p.name).sort((a, b) => String(b.name).trim().length - String(a.name).trim().length);
        prod = sortedProds.find(p => rawTxt.includes(String(p.name).trim()));
      }
      if (prod) card.dataset.prodId = String(prod.id);
      if (!prod) return;

      const vars = (window.martVariantsMap && window.martVariantsMap[String(prod.id)]) || [];
      const getActiveKey = (vObj) => vObj ? (String(prod.id) + "_v_" + vObj.id) : String(prod.id);
      let activeV = vars.length > 0 ? (vars.find(x => selectedVar[prod.id] && x.id === selectedVar[prod.id].id) || vars[0]) : null;
      if (activeV) selectedVar[prod.id] = activeV;

      const curKey = getActiveKey(activeV);
      const curQty = (typeof cart !== "undefined" && cart[curKey]) ? (Number(cart[curKey].qty) || 0) : 0;
      const sig = prod.id + "_" + prod.price + "_q" + curQty + "_" + (activeV ? activeV.id : "base") + "_" + vars.map(v => v.id + ":" + v.variant_name + ":" + v.price).join("|");
      if (card.dataset.b2cSig === sig) return;

      card.dataset.b2cSig = sig;
      card.className = "b2c-card";
      card.innerHTML = "";

      const top = document.createElement("div");
      top.className = "b2c-top";

      const left = document.createElement("div");
      left.className = "b2c-left";
      const img = document.createElement("img");
      img.src = prod.image_url || "icon-512.png";
      img.alt = prod.name;
      const cat = document.createElement("div");
      cat.className = "b2c-cat";
      cat.textContent = prod.category || "Store";
      left.append(img, cat);

      const right = document.createElement("div");
      right.className = "b2c-right";
      const nm = document.createElement("div");
      nm.className = "b2c-name";
      nm.textContent = prod.name;

      const rRow = document.createElement("div");
      rRow.className = "b2c-rate-row";
      const rLbl = document.createElement("span");
      rLbl.className = "b2c-rate-lbl";
      rLbl.textContent = "Rate";
      const rVal = document.createElement("span");
      rVal.className = "b2c-rate";
      rVal.textContent = "₹" + Math.round(Number(activeV ? activeV.price : prod.price) || 0);
      rRow.append(rLbl, rVal);

      const actionArea = document.createElement("div");
      actionArea.style.width = "100%";

      function renderActionControl() {
        actionArea.innerHTML = "";
        const vNow = selectedVar[prod.id] || null;
        const kNow = getActiveKey(vNow);
        const qNow = (typeof cart !== "undefined" && cart[kNow]) ? (Number(cart[kNow].qty) || 0) : 0;

        if (qNow > 0) {
          const step = document.createElement("div");
          step.style.cssText = "display:flex;align-items:center;justify-content:space-between;width:100%;background:#16a34a;color:#fff;border-radius:10px;padding:4px 8px;box-sizing:border-box;font-weight:900;";

          const bMin = document.createElement("button");
          bMin.type = "button";
          bMin.textContent = "−";
          bMin.style.cssText = "width:34px;height:30px;border:none;background:rgba(255,255,255,0.2);color:#fff;border-radius:8px;font-size:18px;font-weight:900;cursor:pointer;padding:0;margin:0;";
          bMin.onclick = (e) => {
            e.stopPropagation();
            if (typeof cart === "undefined" || !cart[kNow]) return;
            cart[kNow].qty = qNow - 1;
            if (cart[kNow].qty <= 0) delete cart[kNow];
                        if (typeof updateCartBar === "function") updateCartBar();
            card.dataset.b2cSig = "";
            rebuildB2CCards();
          };

          const qLbl = document.createElement("span");
          qLbl.style.cssText = "font-size:15px;font-weight:900;";
          qLbl.textContent = qNow + " Added";

          const bPlus = document.createElement("button");
          bPlus.type = "button";
          bPlus.textContent = "+";
          bPlus.style.cssText = "width:34px;height:30px;border:none;background:rgba(255,255,255,0.2);color:#fff;border-radius:8px;font-size:18px;font-weight:900;cursor:pointer;padding:0;margin:0;";
          bPlus.onclick = (e) => {
            e.stopPropagation();
            if (typeof cart === "undefined" || !cart[kNow]) return;
            cart[kNow].qty = qNow + 1;
                        if (typeof updateCartBar === "function") updateCartBar();
            card.dataset.b2cSig = "";
            rebuildB2CCards();
          };

          step.append(bMin, qLbl, bPlus);
          actionArea.appendChild(step);
        } else {
          const addBtn = document.createElement("button");
          addBtn.type = "button";
          addBtn.className = "b2c-add";
          addBtn.textContent = "Add to Cart";
          addBtn.onclick = (e) => {
            e.stopPropagation();
            if (typeof cart === "undefined") return;
            if (vNow) {
              const cleanName = formatCleanPillLabel(vNow);
              const lbl = cleanName.startsWith("₹") ? (cleanName + " Pack") : cleanName;
              cart[kNow] = { id: kNow, product_id: prod.id, name: prod.name + " (" + lbl + ")", price: Math.round(Number(vNow.price) || 0), qty: 1 };
              if (typeof showToast === "function") showToast("Added " + prod.name + " (" + lbl + ")");
            } else {
              cart[kNow] = { id: kNow, product_id: prod.id, name: prod.name, price: Math.round(Number(prod.price) || 0), qty: 1 };
              if (typeof showToast === "function") showToast("Added " + prod.name);
            }
                        if (typeof updateCartBar === "function") updateCartBar();
            card.dataset.b2cSig = "";
            rebuildB2CCards();
          };
          actionArea.appendChild(addBtn);
        }
      }

      renderActionControl();
      right.append(nm, rRow, actionArea);
      top.append(left, right);
      card.appendChild(top);

      if (vars.length > 0) {
        const pillRow = document.createElement("div");
        pillRow.className = "b2c-pills";
        vars.forEach(v => {
          const vKey = getActiveKey(v);
          const vQty = (typeof cart !== "undefined" && cart[vKey]) ? (Number(cart[vKey].qty) || 0) : 0;
          const pb = document.createElement("button");
          pb.type = "button";
          pb.className = "b2c-pill" + (activeV && v.id === activeV.id ? " active" : "");
          pb.textContent = formatCleanPillLabel(v) + (vQty > 0 ? (" (" + vQty + ")") : "");
          pb.onclick = (e) => {
            e.stopPropagation();
            selectedVar[prod.id] = v;
            pillRow.querySelectorAll(".b2c-pill").forEach(x => x.classList.remove("active"));
            pb.classList.add("active");
            rVal.textContent = "₹" + Math.round(Number(v.price) || 0);
            renderActionControl();
          };
          pillRow.appendChild(pb);
        });
        card.appendChild(pillRow);
      }
    });
  }

  
  if (typeof window.renderGrid === "function") {
    const _origRG = window.renderGrid;
    window.renderGrid = function () {
      _origRG.apply(this, arguments);
      rebuildB2CCards();
    };
  }
  setInterval(rebuildB2CCards, 350);
})();
