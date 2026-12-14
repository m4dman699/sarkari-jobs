/* global document, MutationObserver */
/* Bridge between the coverflow component and the three NCS copy panels.
   The component toggles .is-active on its slides; this mirrors that onto the
   panel with the matching data-tool-panel. No component code is touched. */
(() => {
  'use strict';

  const toolkit = document.querySelector('[data-ncs-toolkit]');
  if (!toolkit) return;

  const items = [...toolkit.querySelectorAll('.cf-item')];
  const panels = [...toolkit.querySelectorAll('[data-tool-panel]')];
  if (!items.length || !panels.length) return;

  const sync = () => {
    const active = items.find(item => item.classList.contains('is-active'));
    if (!active) return;
    for (const panel of panels) {
      panel.hidden = panel.dataset.toolPanel !== active.dataset.tool;
    }
  };

  const observer = new MutationObserver(sync);
  for (const item of items) observer.observe(item, { attributes: true, attributeFilter: ['class'] });

  sync();
})();
