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
    let items = Array.isArray(initialList)
      ? initialList.map(x => ({ name: x.variant_name, price: Number(x.price) }))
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
      items.forEach((it, idx) => {
        const pill = document.createElement("span");
        pill.className = "btn btn-ghost btn-sm";
        pill.style.cssText = "font-size:12px;padding:4px 10px;border-color:var(--gold, #16a34a);background:#fff;";
        pill.textContent = (mode === "RATE" ? ("₹" + it.price) : (it.name + " · ₹" + it.price)) + " ✕";
        pill.onclick = () => { items.splice(idx, 1); syncUI(); };
        listEl.appendChild(pill);
      });
    }

    box.querySelectorAll("button[data-m]").forEach(b => {
      b.onclick = () => { mode = b.dataset.m; if (mode === "NONE") items = []; syncUI(); };
    });

    box.querySelector('[data-role="addRateBtn"]').onclick = () => {
      const inp = box.querySelector('[data-role="rateInp"]');
      const pr = Math.round(Number(inp.value || 0));
      if (pr <= 0) { if (typeof showToast === "function") showToast("Enter valid ₹ rate"); return; }
      items.push({ name: "₹" + pr, price: pr });
      inp.value = "";
      syncUI();
    };

    box.querySelector('[data-role="addWeightBtn"]').onclick = () => {
      const wInp = box.querySelector('[data-role="wNameInp"]');
      const pInp = box.querySelector('[data-role="wPriceInp"]');
      const wn = wInp.value.trim();
      const pr = Math.round(Number(pInp.value || 0));
      if (!wn || pr <= 0) { if (typeof showToast === "function") showToast("Enter weight & rate"); return; }
      items.push({ name: wn, price: pr });
      wInp.value = ""; pInp.value = "";
      syncUI();
    };

    box.getVariants = () => (mode === "NONE" ? [] : items);
    box.resetVariants = () => { mode = "NONE"; items = []; syncUI(); };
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
