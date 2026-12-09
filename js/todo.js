var FocusTodo = (function () {
  var elsCache = null;
  var todos = [];

  function getEls() {
    if (!elsCache) {
      elsCache = {
        input: document.getElementById('todo-input'),
        add: document.getElementById('btn-todo-add'),
        list: document.getElementById('todo-list'),
        empty: document.getElementById('todo-empty')
      };
    }
    return elsCache;
  }

  function load() {
    try {
      todos = JSON.parse(localStorage.getItem('ff:todos') || '[]');
    } catch (e) {
      todos = [];
    }
  }

  function save() {
    try {
      localStorage.setItem('ff:todos', JSON.stringify(todos));
    } catch (e) {
      console.warn('save todos failed', e);
    }
    render();
  }

  function add() {
    var els = getEls();
    var text = els.input.value.trim();
    if (!text) return;
    todos.unshift({ id: Date.now(), text: text, done: false });
    els.input.value = '';
    save();
  }

  function toggle(id) {
    var t = todos.find(function (x) { return x.id === id; });
    if (t) {
      t.done = !t.done;
      save();
    }
  }

  function remove(id) {
    todos = todos.filter(function (x) { return x.id !== id; });
    save();
  }

  function escapeHtml(t) {
    var d = document.createElement('div');
    d.textContent = t;
    return d.innerHTML;
  }

  function render() {
    var els = getEls();
    if (!els.list || !els.empty) return;
    els.list.innerHTML = '';
    if (todos.length === 0) {
      els.empty.style.display = 'block';
      return;
    }
    els.empty.style.display = 'none';
    todos.forEach(function (t) {
      var li = document.createElement('li');
      li.className = 'todo-item' + (t.done ? ' done' : '');
      li.innerHTML =
        '<button class="todo-checkbox" type="button" data-id="' + t.id + '">' + (t.done ? '&#10003;' : '') + '</button>' +
        '<span class="todo-text">' + escapeHtml(t.text) + '</span>' +
        '<button class="todo-delete" type="button" data-id="' + t.id + '">&#215;</button>';
      var cb = li.querySelector('.todo-checkbox');
      var del = li.querySelector('.todo-delete');
      cb.addEventListener('click', function () { toggle(t.id); });
      del.addEventListener('click', function (e) {
        e.stopPropagation();
        remove(t.id);
      });
      els.list.appendChild(li);
    });
  }

  return {
    init: function () {
      load();
      render();
      var els = getEls();
      if (els.add) els.add.addEventListener('click', add);
      if (els.input) els.input.addEventListener('keypress', function (e) {
        if (e.key === 'Enter') add();
      });
    }
  };
})();
