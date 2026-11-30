/* Product editor controls for the Portare weight grid.
   Keeps the column headings and the row cells aligned while rows and columns
   are added or removed. Saving happens with the normal product Update. */
(function () {
  'use strict';

  var MAX_COLUMNS = 12;
  var MAX_ROWS = 20;

  function ready(fn) {
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', fn); } else { fn(); }
  }

  ready(function () {
    var root = document.querySelector('[data-ppg-weight-admin]');
    if (!root) { return; }

    var columnList = root.querySelector('.ppg-weight-admin__column-list');
    var rowList = root.querySelector('.ppg-weight-admin__row-list');
    var dataNode = root.querySelector('.ppg-weight-admin__data');
    var options = {};

    if (dataNode) {
      try { options = JSON.parse(dataNode.textContent) || {}; } catch (error) { options = {}; }
    }

    var optionGroups = options.options || {};

    /* ------------------------------------------------------------ helpers */

    function makeInput(name, className, placeholder) {
      var input = document.createElement('input');
      input.type = 'text';
      input.className = className;
      input.name = name;
      input.maxLength = 40;
      if (placeholder) { input.placeholder = placeholder; }
      return input;
    }

    function columns() { return columnList ? columnList.querySelectorAll('.ppg-weight-admin__column') : []; }
    function rows() { return rowList ? rowList.querySelectorAll('.ppg-weight-admin__row') : []; }
    function cells(row) { return row.querySelectorAll('.ppg-weight-admin__cell'); }

    /** Rename every input so submitted indexes stay contiguous. */
    function reindex() {
      var columnInputs = columnList ? columnList.querySelectorAll('input[type="text"]') : [];
      for (var c = 0; c < columnInputs.length; c++) {
        columnInputs[c].name = 'ppg_weight[columns][' + c + ']';
      }
      var rowItems = rows();
      for (var r = 0; r < rowItems.length; r++) {
        var label = rowItems[r].querySelector('.ppg-weight-admin__row-label');
        if (label) { label.name = 'ppg_weight[rows][' + r + '][label]'; }
        var rowCells = cells(rowItems[r]);
        for (var k = 0; k < rowCells.length; k++) {
          rowCells[k].name = 'ppg_weight[rows][' + r + '][cells][' + k + ']';
        }
      }
    }

    function buildColumn(value) {
      var item = document.createElement('li');
      item.className = 'ppg-weight-admin__column';
      var input = makeInput('', '', '');
      input.value = value || '';
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'button-link ppg-weight-admin__remove-column';
      remove.textContent = 'Remove';
      item.appendChild(input);
      item.appendChild(remove);
      return item;
    }

    function buildRow(label, values) {
      var item = document.createElement('li');
      item.className = 'ppg-weight-admin__row';
      var labelInput = makeInput('', 'ppg-weight-admin__row-label', 'Row label');
      labelInput.value = label || '';
      item.appendChild(labelInput);
      var current = columns().length;
      for (var i = 0; i < current; i++) {
        var cell = makeInput('', 'ppg-weight-admin__cell', 'Value');
        cell.value = (values && values[i]) || '';
        item.appendChild(cell);
      }
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'button-link ppg-weight-admin__remove-row';
      remove.textContent = 'Remove';
      item.appendChild(remove);
      return item;
    }

    /* ------------------------------------------------------------ actions */

    root.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.classList) { return; }

      if (target.classList.contains('ppg-weight-admin__add-column')) {
        if (columns().length >= MAX_COLUMNS) { return; }
        columnList.appendChild(buildColumn(''));
        rows().forEach(function (row) {
          var cell = makeInput('', 'ppg-weight-admin__cell', 'Value');
          row.insertBefore(cell, row.querySelector('.ppg-weight-admin__remove-row'));
        });
        reindex();
        return;
      }

      if (target.classList.contains('ppg-weight-admin__remove-column')) {
        var columnItem = target.closest('.ppg-weight-admin__column');
        if (!columnItem || !columnList) { return; }
        var columnInputs = columnList.querySelectorAll('input[type="text"]');
        var index = Array.prototype.indexOf.call(columnInputs, columnItem.querySelector('input[type="text"]'));
        columnItem.remove();
        rows().forEach(function (row) {
          var rowCells = cells(row);
          if (index >= 0 && index < rowCells.length) { rowCells[index].remove(); }
        });
        reindex();
        return;
      }

      if (target.classList.contains('ppg-weight-admin__add-row')) {
        if (!rowList || rows().length >= MAX_ROWS) { return; }
        rowList.appendChild(buildRow('', []));
        reindex();
        return;
      }

      if (target.classList.contains('ppg-weight-admin__remove-row')) {
        var rowItem = target.closest('.ppg-weight-admin__row');
        if (!rowItem) { return; }
        rowItem.remove();
        reindex();
        return;
      }

      if (target.classList.contains('ppg-weight-admin__seed-columns')) {
        var picker = root.querySelector('.ppg-weight-admin__option-group');
        if (!picker || picker.value === '') { return; }
        var labels = optionGroups[picker.value] || [];
        var room = MAX_COLUMNS - columns().length;
        if (room <= 0) { return; }
        labels.slice(0, room).forEach(function (label) {
          columnList.appendChild(buildColumn(label));
          rows().forEach(function (row) {
            var cell = makeInput('', 'ppg-weight-admin__cell', 'Value');
            row.insertBefore(cell, row.querySelector('.ppg-weight-admin__remove-row'));
          });
        });
        reindex();
      }
    });

    reindex();
  });
})();
