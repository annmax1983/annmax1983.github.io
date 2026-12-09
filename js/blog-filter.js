/* Blog index: search, topic filter and month archive.
 * Progressive enhancement — without JavaScript every card stays visible.
 */
(function () {
  'use strict';

  var grid = document.getElementById('blogGrid');
  if (!grid) return;

  var cards = Array.prototype.slice.call(grid.querySelectorAll('.blog-card'));
  var search = document.getElementById('blogSearch');
  var filters = document.getElementById('blogFilters');
  var monthSelect = document.getElementById('blogMonth');
  var result = document.getElementById('blogResult');

  var GROUPS = {
    Extensions: ['Chrome Extensions', 'MV3', 'Browser Extensions', 'Chrome Web Store', 'Permissions', 'DNR', 'CSP', 'Shadow DOM', 'Selectors', 'DOM'],
    Security: ['Security', 'Privacy', 'Web Crypto', 'Licensing'],
    Images: ['Image Processing', 'Canvas', 'WebAssembly', 'Performance', 'Offscreen'],
    PWA: ['PWA', 'ServiceWorker', 'SQLite', 'OPFS'],
    Data: ['Data Pipelines', 'Data Extraction', 'Algorithms'],
    Frontend: ['Frontend', 'CSS', 'Git', 'Tooling', 'Debugging', 'Methodology', 'Productivity'],
    Products: ['VKT LinkClean', 'PrintClean', 'Print', 'TabCoffer', 'ReadPos', 'LoginDock', 'TabTape', 'Audio', 'Web Audio', 'SnapOCR', 'OCR', 'MarginMate', 'E-commerce', 'Firefox', 'WebGPU', 'AI']
  };

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var activeGroup = 'All';

  function tagsOf(card) {
    return (card.dataset.tags || '')
      .split(',')
      .map(function (tag) { return tag.trim(); })
      .filter(Boolean);
  }

  function groupsOf(card) {
    var tags = tagsOf(card);
    return Object.keys(GROUPS).filter(function (name) {
      return tags.some(function (tag) { return GROUPS[name].indexOf(tag) !== -1; });
    });
  }

  function monthLabel(value) {
    var parts = value.split('-');
    return MONTHS[Number(parts[1]) - 1] + ' ' + parts[0];
  }

  function apply() {
    var query = search.value.trim().toLowerCase();
    var month = monthSelect.value;
    var filtering = activeGroup !== 'All' || query !== '' || month !== '';
    var shown = 0;

    cards.forEach(function (card) {
      var tags = tagsOf(card);
      var title = card.querySelector('h3');
      var desc = card.querySelector('p');
      var haystack = ((title ? title.textContent : '') + ' ' + (desc ? desc.textContent : '') + ' ' + tags.join(' ')).toLowerCase();
      var okGroup = activeGroup === 'All' || groupsOf(card).indexOf(activeGroup) !== -1;
      var okMonth = month === '' || (card.dataset.date || '').slice(0, 7) === month;
      var okSearch = query === '' || haystack.indexOf(query) !== -1;
      var show = okGroup && okMonth && okSearch;

      card.classList.toggle('is-hidden', !show);
      if (show) {
        shown += 1;
        if (filtering) card.classList.add('visible');
      }
    });

    result.textContent = shown === cards.length
      ? 'Showing all ' + cards.length + ' articles'
      : 'Showing ' + shown + ' of ' + cards.length + ' articles';
  }

  function buildFilters() {
    var names = ['All'].concat(Object.keys(GROUPS));
    names.forEach(function (name) {
      var count = name === 'All'
        ? cards.length
        : cards.filter(function (card) { return groupsOf(card).indexOf(name) !== -1; }).length;
      if (!count) return;

      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'filter-chip' + (name === activeGroup ? ' active' : '');
      button.textContent = name;
      button.title = count + ' article' + (count === 1 ? '' : 's');
      button.setAttribute('aria-pressed', name === activeGroup ? 'true' : 'false');
      button.addEventListener('click', function () {
        activeGroup = name;
        Array.prototype.forEach.call(filters.querySelectorAll('.filter-chip'), function (chip) {
          var on = chip === button;
          chip.classList.toggle('active', on);
          chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        apply();
      });
      filters.appendChild(button);
    });
  }

  function buildMonths() {
    monthSelect.innerHTML = '';
    var months = [];
    cards.forEach(function (card) {
      var value = (card.dataset.date || '').slice(0, 7);
      if (value && months.indexOf(value) === -1) months.push(value);
    });
    months.sort().reverse();

    var all = document.createElement('option');
    all.value = '';
    all.textContent = 'All months';
    monthSelect.appendChild(all);

    months.forEach(function (value) {
      var option = document.createElement('option');
      option.value = value;
      option.textContent = monthLabel(value);
      monthSelect.appendChild(option);
    });
  }

  search.placeholder = 'Search ' + cards.length + ' articles…';
  buildFilters();
  buildMonths();
  search.addEventListener('input', apply);
  monthSelect.addEventListener('change', apply);
  apply();
})();
