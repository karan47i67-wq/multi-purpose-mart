(function initProTools() {
  const style = document.createElement('style');
  style.textContent = `
    #martProFab { position: fixed; bottom: 18px; right: 18px; z-index: 9999; background: #111827; color: #fff; border: 1px solid #374151; padding: 12px 16px; border-radius: 999px; font-weight: 700; font-size: 13px; box-shadow: 0 10px 25px rgba(0,0,0,0.3); cursor: pointer; display: flex; align-items: center; gap: 8px; }
    #martNetBadge { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: #10b981; }
    #martProModal { display: none; position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.65); overflow-y: auto; padding: 14px; font-family: system-ui, -apple-system, sans-serif; }
    #martProCard { max-width: 920px; margin: 10px auto; background: #fff; color: #111; border-radius: 16px; padding: 18px; box-shadow: 0 20px 40px rgba(0,0,0,0.35); }
    .mp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin: 12px 0; }
    .mp-stat { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; }
    .mp-stat small { color: #64748b; display: block; font-size: 11px; font-weight: 600; }
    .mp-stat strong { font-size: 18px; color: #0f172a; }
    .mp-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; background: #f1f5f9; padding: 12px; border-radius: 12px; margin-bottom: 14px; }
    .mp-form input { padding: 9px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; width: 100%; box-sizing: border-box; }
    .mp-btn { background: #16a34a; color: #fff; border: none; border-radius: 8px; padding: 10px 14px; font-weight: 700; cursor: pointer; font-size: 13px; }
    .mp-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .mp-table th, .mp-table td { border-bottom: 1px solid #e2e8f0; padding: 8px 6px; text-align: left; }
    .mp-thumb { width: 42px; height: 42px; object-fit: cover; border-radius: 8px; background: #e2e8f0; }
  `;
  document.head.appendChild(style);

  const fab = document.createElement('button');
  fab.id = 'martProFab';
  fab.innerHTML = '<span id="martNetBadge"></span> Pro Stock • Photos • Profit';
  document.body.appendChild(fab);

  const modal = document.createElement('div');
  modal.id = 'martProModal';
  modal.innerHTML = `
    <div id="martProCard">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;">
        <h3 style="margin:0;font-size:17px;">Smart Mart Pro — Stock, Fast Photos & Financials</h3>
        <button id="mpClose" style="background:#ef4444;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;">Close</button>
      </div>
      <div class="mp-grid">
        <div class="mp-stat"><small>TODAY SALE</small><strong id="mpSale">₹0</strong></div>
        <div class="mp-stat"><small>NET PROFIT</small><strong id="mpProfit" style="color:#16a34a;">₹0</strong></div>
        <div class="mp-stat"><small>CASH / UPI / UDHAAR</small><strong id="mpModes" style="font-size:13px;">₹0 / ₹0 / ₹0</strong></div>
        <div class="mp-stat"><small>LOW STOCK ITEMS (&le;5)</small><strong id="mpLow" style="color:#dc2626;">0</strong></div>
      </div>
      <form id="mpAddForm" class="mp-form">
        <input type="hidden" id="mpId" />
        <input type="text" id="mpName" placeholder="Item Name *" required />
        <input type="text" id="mpCat" placeholder="Category (e.g. Grocery)" />
        <input type="number" step="0.01" id="mpCost" placeholder="Cost Price (₹)" />
        <input type="number" step="0.01" id="mpPrice" placeholder="Sell Price (₹) *" required />
        <input type="number" id="mpStock" placeholder="Stock Qty *" required />
        <input type="file" id="mpPhoto" accept="image/*" />
        <button type="submit" class="mp-btn" id="mpSaveBtn">Save Item + Photo</button>
      </form>
      <div style="display:flex;gap:8px;margin-bottom:10px;">
        <input type="text" id="mpSearch" placeholder="Search item by name or category..." style="flex:1;padding:8px;border:1px solid #cbd5e1;border-radius:8px;" />
        <button id="mpSyncBtn" class="mp-btn" style="background:#2563eb;">Sync Offline Queue</button>
      </div>
      <div style="overflow-x:auto;max-height:360px;">
        <table class="mp-table">
          <thead><tr><th>Photo</th><th>Item</th><th>Cost</th><th>Sell</th><th>Stock</th><th>Action</th></tr></thead>
          <tbody id="mpRows"></tbody>
        </table>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  function updateNet() {
    const dot = document.getElementById('martNetBadge');
    if (dot) dot.style.background = navigator.onLine ? '#10b981' : '#f59e0b';
  }
  window.addEventListener('online', updateNet);
  window.addEventListener('offline', updateNet);
  updateNet();

  let cachedList = [];

  async function refreshProData() {
    if (!window.sb) return;
    const { data: prods } = await window.sb.from('products').select('*').order('name');
    if (prods) {
      cachedList = prods;
      if (window.MartCore) window.MartCore.cacheProducts(prods);
    } else if (window.MartCore) {
      cachedList = await window.MartCore.getCachedProducts();
    }
    renderRows(cachedList);

    const today = new Date().toISOString().slice(0, 10);
    const { data: ords } = await window.sb.from('orders').select('total,total_profit,payment_mode,created_at').gte('created_at', today);
    let sale = 0, profit = 0, cash = 0, upi = 0, udhaar = 0;
    (ords || []).forEach(o => {
      const t = Number(o.total || 0);
      sale += t;
      profit += Number(o.total_profit || 0);
      const m = (o.payment_mode || 'cash').toLowerCase();
      if (m.includes('upi')) upi += t;
      else if (m.includes('udhaar')) udhaar += t;
      else cash += t;
    });
    document.getElementById('mpSale').textContent = '₹' + sale.toFixed(0);
    document.getElementById('mpProfit').textContent = '₹' + profit.toFixed(0);
    document.getElementById('mpModes').textContent = `₹${cash.toFixed(0)} / ₹${upi.toFixed(0)} / ₹${udhaar.toFixed(0)}`;
    document.getElementById('mpLow').textContent = cachedList.filter(p => Number(p.stock_qty || 0) <= 5).length;
  }

  function renderRows(list) {
    const tbody = document.getElementById('mpRows');
    tbody.innerHTML = list.map(p => `
      <tr>
        <td><img class="mp-thumb" src="${p.image_url || 'icon.svg'}" /></td>
        <td><strong>${p.name}</strong><br><small style="color:#64748b">${p.category || 'General'}</small></td>
        <td>₹${p.cost_price || 0}</td>
        <td><strong>₹${p.price}</strong></td>
        <td style="font-weight:700;color:${Number(p.stock_qty) <= 5 ? '#dc2626' : '#16a34a'}">${p.stock_qty ?? 0}</td>
        <td><button type="button" onclick="window.__mpEdit('${p.id}')" style="padding:4px 8px;border-radius:6px;border:1px solid #cbd5e1;cursor:pointer;">Edit</button></td>
      </tr>
    `).join('');
  }

  window.__mpEdit = function(id) {
    const p = cachedList.find(x => String(x.id) === String(id));
    if (!p) return;
    document.getElementById('mpId').value = p.id;
    document.getElementById('mpName').value = p.name;
    document.getElementById('mpCat').value = p.category || '';
    document.getElementById('mpCost').value = p.cost_price || 0;
    document.getElementById('mpPrice').value = p.price;
    document.getElementById('mpStock').value = p.stock_qty ?? 0;
  };

  document.getElementById('mpSearch').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    renderRows(cachedList.filter(p => (p.name || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q)));
  });

  document.getElementById('mpAddForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('mpSaveBtn');
    btn.textContent = 'Saving...';
    btn.disabled = true;
    try {
      let imgUrl = '';
      const file = document.getElementById('mpPhoto').files[0];
      if (file && window.MartCore) {
        imgUrl = await window.MartCore.uploadPhotoFast(window.sb, file);
      }
      const { error } = await window.sb.rpc('mart_save_product_full', {
        p_id: document.getElementById('mpId').value || null,
        p_name: document.getElementById('mpName').value.trim(),
        p_category: document.getElementById('mpCat').value.trim() || 'General',
        p_cost_price: Number(document.getElementById('mpCost').value || 0),
        p_price: Number(document.getElementById('mpPrice').value),
        p_stock_qty: parseInt(document.getElementById('mpStock').value || '0', 10),
        p_image_url: imgUrl
      });
      if (error) throw error;
      e.target.reset();
      document.getElementById('mpId').value = '';
      await refreshProData();
      if (typeof loadProducts === 'function') loadProducts();
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      btn.textContent = 'Save Item + Photo';
      btn.disabled = false;
    }
  });

  document.getElementById('mpSyncBtn').onclick = async () => {
    if (window.MartCore && window.sb) {
      const n = await window.MartCore.syncOfflineQueue(window.sb);
      alert(n + ' offline orders synced!');
      refreshProData();
    }
  };

  fab.onclick = () => { modal.style.display = 'block'; refreshProData(); };
  document.getElementById('mpClose').onclick = () => { modal.style.display = 'none'; };
})();
