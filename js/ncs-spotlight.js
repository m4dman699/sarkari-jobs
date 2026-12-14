/* global window, document */
/* NCS hero tilt — React Bits Tilted Card mechanics on the two hero cards.
   The toolkit's 3D carousel is js/ncs-coverflow.js (component, unchanged). */
(() => {
  'use strict';

  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  const TILT_AMPLITUDE = 12;
  const TILT_SCALE = 1.05;

  for (const shell of document.querySelectorAll('[data-ncs-tilt]')) {
    const card = shell.querySelector('.ncs-tilt-card');
    if (!card) continue;

    const glare = card.querySelector('.ncs-glare');
    let frame = null;

    const reset = () => {
      frame = null;
      card.style.transform = '';
      card.classList.remove('is-tilting');
    };

    shell.addEventListener('pointermove', event => {
      if (reduceQuery.matches || !finePointer.matches || event.pointerType === 'touch') return;
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        const rotateY = (px - 0.5) * 2 * TILT_AMPLITUDE;
        const rotateX = (0.5 - py) * 2 * TILT_AMPLITUDE;
        card.style.transform = `rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale(${TILT_SCALE})`;
        card.classList.add('is-tilting');
        if (glare) {
          glare.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
          glare.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
        }
      });
    });

    shell.addEventListener('pointerleave', reset);
    shell.addEventListener('pointercancel', reset);
    reduceQuery.addEventListener('change', reset);
  }
})();
