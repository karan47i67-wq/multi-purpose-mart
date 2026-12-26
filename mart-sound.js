(function initAlwaysOn247SoundSystem() {
  const isStaff = location.pathname.includes("staff");
  let ctx = null;

  function getAudioCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  // Unlock audio immediately on first touch/click anywhere and keep it awake 24/7
  ["touchstart", "pointerdown", "click", "keydown"].forEach(evt => {
    document.addEventListener(evt, () => { getAudioCtx(); }, { passive: true });
  });

  setInterval(() => {
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  }, 3000);

  function playTone(freq, duration, type, vol, delay) {
    try {
      const c = getAudioCtx();
      if (!c) return;
      const now = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(vol || 0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (e) {}
  }

  window.martPlaySound = function (kind) {
    if (kind === "new_order") {
      // Loud 3-tone store bell chime for Staff when a new order arrives
      playTone(880, 0.25, "triangle", 0.55, 0);
      playTone(1174.66, 0.25, "triangle", 0.55, 0.22);
      playTone(1567.98, 0.45, "triangle", 0.6, 0.44);
    } else if (kind === "success") {
      // Pleasant confirmation chime for Customer & Staff saves
      playTone(587.33, 0.16, "sine", 0.35, 0);
      playTone(880, 0.3, "sine", 0.4, 0.14);
    } else {
      // Crisp tap sound on every button, pill, +/-, and navigation tap
      playTone(680, 0.055, "sine", 0.22, 0);
    }
  };

  // Override any legacy playSound so every call uses 24/7 sound engine
  window.playSound = function (type) {
    if (type === "order" || type === "alert" || type === "ring") window.martPlaySound("new_order");
    else if (type === "success" || type === "done") window.martPlaySound("success");
    else window.martPlaySound("tap");
  };

  // Play tap sound on EVERY button, pill, tab, or interactive click across both apps
  document.addEventListener("pointerdown", (e) => {
    const target = e.target && e.target.closest("button, a, select, input[type='checkbox'], input[type='radio'], [role='button'], .b2c-card, .b2c-pill, .cat-pill");
    if (!target) return;
    const txt = (target.textContent || "").toLowerCase();
    if (txt.includes("place order") || txt.includes("final done") || txt.includes("save") || txt.includes("verify")) {
      window.martPlaySound("success");
    } else {
      window.martPlaySound("tap");
    }
  }, true);

  // Staff 24/7 Live New Order Bell Monitor (rings automatically whenever order count increases)
  if (isStaff) {
    let knownOrderIds = null;
    setInterval(async () => {
      if (typeof sb === "undefined" || !sb) return;
      try {
        const { data } = await sb.from("orders").select("id,status").order("id", { ascending: false }).limit(15);
        if (!Array.isArray(data)) return;
        const ids = new Set(data.map(o => String(o.id)));
        if (knownOrderIds !== null) {
          const hasNew = data.some(o => !knownOrderIds.has(String(o.id)));
          if (hasNew) {
            window.martPlaySound("new_order");
            if (typeof showToast === "function") showToast("🔔 New Customer Order Received!");
          }
        }
        knownOrderIds = ids;
      } catch (e) {}
    }, 5000);
  }
})();
