// Restricted Glue demo. Both the scene and the editor extension use allowlisted forms.
(() => {
  'use strict';
  const identifier = /^[\p{L}_][\p{L}\p{N}_-]{0,62}$/u;
  const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  function compile(source, lang = 'ru', mode = 'scene') {
    const fail = (ru, en) => { throw new Error(/^en\b/i.test(lang) ? en : ru); };
    const check = (ok, ru, en) => { if (!ok) fail(ru, en); };
    const finite = value => {
      check(Number.isFinite(value), 'Ожидалось конечное число.', 'Expected a finite number.');
      return value;
    };
    function id(value) {
      check(typeof value === 'string' && identifier.test(value) && !(value in Object.prototype) && value !== 'prototype',
        'Недопустимое имя.', 'Invalid identifier.');
      return value;
    }

    // Lists contain symbols, numbers and boxed string literals.
    function parse() {
      check(typeof source === 'string' && source.length <= 8192,
        'Программа должна быть текстом до 8192 символов.', 'Expected up to 8192 characters of source code.');
      const parts = source.match(/\s+|;[^\n\r]*|[()]|"(?:[^"\\\r\n]|\\.)*"|"|[^\s();"]+/gu) || [];
      const root = [], stack = [root];
      let n = 0;
      for (const token of parts) {
        if (/^[\s;]/.test(token)) continue;
        check(++n <= 1024 && stack.length <= 33, 'Слишком сложная программа.', 'Program is too complex.');
        const list = stack[stack.length - 1];
        if (token === '(') {
          const child = [];
          list.push(child);
          stack.push(child);
        } else if (token === ')') {
          check(stack.length > 1, 'Лишняя закрывающая скобка.', 'Unexpected closing parenthesis.');
          stack.pop();
        } else if (token[0] === '"') {
          try { list.push({ text: JSON.parse(token) }); }
          catch { fail('Проверьте кавычки и экранирование строки.', 'Check quotes and string escapes.'); }
        } else list.push(number.test(token) ? finite(Number(token)) : token);
      }
      check(stack.length === 1, 'Не хватает закрывающей скобки.', 'Missing closing parenthesis.');
      if (mode === 'editor') {
        check(root.length === 1 && Array.isArray(root[0]) && root[0][0] === 'do',
          'Ожидалась одна форма (do …).', 'Expected a single (do …) form.');
        return root[0].slice(1);
      }
      if (mode === 'toolbar') {
        const [node] = root;
        check(root.length === 1 && Array.isArray(node) && node.length === 2 && node[0] === 'toolbar'
          && Array.isArray(node[1]) && node[1][0] === 'palette',
          'Ожидалась форма (toolbar (palette …)).', 'Expected (toolbar (palette …)).');
        return palette(node[1]);
      }
      check(root.length === 1 && Array.isArray(root[0]) && root[0][0] === 'doc',
        'Ожидалась одна форма (doc …).', 'Expected a single (doc …) form.');
      return root[0].slice(1);
    }

    function palette(form) {
      const colors = form.slice(1).map(token => token?.text);
      check(colors.length && colors.every(c => ['mint', 'violet', 'amber'].includes(c))
        && new Set(colors).size === colors.length,
        'Укажите от одного до трёх цветов без повторов. Доступны "mint", "violet", "amber".',
        'Use one to three distinct colours from "mint", "violet" and "amber".');
      return colors;
    }

    function calculate(op, lhs, rhs) {
      check(op !== '/' || rhs !== 0, 'Деление на ноль.', 'Division by zero.');
      return finite(op === '+' ? lhs + rhs : op === '-' ? lhs - rhs : op === '*' ? lhs * rhs : lhs / rhs);
    }

    function editor(forms) {
      const themes = ['night', 'paper', 'plum'];
      const reserved = ['def', 'do', 'toolbar', 'button', 'palette', 'font-size', 'theme', 'lines', 'reload', 'swap', 'true', 'false'];
      const definitions = new Map(), commands = new Map(), visiting = new Set();
      const buttons = [];
      let bar, colors = [];
      for (const form of forms) {
        check(Array.isArray(form) && ['def', 'toolbar'].includes(form[0]),
          'В начале программы допустимы только def и toolbar.', 'Only def and toolbar are allowed at the top level.');
        if (form[0] === 'toolbar') {
          check(!bar, 'Оставьте одну панель toolbar.', 'Use only one toolbar.');
          bar = form.slice(1);
          continue;
        }
        check(Array.isArray(form[1]) && form[1].length === 1 && form.length >= 3,
          'Ожидалось (def (имя) действие …).', 'Expected (def (name) action …).');
        const name = id(form[1][0]);
        check(!reserved.includes(name) && !definitions.has(name),
          'Имя уже занято — ' + name, 'Name already in use — ' + name);
        definitions.set(name, form.slice(2));
      }
      check(bar, 'Добавьте (toolbar …).', 'Add a (toolbar …) form.');
      check(definitions.size <= 32, 'Разрешено до 32 функций.', 'Use up to 32 functions.');

      // Include callee costs for every call, even when the compiled function is shared.
      function instruction(children, execute, bounds, editCount = 0) {
        let cost = 1;
        for (const child of children) { cost += child.cost; editCount += child.editCount; }
        check(cost <= 256, 'Слишком много действий в одной команде.', 'Too many operations in one command.');
        check(editCount <= 6, 'За один вызов разрешено до 6 замен.', 'A command may make up to 6 replacements.');
        return { execute, bounds, cost, editCount };
      }
      function command(name) {
        check(definitions.has(name), 'Неизвестная функция ' + name, 'Unknown function ' + name);
        check(!visiting.has(name), 'Циклический вызов функции ' + name, 'Recursive call to ' + name);
        if (!commands.has(name)) {
          visiting.add(name);
          commands.set(name, sequence(definitions.get(name)));
          visiting.delete(name);
        }
        return commands.get(name);
      }
      function sequence(items) {
        check(items.length, 'Пустая форма do.', 'Empty do form.');
        const actions = items.map(build);
        return instruction(actions, state => {
          let result;
          for (const action of actions) result = action.execute(state);
          return result;
        }, actions[actions.length - 1].bounds);
      }
      function numeric(node) {
        const term = build(node);
        check(term.bounds, 'Ожидалось числовое выражение.', 'Expected a numeric expression.');
        return term;
      }
      function arithmetic(op, args) {
        check(args.length >= (op === '-' ? 1 : 2),
          'Недостаточно аргументов для ' + op, 'Too few arguments for ' + op);
        const terms = args.map(numeric);
        if (terms.length === 1) terms.unshift(numeric(0));
        // Check for zero divisors and overflow over the allowed font-size interval.
        let bounds = terms[0].bounds;
        for (const rhs of terms.slice(1)) {
          check(op !== '/' || rhs.bounds[0] > 0 || rhs.bounds[1] < 0,
            'Возможно деление на ноль.', 'Possible division by zero.');
          const ends = bounds.flatMap(a => rhs.bounds.map(b => calculate(op, a, b)));
          bounds = [Math.min(...ends), Math.max(...ends)];
        }
        return instruction(terms, state => {
          let value = terms[0].execute(state);
          for (let i = 1; i < terms.length; i++) value = calculate(op, value, terms[i].execute(state));
          return value;
        }, bounds);
      }
      function build(node) {
        if (typeof node === 'number') return instruction([], () => node, [node, node]);
        check(Array.isArray(node) && typeof node[0] === 'string',
          'Ожидался вызов функции в скобках.', 'Expected a function call in parentheses.');
        const [op, ...args] = node;
        const [arg] = args;
        if (op === 'do') return sequence(args);
        if (['+', '-', '*', '/'].includes(op)) return arithmetic(op, args);
        if (op === 'font-size' && !args.length) return instruction([], s => s.fontSize, [10, 24]);
        const arity = op === 'swap' ? 2 : ['font-size', 'theme', 'lines'].includes(op) ? 1 : 0;
        id(op);
        check(reserved.includes(op) || definitions.has(op), 'Неизвестная функция ' + op, 'Unknown function ' + op);
        check(args.length === arity, 'Неверное число аргументов для ' + op, 'Wrong argument count for ' + op);
        if (op === 'font-size') {
          const value = numeric(arg);
          return instruction([value], s => { s.fontSize = Math.max(10, Math.min(24, value.execute(s))); });
        }
        if (op === 'theme') {
          check(themes.includes(arg?.text), 'Выберите тему "night", "paper" или "plum".', 'Choose "night", "paper" or "plum".');
          return instruction([], s => { s.theme = arg.text; });
        }
        if (op === 'lines') {
          check(arg === 'true' || arg === 'false', 'Форма lines принимает true или false.', 'Use true or false with lines.');
          return instruction([], s => { s.lines = arg === 'true'; });
        }
        if (op === 'reload') return instruction([], s => { s.reload = true; });
        if (op === 'swap') {
          const a = arg?.text, b = args[1]?.text;
          check(a && b && a !== b,
            'Для swap нужны две разные непустые строки.', 'Use two different nonempty strings with swap.');
          return instruction([], s => { (s.edits ??= []).push([a, b]); }, undefined, 1);
        }
        return command(op);
      }

      for (const name of definitions.keys()) command(name);
      for (const item of bar) {
        check(Array.isArray(item) && ['button', 'palette'].includes(item[0]),
          'В toolbar допустимы только button и palette.', 'Only button and palette are allowed in toolbar.');
        if (item[0] === 'palette') {
          check(!colors.length, 'Допустима только одна палитра.', 'Use only one palette.');
          colors = palette(item);
        } else {
          check(buttons.length < 6, 'На панели может быть до 6 кнопок.', 'Use up to 6 buttons.');
          check(item.length === 3 && item[1]?.text?.trim(),
            'Ожидалось (button "Подпись" имя).', 'Expected (button "Label" name).');
          const name = id(item[2]);
          command(name);
          buttons.push({ label: item[1].text, command: name });
        }
      }
      function run(name, state) {
        const action = command(id(name));
        check(state && Number.isFinite(state.fontSize) && state.fontSize >= 10 && state.fontSize <= 24
          && themes.includes(state.theme) && typeof state.lines === 'boolean',
          'Проверьте размер шрифта, тему и видимость номеров строк.', 'Check font size, theme and line number visibility.');
        const next = { fontSize: state.fontSize, theme: state.theme, lines: state.lines, reload: false };
        action.execute(next);
        return next;
      }
      return { buttons, colors, run };
    }

    function fields(items, names) {
      const result = Object.create(null);
      for (let i = 0; i < items.length; i += 2) {
        const tag = items[i];
        check(typeof tag === 'string' && tag.startsWith(':') && i + 1 < items.length,
          'Ожидалась пара «:поле значение».', 'Expected a :field value pair.');
        const key = id(tag.slice(1));
        check(!names || names.includes(key), 'Неизвестное поле ' + tag, 'Unknown field ' + tag);
        check(!owns(result, key), 'Повтор поля ' + tag, 'Duplicate field ' + tag);
        result[key] = items[i + 1];
      }
      for (const key of names || []) {
        check(owns(result, key), 'Отсутствует поле :' + key, 'Missing field :' + key);
      }
      return result;
    }

    if (mode === 'toolbar') return parse();
    if (mode === 'editor') return editor(parse());
    const forms = new Map(), params = new Map();
    for (const form of parse()) {
      check(Array.isArray(form) && ['description', 'param', 'example', 'def'].includes(form[0]),
        'В doc допустимы только description, param, example и def.', 'Only description, param, example and def are allowed inside doc.');
      const [tag, ...items] = form;
      if (tag !== 'param') {
        check(!forms.has(tag), 'Повтор формы ' + tag, 'Duplicate form ' + tag);
        forms.set(tag, items);
        continue;
      }
      const name = id(items.shift());
      check(!params.has(name), 'Повтор параметра ' + name, 'Duplicate parameter ' + name);
      const spec = fields(items, ['type', 'min', 'max', 'step']);
      const type = spec.type?.text;
      const limits = [spec.min, spec.max, spec.step].map(finite);
      check(type === 'number' || (type === 'integer' && limits.every(Number.isSafeInteger)),
        name + ' требует тип "number" или "integer" с целыми границами и шагом.',
        name + ' needs type "number" or "integer" with integer bounds and step.');
      const [min, max, step] = limits;
      check(min <= max && step > 0 && (max - min) / step <= Number.MAX_SAFE_INTEGER,
        'Проверьте границы и шаг параметра ' + name, 'Check bounds and step for ' + name);
      params.set(name, { name, type, min, max, step });
    }
    check(forms.size === 3 && params.size >= 1 && params.size <= 4,
      'Нужны description, example, def и от 1 до 4 параметров.', 'Provide description, example, def and 1 to 4 parameters.');
    const descriptions = {};
    for (const [locale, value] of Object.entries(fields(forms.get('description')))) {
      check(value?.text?.trim(), 'Нужен текст описания для ' + locale, 'Expected a description for ' + locale);
      descriptions[locale] = value.text;
    }
    check(Object.keys(descriptions).length, 'Добавьте описание.', 'Add a description.');

    const def = forms.get('def'), [signature, body] = def;
    check(def.length === 2 && Array.isArray(signature) && Array.isArray(body) && body[0] === 'torus-knot',
      'Ожидалось (def (имя параметры…) (torus-knot …)).', 'Expected (def (name parameters…) (torus-knot …)).');
    const [name, ...keys] = signature.map(id);
    check(name && keys.length === params.size && new Set(keys).size === params.size && keys.every(k => params.has(k)),
      'Параметры def должны совпадать с param.', 'The parameters in def must match the param declarations.');
    const parameters = keys.map(k => params.get(k));
    const [call] = forms.get('example');
    check(forms.get('example').length === 1 && Array.isArray(call) && call[0] === name && call.length === keys.length + 1,
      'Проверьте имя функции и число аргументов в example.', 'Check the function name and argument count in example.');

    function expression(node, constantsOnly = false) {
      if (typeof node === 'number') return () => node;
      if (typeof node === 'string' && !constantsOnly && params.has(node)) return args => args[node];
      check(Array.isArray(node) && ['+', '-', '*', '/'].includes(node[0]) && node.length >= (node[0] === '-' ? 2 : 3),
        'Проверьте число, имя параметра или выражение с +, −, * или /.', 'Check the number, parameter name or arithmetic expression (+, -, *, /).');
      const [op, ...operands] = node;
      const terms = operands.map(item => expression(item, constantsOnly));
      return args => {
        let value = terms[0](args);
        if (terms.length === 1) return -value;
        for (let i = 1; i < terms.length; i++) {
          const rhs = terms[i](args);
          value = calculate(op, value, rhs);
        }
        return value;
      };
    }

    const example = Object.fromEntries(keys.map((k, i) => [k, expression(call[i + 1], true)()]));
    const shape = fields(body.slice(1), ['p', 'q', 'radius', 'twist', 'color']);
    const [getP, getQ, getRadius, getTwist] = ['p', 'q', 'radius', 'twist'].map(k => expression(shape[k]));
    const color = shape.color?.text;
    function run(args) {
      check(args && typeof args === 'object' && !Array.isArray(args) && Reflect.ownKeys(args).length === keys.length && keys.every(k => owns(args, k)),
        'Набор аргументов должен совпадать с параметрами def.', 'Arguments must match the parameters in def.');
      const values = Object.create(null);
      for (const { name: k, min, max, step, type } of parameters) {
        const value = finite(args[k]), index = (value - min) / step;
        check((type !== 'integer' || Number.isSafeInteger(value)) && value >= min && value <= max &&
          Math.abs(index - Math.round(index)) <= 1e-8,
          k + ' должен быть в диапазоне ' + min + '…' + max + ' с шагом ' + step + '.',
          k + ' must be in ' + min + '…' + max + ' with step ' + step + '.');
        values[k] = value;
      }
      const p = getP(values), q = getQ(values), radius = getRadius(values), twist = getTwist(values);
      check(p === 2, 'Для :p допустимо только 2.', ':p must equal 2.');
      check([3, 5, 7, 9].includes(q), 'Для :q допустимы 3, 5, 7 или 9.', ':q must be 3, 5, 7 or 9.');
      check(radius >= 0.12 && radius <= 0.4, 'Радиус должен быть от 0,12 до 0,4.', 'Radius must be between 0.12 and 0.4.');
      check(Number.isInteger(twist) && twist >= 0 && twist <= 10,
        'Нужен целый :twist от 0 до 10.', ':twist must be an integer from 0 to 10.');
      check(['mint', 'violet', 'amber'].includes(color),
        'Для :color выберите "mint", "violet" или "amber".', 'Choose "mint", "violet" or "amber" for :color.');
      return { p, q, radius, twist, color };
    }
    return { name, parameters: parameters.map(p => ({ ...p })), descriptions, example, run };
  }
  window.GlueDemo = {
    compile,
    toolbar: (source, lang) => compile(source, lang, 'toolbar'),
    editor: (source, lang) => compile(source, lang, 'editor'),
  };
})();
