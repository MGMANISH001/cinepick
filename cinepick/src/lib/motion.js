// ============================================================
// CINEPICK — anime.js motion helpers (Electric Neon layer)
// Small reusable pieces shared across components:
//   ripple(e)          — click ripple on buttons
//   attachScrollReveal — one shared IntersectionObserver
//   playStagger        — staggered fade-up used by the reveal system
//   tilt handlers      — 3D hover tilt for movie cards
// ============================================================

import anime from "animejs";

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

// ---------- Click ripple ----------
// Spawn a soft radial ripple from the click point. The button needs
// `relative overflow-hidden` (the .ripple-btn class does both).
export function ripple(e) {
  if (prefersReducedMotion()) return;
  const btn = e.currentTarget;
  if (!btn) return;
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 1.15;
  const span = document.createElement("span");
  span.className = "ripple-span";
  span.style.width = span.style.height = `${size}px`;
  span.style.left = `${e.clientX - rect.left - size / 2}px`;
  span.style.top = `${e.clientY - rect.top - size / 2}px`;
  btn.appendChild(span);
  anime({
    targets: span,
    scale: [0, 1],
    opacity: [0.55, 0],
    duration: 650,
    easing: "easeOutCubic",
    complete: () => span.remove(),
  });
}

// ---------- Staggered reveal ----------
export function playStagger(targets, { stagger = 55, start = 40, y = 22 } = {}) {
  if (!targets || !targets.length) return;
  anime.set(Array.from(targets), { opacity: 0, translateY: y });
  anime({
    targets: Array.from(targets),
    opacity: [0, 1],
    translateY: [y, 0],
    duration: 620,
    delay: anime.stagger(stagger, { start }),
    easing: "easeOutCubic",
  });
}

// ---------- Shared scroll reveal ----------
// One observer for the whole app: when an element with [data-reveal]
// scrolls into view we mark it .in-view (used by the CSS underline sweep)
// and stagger-reveal its [data-reveal-item] children once.
let observer = null;
function getObserver() {
  if (observer) return observer;
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        el.classList.add("in-view");
        const sel = el.dataset.revealItems || "[data-reveal-item]";
        const items = el.querySelectorAll(sel);
        if (items.length)
          playStagger(items, {
            stagger: Number(el.dataset.revealStagger) || 55,
          });
        el.dataset.revealed = "1";
        observer.unobserve(el);
      }
    },
    { threshold: 0.18, rootMargin: "0px 0px -40px 0px" }
  );
  return observer;
}

export function observeReveal(el) {
  if (!el) return;
  if (el.dataset.revealed || el.classList.contains("in-view")) return;
  if (prefersReducedMotion()) {
    el.classList.add("in-view");
    el.dataset.revealed = "1";
    return;
  }
  getObserver().observe(el);
}

// ---------- 3D tilt (movie cards) ----------
const MAX_TILT = 6;

export function tiltMove(e) {
  if (prefersReducedMotion()) return;
  const el = e.currentTarget;
  if (!el || !window.matchMedia?.("(hover: hover)").matches) return;
  const rect = el.getBoundingClientRect();
  const px = (e.clientX - rect.left) / rect.width - 0.5;
  const py = (e.clientY - rect.top) / rect.height - 0.5;
  anime.remove(el);
  anime({
    targets: el,
    rotateX: (-py * MAX_TILT).toFixed(2),
    rotateY: (px * MAX_TILT).toFixed(2),
    duration: 260,
    easing: "easeOutQuad",
  });
}

export function tiltLeave(e) {
  const el = e.currentTarget;
  if (!el) return;
  anime.remove(el);
  anime({
    targets: el,
    rotateX: 0,
    rotateY: 0,
    duration: 420,
    easing: "easeOutElastic(1, .5)",
  });
}

// ---------- One-shot pop (bookmark toggle etc.) ----------
export function pop(el) {
  if (!el || prefersReducedMotion()) return;
  anime({
    targets: el,
    scale: [1, 1.35, 1],
    duration: 420,
    easing: "easeOutCubic",
  });
}
