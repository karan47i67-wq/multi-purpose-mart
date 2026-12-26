(function initCleanGenuineSoundSystem() {
  const isStaff = location.pathname.includes("staff");
  let ctx = null;
  let lastTapTime = 0;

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

  ["touchstart", "click", "keydown"].forEach(evt => {
    document.addEventListener(evt, () => { getAudioCtx(); }, { passive: true });
  });

  function playTone(freq, duration, type, vol, delay) {
    try {
      const c = getAudioCtx();
      if (!c) return;
      const now = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(vol || 0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (e) {}
  }

  window.martPlaySound = function (kind) {
    const now = Date.now();
    if (kind === "tap" && now - lastTapTime < 140) return;
    if (kind === "tap") lastTapTime = now;

    if (kind === "new_order") {
      playTone(880, 0.25, "triangle", 0.55, 0);
      playTone(1174.66, 0.25, "triangle", 0.55, 0.22);
      playTone(1567.98, 0.45, "triangle", 0.6, 0.44);
    } else if (kind === "success") {
      lastTapTime = now;
      playTone(587.33, 0.15, "sine", 0.32, 0);
      playTone(880, 0.28, "sine", 0.36, 0.13);
    } else {
      playTone(660, 0.05, "sine", 0.2, 0);
    }
  };

  window.playSound = function (type) {
    if (type === "order" || type === "alert" || type === "ring") window.martPlaySound("new_order");
    else if (type === "success" || type === "done") window.martPlaySound("success");
    else window.martPlaySound("tap");
  };

  // Use 'click' (NOT pointerdown) so scrolling NEVER triggers any sound, and cooldown prevents double sound
  document.addEventListener("click", (e) => {
    const target = e.target && e.target.closest("button, select, .b2c-pill, .cat-pill, [role='button']");
    if (!target) return;
    const txt = (target.textContent || "").toLowerCase();
    if (txt.includes("place order") || txt.includes("final done") || txt.includes("save") || txt.includes("verify")) {
      window.martPlaySound("success");
    } else {
      window.martPlaySound("tap");
    }
  }, true);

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
