/* global document */
/* Qualification and role filters for sector guides. The full role list remains
   in the HTML; this script only narrows it when a visitor chooses a level or
   types a search. Without JavaScript every role stays visible. */
(() => {
  'use strict';
  // Careers Section filter (21st @vamsiy78): qualification chips + live search
  // over grouped role cards; counts and empty state update live.
  var chips = Array.from(document.querySelectorAll('[data-careers-chip]'));
  var input = document.querySelector('[data-careers-search]');
  var clearBtn = document.querySelector('[data-careers-clear]');
  var status = document.querySelector('[data-careers-count-text]');
  var groups = Array.from(document.querySelectorAll('[data-careers-group]'));
  var empty = document.querySelector('[data-careers-empty]');
  if (!chips.length || !input || !groups.length) return;
  var level = 'all';
  function update() {
    var q = input.value.trim().toLocaleLowerCase();
    var visibleRoles = 0;
    var visibleLevels = 0;
    if (clearBtn) {
      clearBtn.hidden = !input.value;
      clearBtn.classList.toggle('on', !!input.value);
    }
    groups.forEach(function (group) {
      var idx = group.getAttribute('data-careers-group');
      var levelOk = level === 'all' || level === idx;
      var count = 0;
      group.querySelectorAll('.careers-job').forEach(function (job) {
        var show = levelOk && (!q || job.textContent.toLocaleLowerCase().includes(q));
        job.toggleAttribute('hidden', !show);
        if (show) count += 1;
      });
      var badge = group.querySelector('[data-careers-count]');
      if (badge) badge.textContent = count;
      var showGroup = levelOk && count > 0;
      group.toggleAttribute('hidden', !showGroup);
      if (showGroup) { visibleRoles += count; visibleLevels += 1; }
    });
    if (empty) empty.hidden = visibleRoles !== 0;
    if (status) {
      status.textContent = 'Showing ' + visibleRoles + ' role option' + (visibleRoles === 1 ? '' : 's') +
        ' across ' + visibleLevels + ' qualification level' + (visibleLevels === 1 ? '' : 's') + '.';
    }
  }
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      level = chip.getAttribute('data-careers-chip');
      chips.forEach(function (c) {
        var on = c === chip;
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
        c.classList.toggle('is-active', on);
      });
      update();
    });
  });
  input.addEventListener('input', update);
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      input.value = '';
      update();
      input.focus();
    });
  }
  document.querySelectorAll('[data-careers-reset]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      level = 'all';
      input.value = '';
      chips.forEach(function (c) {
        var on = c.getAttribute('data-careers-chip') === 'all';
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
        c.classList.toggle('is-active', on);
      });
      update();
      input.focus();
    });
  });
  update();
})();
// Listing FAQ — @shadcn FAQ Centered Accordion (faqs-3) layout + Animate UI
// Accordion (Radix) content animation port.
// Sources: frontend-sheet/exact-prompts/shadcn-faqs-3-registry.txt,
//   frontend-sheet/exact-prompts/animateui-accordion-radix-registry.txt
// Entrance: items hidden {opacity:0, blur(4px), y:8} -> visible spring .3s,
// stagger via CSS --i (motionStagger.item .06s, list delay .1s, header .04s),
// triggered once when the section enters (motionViewport margin -10%).
// Accordion content (Animate UI): height 0<->auto, opacity, y 20->0 and the
// --mask-stop wipe animate together over .35s easeInOut; switching items
// retargets mid-animation from the current computed values. Under reduced
// motion the height changes at once while the fade still plays (docs spec).
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('.d-faq.faqs3').forEach(function (sec) {
    if (reduce.matches) return;
    sec.classList.add('faqs3-prep');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        sec.classList.add('inview');
        io.disconnect();
      });
    }, { rootMargin: '-10%' });
    io.observe(sec);
  });

  var buttons = document.querySelectorAll('.accordion-trigger');
  if (!buttons.length) return;
  var DUR = 350;

  function currentMask(panel) {
    var v = parseFloat(getComputedStyle(panel).getPropertyValue('--mask-stop'));
    return isNaN(v) ? 100 : v;
  }
  function currentY(panel) {
    var t = getComputedStyle(panel).transform;
    if (!t || t === 'none') return 0;
    var m = t.match(/matrix\(([^)]+)\)/);
    return m ? parseFloat(m[1].split(',')[5]) || 0 : 0;
  }

  function setPanel(btn, open) {
    var panel = document.querySelector(btn.getAttribute('data-accordion-target'));
    if (!panel) return;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.dataset.state = open ? 'open' : 'closed';

    if (reduce.matches) {
      panel.hidden = !open;
      panel.style.height = '';
      panel.style.opacity = '';
      panel.style.transform = '';
      panel.style.setProperty('--mask-stop', '');
      return;
    }

    if (open) {
      var wasHidden = panel.hidden;
      if (wasHidden) panel.hidden = false;
      var fromH = wasHidden ? 0 : panel.getBoundingClientRect().height;
      var fromMask = wasHidden ? 0 : currentMask(panel);
      var fromOp = wasHidden ? 0 : parseFloat(getComputedStyle(panel).opacity) || 0;
      var fromY = wasHidden ? 20 : currentY(panel);
      panel.style.transition = 'none';
      panel.style.height = fromH + 'px';
      panel.style.opacity = String(fromOp);
      panel.style.transform = 'translateY(' + fromY + 'px)';
      panel.style.setProperty('--mask-stop', fromMask + '%');
      void panel.offsetHeight;
      panel.style.transition = '';
      requestAnimationFrame(function () {
        panel.style.height = panel.scrollHeight + 'px';
        panel.style.opacity = '1';
        panel.style.transform = 'translateY(0px)';
        panel.style.setProperty('--mask-stop', '100%');
        window.setTimeout(function () {
          if (btn.getAttribute('aria-expanded') === 'true') {
            panel.style.height = '';
            panel.style.opacity = '';
            panel.style.transform = '';
            panel.style.setProperty('--mask-stop', '');
          }
        }, DUR);
      });
    } else {
      var startH = panel.getBoundingClientRect().height;
      var startMask = currentMask(panel);
      var startOp = parseFloat(getComputedStyle(panel).opacity) || 0;
      var startY = currentY(panel);
      panel.style.transition = 'none';
      panel.style.height = startH + 'px';
      panel.style.opacity = String(startOp);
      panel.style.transform = 'translateY(' + startY + 'px)';
      panel.style.setProperty('--mask-stop', startMask + '%');
      void panel.offsetHeight;
      panel.style.transition = '';
      requestAnimationFrame(function () {
        panel.style.height = '0px';
        panel.style.opacity = '0';
        panel.style.transform = 'translateY(20px)';
        panel.style.setProperty('--mask-stop', '0%');
        window.setTimeout(function () {
          if (btn.getAttribute('aria-expanded') !== 'true') {
            panel.hidden = true;
            panel.style.height = '';
            panel.style.opacity = '';
            panel.style.transform = '';
            panel.style.setProperty('--mask-stop', '');
          }
        }, DUR);
      });
    }
  }

  buttons.forEach(function (btn) {
    btn._faqSetOpen = function (open) { setPanel(btn, open); };
    btn.addEventListener('click', function () {
      var isOpen = btn.getAttribute('aria-expanded') === 'true';
      buttons.forEach(function (other) {
        if (other !== btn && other.getAttribute('aria-expanded') === 'true' && other._faqSetOpen) {
          other._faqSetOpen(false);
        }
      });
      setPanel(btn, !isOpen);
    });
  });
})();
// Admit checklist — ScrollStack (React Bits): sticky slots, earlier cards
// scale down + dim as the next covers them (window-scroll config; the
// component smooth-scroll/snap options are left off).
document.querySelectorAll('[data-scroll-stack]').forEach(root => {
  const inner = root.querySelector('.scroll-stack__inner');
  if (!inner) return;
  const settings = { stackPosition: 0.15, itemStackDistance: 24, itemScale: 0.05, baseScale: 0.8, dimAmount: 0.2 };
  let frame = 0;
  const update = () => {
    frame = 0;
    const slots = Array.from(inner.querySelectorAll('[data-stack-slot]'));
    if (!slots.length) return;
    const vh = window.innerHeight;
    const stackTop = settings.stackPosition * vh;
    const offset = settings.itemStackDistance;
    const heights = slots.map(s => s.offsetHeight);
    const tops = slots.map(s => s.getBoundingClientRect().top);
    const depths = slots.map(() => 0);
    let lastCover = 0;
    for (let j = 1; j < slots.length; j++) {
      const pinBefore = stackTop + (j - 1) * offset;
      const start = pinBefore + heights[j - 1];
      const span = Math.max(1, start - pinBefore - offset);
      const cover = Math.min(1, Math.max(0, (start - tops[j]) / span));
      for (let i = 0; i < j; i++) depths[i] += cover;
      lastCover = cover;
    }
    slots.forEach((slot, i) => {
      const card = slot.querySelector('.scroll-stack-card');
      if (!card) return;
      const depth = depths[i];
      const scale = Math.max(Math.min(settings.baseScale, 1), 1 - depth * settings.itemScale);
      card.style.transform = depth < 0.0005 ? '' : 'perspective(1200px) rotateX(0deg) rotate(0deg) scale(' + scale.toFixed(4) + ')';
      card.style.setProperty('--scroll-stack-dim', (1 - Math.pow(1 - settings.dimAmount, depth)).toFixed(3));
    });
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
});

// Origin UI Timeline (comp-531 port): activeStep follows scroll. Items at or
// above the active step carry data-completed, mirroring the primitive's
// internal state (step <= activeStep).
document.querySelectorAll('[data-otimeline]').forEach(root => {
  const items = Array.from(root.querySelectorAll('[data-ot-step]'));
  if (!items.length) return;
  let queued = false;
  const apply = () => {
    queued = false;
    const line = window.innerHeight * 0.35;
    let active = 1;
    items.forEach((item, i) => {
      if (item.getBoundingClientRect().top <= line) active = i + 1;
    });
    root.dataset.otActive = active;
    items.forEach((item, i) => {
      if (i < active) item.setAttribute('data-completed', '');
      else item.removeAttribute('data-completed');
    });
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(apply); } };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  apply();
});

