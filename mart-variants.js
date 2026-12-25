(function () {
  const isStaff = location.pathname.includes("staff");
  let vMap = {};

  async function loadAllVariants() {
    if (typeof sb === "undefined" || !sb) return;
    try {
      const { data } = await sb.from("product_variants").select("*").order("price", { ascending: true }).range(0, 9999);
      if (Array.isArray(data)) {
        vMap = {};
        data.forEach(v => {
          const pid = String(v.product_id);
          if (!vMap[pid]) vMap[pid] = [];
          vMap[pid].push(v);
        });
        window.martVariantsMap = vMap;
      }
    } catch (e) {}
  }

  function buildVariantSelectorUI(prefix, initialList) {
    const box = document.createElement("div");
    box.id = prefix + "_varBox";
    box.style.cssText = "width:100%;box-sizing:border-box;background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:12px;margin:10px 0;text-align:left;";

    let mode = (initialList && initialList.length > 0)
      ? (initialList.every(x => String(x.variant_name || "").trim().startsWith("₹")) ? "RATE" : "WEIGHT")
      : "NONE";
    let items = Array.isArray(initialList)
      ? initialList.map(x => ({ name: x.variant_name, price: Number(x.price) }))
      : [];

    box.innerHTML =
      '<div style="font-size:12px;font-weight:800;color:var(--gold);margin-bottom:8px;">Add Variants / Options?</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:8px;">' +
        '<button type="button" data-m="NONE" class="btn btn-sm" style="padding:7px 4px;font-size:11px;">No (Single)</button>' +
        '<button type="button" data-m="RATE" class="btn btn-sm" style="padding:7px 4px;font-size:11px;">💵 Rate Only</button>' +
        '<button type="button" data-m="WEIGHT" class="btn btn-sm" style="padding:7px 4px;font-size:11px;">⚖️ Weight + Rate</button>' +
      '</div>' +
      '<div data-role="list" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;"></div>' +
      '<div data-role="rateForm" style="display:none;gap:6px;align-items:center;">' +
        '<input data-role="rateInp" class="input" type="number" step="0.01" placeholder="Rate ₹ (e.g. 10, 20)" style="flex:1;min-width:0;" />' +
        '<button type="button" data-role="addRateBtn" class="btn btn-gold btn-sm" style="white-space:nowrap;">+ Add Rate</button>' +
      '</div>' +
      '<div data-role="weightForm" style="display:none;grid-template-columns:1fr 1fr auto;gap:6px;align-items:center;">' +
        '<input data-role="wNameInp" class="input" placeholder="Weight (500g, 1kg)" style="min-width:0;" />' +
        '<input data-role="wPriceInp" class="input" type="number" step="0.01" placeholder="Rate ₹" style="min-width:0;" />' +
        '<button type="button" data-role="addWeightBtn" class="btn btn-gold btn-sm" style="white-space:nowrap;">+ Add</button>' +
      '</div>';

    const listEl = box.querySelector('[data-role="list"]');
    const rateForm = box.querySelector('[data-role="rateForm"]');
    const weightForm = box.querySelector('[data-role="weightForm"]');

    function syncUI() {
      box.querySelectorAll("button[data-m]").forEach(b => {
        b.className = "btn btn-sm " + (b.dataset.m === mode ? "btn-gold" : "btn-ghost");
      });
      rateForm.style.display = mode === "RATE" ? "flex" : "none";
      weightForm.style.display = mode === "WEIGHT" ? "grid" : "none";
      listEl.innerHTML = "";
      items.forEach((it, idx) => {
        const pill = document.createElement("span");
        pill.className = "btn btn-ghost btn-sm";
        pill.style.cssText = "font-size:12px;padding:4px 10px;border-color:var(--gold);background:#fff;";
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
      const pr = Number(inp.value || 0);
      if (pr <= 0) { if (typeof showToast === "function") showToast("Enter valid ₹ rate"); return; }
      items.push({ name: "₹" + pr, price: pr });
      inp.value = "";
      syncUI();
    };

    box.querySelector('[data-role="addWeightBtn"]').onclick = () => {
      const wInp = box.querySelector('[data-role="wNameInp"]');
      const pInp = box.querySelector('[data-role="wPriceInp"]');
      const wn = wInp.value.trim();
      const pr = Number(pInp.value || 0);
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
      name: String(v.name).trim(),
      price: Number(v.price)
    })).filter(v => v.name && v.price > 0);

    const numId = Number(productId);
    let savedOk = false;
    if (!Number.isNaN(numId)) {
      const { error: rpcErr } = await sb.rpc("mart_replace_product_variants", {
        p_pin: typeof managerPin !== "undefined" ? managerPin : "",
        p_product_id: numId,
        p_variants: cleanList
      });
      if (!rpcErr) savedOk = true;
    }

    if (!savedOk) {
      await sb.from("product_variants").delete().eq("product_id", productId);
      if (cleanList.length > 0) {
        const { error: insErr } = await sb.from("product_variants").insert(cleanList.map(v => ({
          product_id: productId,
          variant_name: v.name,
          price: v.price,
          stock_qty: 999999
        })));
        if (insErr && typeof showToast === "function") showToast("⚠️ Variant Save Error: " + insErr.message);
      }
    }
    await loadAllVariants();
  }
  if (isStaff) {
    function mountStaffForms() {
      // 1. Mount inside "+ Add Single Item" right above "+ Save Item to Store"
      const addBtn = document.getElementById("addProdBtn");
      if (addBtn && !document.getElementById("newProd_varBox")) {
        const vUI = buildVariantSelectorUI("newProd", []);
        addBtn.parentElement.insertBefore(vUI, addBtn);
        let cachedName = "";
        const nameInp = document.getElementById("newProdName");
        if (nameInp) nameInp.addEventListener("input", () => { if (nameInp.value.trim()) cachedName = nameInp.value.trim(); });

        addBtn.addEventListener("click", () => {
          const list = vUI.getVariants();
          const targetName = (nameInp ? nameInp.value.trim() : "") || cachedName;
          vUI.resetVariants();
          cachedName = "";
          if (list.length === 0 || !targetName) return;
          let tries = 0;
          const timer = setInterval(async () => {
            tries++;
            if (tries > 15 || typeof sb === "undefined" || !sb) { clearInterval(timer); return; }
            const { data } = await sb.from("products").select("id").ilike("name", targetName).order("id", { ascending: false }).limit(1);
            if (data && data[0]) {
              clearInterval(timer);
              await saveProductVariantsToDB(data[0].id, list);
              if (typeof showToast === "function") showToast("✅ Item + " + list.length + " Variants Saved!");
            }
          }, 450);
        }, true);
      }

      // 2. Mount inside "Edit Store Item" modal ABOVE the Cancel / Save Changes button row (full width!)
      const editModal = Array.from(document.querySelectorAll(".modal-bg")).find(m => !m.classList.contains("hidden") && m.textContent.includes("Edit Store Item"));
      if (editModal) {
        const nameInp = editModal.querySelector("input[type='text']");
        const saveBtn = Array.from(editModal.querySelectorAll("button")).find(b => b.textContent.includes("Save Changes"));
        if (nameInp && saveBtn && editModal.dataset.varMounted !== nameInp.value) {
          const oldBox = document.getElementById("editProd_varBox");
          if (oldBox) oldBox.remove();
          const prod = (typeof allProducts !== "undefined" ? allProducts : []).find(p => String(p.name).trim() === nameInp.value.trim());
          if (prod) {
            editModal.dataset.varMounted = nameInp.value;
            loadAllVariants().then(() => {
              const oldB = document.getElementById("editProd_varBox");
              if (oldB) oldB.remove();
              const freshUI = buildVariantSelectorUI("editProd", vMap[String(prod.id)] || []);
              const bRow = saveBtn.parentElement;
              bRow.parentElement.insertBefore(freshUI, bRow);
              saveBtn._activeVarUI = freshUI;
            });
            const vUI = buildVariantSelectorUI("editProd", vMap[String(prod.id)] || []);
            saveBtn._activeVarUI = vUI;
            // Insert BEFORE the parent row of Cancel & Save Changes so it gets 100% full width!
            const btnRow = saveBtn.parentElement;
            btnRow.parentElement.insertBefore(vUI, btnRow);

            if (!saveBtn.dataset.varSaveBound) {
              saveBtn.dataset.varSaveBound = "1";
              saveBtn.addEventListener("click", async (e) => {
                e.stopImmediatePropagation();
                e.preventDefault();
                const updated = (saveBtn._activeVarUI || vUI).getVariants();
                const newNm = nameInp.value.trim();
                const numInps = editModal.querySelectorAll("input[type='number']");
                const newPr = numInps[0] ? Number(numInps[0].value || prod.price) : prod.price;
                await saveProductVariantsToDB(prod.id, updated);
                if (typeof sb !== "undefined" && sb && newNm && newPr > 0) {
                  await sb.from("products").update({ name: newNm, price: newPr }).eq("id", prod.id);
                }
                delete editModal.dataset.varMounted;
                editModal.classList.add("hidden");
                if (typeof refreshManagerData === "function") await refreshManagerData(true);
                if (typeof showToast === "function") showToast("✅ Saved Changes & Variants!");
              }, true);
            }
          }
        }
      }
    }
    setInterval(mountStaffForms, 400);
  } else {
    const st = document.createElement("style");
    st.textContent = ".mv-pill-bar{display:flex;gap:4px;overflow-x:auto;padding:3px 0;margin:3px 0;scrollbar-width:none}.mv-pill-bar::-webkit-scrollbar{display:none}.mv-pill{flex-shrink:0;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700;cursor:pointer}.mv-pill.active{border-color:#16a34a;background:#dcfce7;color:#15803d;font-weight:800}";
    document.head.appendChild(st);
    const picked = {};

    function drawPills() {
      if (typeof allProducts === "undefined" || !Array.isArray(allProducts)) return;
      document.querySelectorAll("#productGrid > div").forEach(card => {
        const sig = vars.map(x => x.variant_name + ":" + x.price).join("|");
        const existingBar = card.querySelector(".mv-pill-bar");
        if (existingBar && existingBar.dataset.sig === sig) return;
        if (existingBar) existingBar.remove();
        const titleEl = Array.from(card.querySelectorAll("div,h3,h4,strong")).find(el => el.children.length === 0 && allProducts.some(p => String(p.name).trim() === el.textContent.trim()));
        if (!titleEl) return;
        const prod = allProducts.find(p => String(p.name).trim() === titleEl.textContent.trim());
        const vars = prod ? vMap[String(prod.id)] : null;
        if (!vars || vars.length === 0) {
          const oldBar = card.querySelector(".mv-pill-bar");
          if (oldBar) {
            oldBar.remove();
            const pEl = Array.from(card.querySelectorAll("div,span,strong")).find(el => el.children.length === 0 && /^₹s*d+/.test(el.textContent.trim()));
            if (pEl) pEl.textContent = "₹" + Math.round(Number(prod.price) || 0);
          }
          return;
        }

        const bar = document.createElement("div");
        bar.className = "mv-pill-bar"; bar.dataset.sig = sig;
        const priceEl = Array.from(card.querySelectorAll("div,span,strong")).find(el => el.children.length === 0 && /^₹\s*\d+/.test(el.textContent.trim()));
        const addBtn = Array.from(card.querySelectorAll("button")).find(b => b.textContent.includes("Add"));

        function selectV(v, btn) {
          picked[prod.id] = v;
          bar.querySelectorAll(".mv-pill").forEach(x => x.classList.remove("active"));
          if (btn) btn.classList.add("active");
          if (priceEl) priceEl.textContent = "₹" + Math.round(Number(v.price) || 0);
        }

        vars.forEach((v, i) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "mv-pill" + (i === 0 ? " active" : "");
          b.textContent = v.variant_name;
          b.onclick = (e) => { e.stopPropagation(); selectV(v, b); };
          bar.appendChild(b);
          if (i === 0) selectV(v, b);
        });

        if (addBtn) {
          addBtn.onclick = (e) => {
            e.stopPropagation();
            const v = picked[prod.id] || vars[0];
            const key = String(prod.id) + "_v_" + v.id;
            const lbl = String(v.variant_name).startsWith("₹") ? (v.variant_name + " Pack") : v.variant_name;
            if (typeof cart !== "undefined") {
              if (!cart[key]) cart[key] = { id: key, product_id: prod.id, name: prod.name + " (" + lbl + ")", price: Math.round(Number(v.price) || 0), qty: 0 };
              cart[key].qty += 1;
              if (typeof playSound === "function") playSound("tap");
              if (typeof updateCartBar === "function") updateCartBar();
              if (typeof showToast === "function") showToast("Added " + prod.name + " (" + lbl + ")");
            }
          };
        }
        titleEl.insertAdjacentElement("afterend", bar);
      });
    }
    setInterval(drawPills, 700);
    setInterval(async () => { await loadAllVariants(); drawPills(); }, 4000);
  }

  let tries = 0;
  const boot = setInterval(async () => {
    tries++;
    if (typeof sb !== "undefined" && sb) {
      clearInterval(boot);
      await loadAllVariants();
      if (!isStaff && typeof renderGrid === "function") renderGrid();
    } else if (tries > 30) clearInterval(boot);
  }, 250);
})();
