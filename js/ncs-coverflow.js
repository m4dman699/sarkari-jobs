/* 3D coverflow carousel — component script, pasted unchanged from
   https://webdevsnippets.com/preview/css-coverflow-image-carousel/frame
   It owns the slide geometry, dots, caption, swipe and arrow keys. */
(function () {
  'use strict';

  var VISIBLE_RANGE = 3; // slides further than this from the center are hidden

  function initCarousel(root) {
    var items = root.querySelectorAll('.cf-item');
    var count = items.length;
    if (!count) return;

    var stage = root.querySelector('.cf-stage');
    var captionTitle = root.querySelector('.cf-caption-title');
    var captionPlace = root.querySelector('.cf-caption-place');
    var dotsWrap = root.querySelector('.cf-dots');
    var prev = root.querySelector('.cf-prev');
    var next = root.querySelector('.cf-next');
    var start = parseInt(root.getAttribute('data-start'), 10);
    var active = isNaN(start) ? Math.floor(count / 2) : Math.min(Math.max(start, 0), count - 1);
    var dots = [];
    var swiped = false;

    // Build one dot per slide
    Array.prototype.forEach.call(items, function (item, i) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'cf-dot';
      dot.setAttribute('aria-label', 'Show ' + (item.getAttribute('data-title') || 'photo ' + (i + 1)));
      dot.addEventListener('click', function () { go(i); });
      dotsWrap.appendChild(dot);
      dots.push(dot);

      item.addEventListener('click', function () {
        if (swiped) { swiped = false; return; }
        if (i !== active) go(i);
      });
    });

    function render() {
      Array.prototype.forEach.call(items, function (item, i) {
        var offset = i - active;
        var abs = Math.abs(offset);
        item.style.setProperty('--cf-offset', offset);
        item.style.setProperty('--cf-abs', abs);
        item.style.setProperty('--cf-dir', offset === 0 ? 0 : offset / abs);
        item.classList.toggle('is-active', offset === 0);
        item.classList.toggle('is-far', abs > VISIBLE_RANGE);
        if (offset === 0) item.removeAttribute('aria-hidden');
        else item.setAttribute('aria-hidden', 'true');
        dots[i].setAttribute('aria-current', offset === 0 ? 'true' : 'false');
      });

      var current = items[active];
      if (captionTitle) captionTitle.textContent = current.getAttribute('data-title') || '';
      if (captionPlace) captionPlace.textContent = current.getAttribute('data-place') || '';
    }

    function go(index) {
      active = (index + count) % count;
      render();
    }

    prev.addEventListener('click', function () { go(active - 1); });
    next.addEventListener('click', function () { go(active + 1); });

    // Arrow keys, Home and End while focus is inside the carousel
    root.addEventListener('keydown', function (event) {
      var handled = true;
      if (event.key === 'ArrowLeft') go(active - 1);
      else if (event.key === 'ArrowRight') go(active + 1);
      else if (event.key === 'Home') go(0);
      else if (event.key === 'End') go(count - 1);
      else handled = false;
      if (handled) event.preventDefault();
    });

    // Swipe with mouse, pen or touch
    var startX = null;
    stage.addEventListener('pointerdown', function (event) {
      startX = event.clientX;
      swiped = false;
    });
    stage.addEventListener('pointerup', function (event) {
      if (startX === null) return;
      var delta = event.clientX - startX;
      startX = null;
      if (Math.abs(delta) > 40) {
        swiped = true;
        go(active + (delta < 0 ? 1 : -1));
      }
    });
    stage.addEventListener('pointercancel', function () { startX = null; });

    render();
    root.classList.add('is-ready');
  }

  document.addEventListener('DOMContentLoaded', function () {
    Array.prototype.forEach.call(document.querySelectorAll('.cf-carousel'), initCarousel);
  });
})();

