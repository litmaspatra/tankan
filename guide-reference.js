// Filters the reference tables on alt-codes.html as you type in the search
// box. Pure DOM, no dependencies; works in English and Hindi and leaves the
// page fully readable with JavaScript off.
(function () {
  var inputs = document.querySelectorAll('.ref-search-input');
  if (!inputs.length) return;

  function label(scope) {
    return scope.id === 'content-hi'
      ? { rows: 'पंक्तियाँ', none: 'कुछ नहीं मिला। अक्षर, कुंजी या ऑल्ट कोड का कोई हिस्सा लिखकर देखें।', of: 'में से' }
      : { rows: 'rows', none: 'No match. Try part of a character, a key, or an Alt code.', of: 'of' };
  }

  function apply(input) {
    var scope = input.closest('#content-en, #content-hi') || document;
    var countEl = scope.querySelector('.ref-search-count');
    var words = label(scope);
    var q = input.value.trim().toLowerCase();
    var shown = 0, total = 0;

    Array.prototype.forEach.call(scope.querySelectorAll('.ref-table'), function (table) {
      var any = false;
      Array.prototype.forEach.call(table.tBodies, function (body) {
        var head = body.querySelector('.ref-row-head');
        var visible = 0;
        Array.prototype.forEach.call(body.rows, function (row) {
          if (row.classList.contains('ref-row-head')) return;
          total++;
          var hit = !q || row.textContent.toLowerCase().indexOf(q) !== -1;
          row.hidden = !hit;
          if (hit) visible++;
        });
        if (head) head.hidden = visible === 0;
        body.hidden = visible === 0;
        if (visible) any = true;
        shown += visible;
      });
      var wrap = table.closest('.ref-scroll');
      if (wrap) wrap.hidden = q ? !any : false;
    });

    if (!countEl) return;
    if (!q) { countEl.textContent = ''; return; }
    countEl.textContent = shown
      ? (scope.id === 'content-hi' ? total + ' ' + words.of + ' ' + shown : shown + ' ' + words.of + ' ' + total) + ' ' + words.rows
      : words.none;
  }

  Array.prototype.forEach.call(inputs, function (input) {
    input.addEventListener('input', function () { apply(input); });
    input.addEventListener('search', function () { apply(input); });
  });
})();
