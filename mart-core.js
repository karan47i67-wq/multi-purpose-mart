window.MartCore = (function() {
  const DB_NAME = 'MultiPurposeMartOfflineV2';
  const DB_VER = 1;

  function openIDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('products')) db.createObjectStore('products', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('offline_orders')) db.createObjectStore('offline_orders', { keyPath: 'local_id', autoIncrement: true });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function cacheProducts(products) {
    if (!Array.isArray(products)) return;
    const db = await openIDB();
    const tx = db.transaction('products', 'readwrite');
    const store = tx.objectStore('products');
    store.clear();
    products.forEach(p => store.put(p));
  }

  async function getCachedProducts() {
    const db = await openIDB();
    return new Promise((resolve) => {
      const tx = db.transaction('products', 'readonly');
      const req = tx.objectStore('products').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }

  async function uploadPhotoFast(sb, file) {
    const bitmap = await createImageBitmap(file);
    const maxDim = 800;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.78));
    const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}.jpg`;

    const { error } = await sb.storage.from('product-images').upload(safeName, blob, {
      contentType: 'image/jpeg',
      upsert: true
    });
    if (error) throw error;

    const { data } = sb.storage.from('product-images').getPublicUrl(safeName);
    return data.publicUrl;
  }

  async function submitOrderAtomic(sb, payload) {
    if (!navigator.onLine) {
      const db = await openIDB();
      const tx = db.transaction('offline_orders', 'readwrite');
      tx.objectStore('offline_orders').add({ payload, ts: Date.now() });
      return { ok: true, offline: true, message: 'Offline saved! Auto-syncs when online.' };
    }
    const { data, error } = await sb.rpc('mart_process_sale_v2', payload);
    if (error) throw error;
    return { ...data, offline: false };
  }

  async function syncOfflineQueue(sb, onSynced) {
    if (!navigator.onLine) return 0;
    const db = await openIDB();
    const items = await new Promise((resolve) => {
      const tx = db.transaction('offline_orders', 'readonly');
      const req = tx.objectStore('offline_orders').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });

    let syncedCount = 0;
    for (const item of items) {
      const { error } = await sb.rpc('mart_process_sale_v2', item.payload);
      if (!error) {
        const delTx = db.transaction('offline_orders', 'readwrite');
        delTx.objectStore('offline_orders').delete(item.local_id);
        syncedCount++;
      }
    }
    if (syncedCount > 0 && typeof onSynced === 'function') onSynced(syncedCount);
    return syncedCount;
  }

  return { cacheProducts, getCachedProducts, uploadPhotoFast, submitOrderAtomic, syncOfflineQueue };
})();

(function wireMartEngine() {
  function attachHooks() {
    if (!window.sb || window.sb.__martHooked) return;
    window.sb.__martHooked = true;

    const origRpc = window.sb.rpc.bind(window.sb);
    window.sb.rpc = async function(fnName, params) {
      if ((fnName === 'place_mart_order' || fnName === 'create_mart_order') && !navigator.onLine) {
        const items = params.p_items || params.items || [];
        const res = await window.MartCore.submitOrderAtomic(window.sb, {
          p_customer_name: params.p_name || params.p_customer_name || 'Offline Walk-in',
          p_customer_phone: params.p_phone || params.p_customer_phone || '',
          p_payment_mode: params.p_payment_mode || 'cash',
          p_items: items
        });
        return { data: { id: 'OFFLINE-' + Date.now(), ...res }, error: null };
      }
      return origRpc(fnName, params);
    };

    window.sb.channel('mart-live-stock')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
        if (typeof loadProducts === 'function') loadProducts();
      })
      .subscribe();

    window.MartCore.syncOfflineQueue(window.sb);
  }

  const timer = setInterval(() => {
    if (window.sb) {
      attachHooks();
      clearInterval(timer);
    }
  }, 400);
})();
