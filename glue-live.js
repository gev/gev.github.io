(() => {
  'use strict';
  const lang = document.documentElement.lang;
  const t = (ru, en) => lang === 'ru' ? ru : en;
  const byId = id => document.getElementById(id);
  const el = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const studio=byId('bench'), messages=byId('messages');
  const cover=window.createGlueKnot(byId('cover-knot'));
  let zoom=1;
  const viewer=window.createGlueKnot(byId('preview'),{animate:false,zoomable:true,onZoom:value=>{
    zoom=value;
    byId('scale').textContent=Math.round(100*value)+'%';
  }});
  let file='knot',right='scene',left='project',bottom=true,ready=false;
  const cm={}, cursors={};
  const files=['knot','editor','demo'];
  const sizes={left:190,right:390,bottom:140};
  const initialDemo=t('; Вызовите функцию из knot.glue','; Call the function in knot.glue')+'\n(knot 5 0.21)';
  let lastDemo=initialDemo;
  function log(text,state='') {
    const row=el('div','');
    row.className=state;
    row.append(el('time',new Date().toTimeString().slice(0,8)),el('span',text));
    messages.append(row);
    if(messages.children.length>120) messages.firstChild.remove();
    messages.scrollTop=messages.scrollHeight;
  }
  function status(text,state='') {
    const line=byId('file-note');
    line.textContent=text;line.className='file-note '+state;
    log(text,state);
    if(ready) refresh();
  }
  function modelTemplate(){
    return `; knot.glue
; ${t('Измените форму узла и нажмите ▶.','Edit the knot and press ▶.')}

(doc
  (description
    :ru "Строит объёмный узел."
    :en "Builds a 3D knot.")

  ; ${t('Число витков','Turns')}
  (param turns
    :type "integer"
    :min 3
    :max 9
    :step 2)

  ; ${t('Радиус трубки','Tube radius')}
  (param radius
    :type "number"
    :min 0.12
    :max 0.4
    :step 0.01)

  ; ${t('Пример для справки и запуска','Runnable example for the docs')}
  (example
    (knot 3 0.28))

  ; ${t('Геометрия','Geometry')}
  (def (knot turns radius)
    (torus-knot
      :p 2
      :q turns
      :radius radius
      :twist 3

      ; "mint"
      ; "violet"
      ; "amber"
      :color "mint"
    )))`;
  }
  const base=modelTemplate();
  const raw=name=>({
    get value(){return cm[name].getValue()},
    set value(txt){if(txt!==cm[name].getValue())cm[name].setValue(txt)}
  });
  const editor=raw('knot'),source=raw('editor');
  for(const name of files){
    cursors[name]='1:1';
    cm[name]=window.createGlueEditor(byId('cm-'+name),{
      value:name==='demo'?initialDemo:'',lang,label:name+'.glue',
      onChange:()=>{
        if(!ready)return;
        if(name==='editor'){setInspection(false);paint();}
        refresh();
        byId('file-note').textContent=t('Черновик · ▶ запустить · ⌘/Ctrl S скачать','Draft · ▶ Run · ⌘/Ctrl S download');
        byId('file-note').className='file-note';
      },
      onRun:()=>runFile(),onSave:()=>download(),
      onCursor:(ln,col)=>{cursors[name]=ln+':'+col;if(file===name)byId('caret').textContent=cursors[name]},
      onGoto:sym=>gotoSymbol(sym)
    });
  }
  const extension = `  (param twist :type "integer"
    :min 0 :max 10 :step 1)
`;
  let current, saved, values, controls, shape;
  let turns = 3;
  const coverProgram = window.GlueDemo.compile(base, lang);
  function cycle(step) {
    turns = 3 + (turns - 3 + step + 8) % 8;
    const args = {turns, radius:0.28};
    cover.update(coverProgram.run(args));
    byId('hero-call').textContent = '(knot ' + turns + ' 0.28)';
    if (saved === base && editor.value === saved) {
      preview(args);
      byId('args').value = JSON.stringify(args);
    }
  }
  byId('prev').onclick = () => cycle(-2);
  byId('next').onclick = () => cycle(2);
  function signature(args) {
    return '(' + current.name + ' ' + current.parameters.map(p => args ? args[p.name] : p.name).join(' ') + ')';
  }
  function preview(args) {
    const newShape = current.run(args);
    values = {...args};
    shape = newShape;
    markColor();
    viewer.update(shape);
    byId('invocation').textContent = signature(values);
    for (const [name,slider,output] of controls) {
      slider.value = values[name];
      output.value = values[name];
    }
  }
  function makeControls() {
    byId('controls').replaceChildren();
    controls = current.parameters.map(p => {
      const row = el('label','');
      const input = document.createElement('input');
      input.type = 'range';
      input.min = p.min;
      input.max = p.max;
      input.step = p.step;
      input.setAttribute('aria-label', p.name);
      const output = document.createElement('output');
      input.oninput = () => {
        try {
          preview({...values,[p.name]:input.valueAsNumber});
          if(editor.value===saved)byId('file-note').textContent=signature(values);
        } catch (err) {
          input.value = values[p.name];
          status(err.message,'bad');
        }
      };
      row.append(el('span',p.name),input,output);
      byId('controls').append(row);
      return [p.name,input,output];
    });
  }

  function makeDocs() {
    byId('signature').textContent = signature();
    byId('doc-example').textContent = signature(current.example);
    const list = byId('doc-langs');
    list.replaceChildren();
    function locale(code) {
      byId('description').textContent = current.descriptions[code];
      byId('description').lang = code;
      for (const btn of list.children) btn.setAttribute('aria-pressed', btn.value === code);
    }
    const locales = Object.keys(current.descriptions);
    for (const code of locales) {
      const btn = el('button',code.toUpperCase());
      btn.value = code;
      btn.onclick = () => locale(code);
      list.append(btn);
    }
    locale(locales.includes(lang) ? lang : locales[0]);
    byId('params').replaceChildren(...current.parameters.map(p => {
      const row = document.createElement('div');
      row.append(el('code',p.name),el('span',p.type+' · '+p.min+'…'+p.max+' · '+t('шаг ','step ')+p.step));
      return row;
    }));
  }
  byId('try-example').onclick = () => {
    preview(current.example);show('scene');
    status(t('Выполнен пример из справки.','Ran the example from the reference.'),'good');
  };

  // Both the simulated tool directory and inspection UI consume the same definition.
  function schema(p) {
    const s = {type:p.type, minimum:p.min, maximum:p.max};
    if (Math.abs(p.min / p.step - Math.round(p.min / p.step)) < 1e-8) s.multipleOf = p.step;
    else if ((p.max - p.min) / p.step <= 100) {
      s.enum = Array.from({length:Math.floor((p.max - p.min) / p.step + 1e-8)+1},(_,i) => Number((p.min + p.step*i).toPrecision(12)));
    } else s.description = t('Шаг от минимума ','Step from minimum ')+p.step;
    return s;
  }
  function tools() {
    if (!byId('expose').checked) return [];
    return [{
      name:current.name,
      description:current.descriptions[lang] || Object.values(current.descriptions)[0],
      inputSchema:{
        type:'object',
        properties:Object.fromEntries(current.parameters.map(p => [p.name,schema(p)])),
        required:current.parameters.map(p=>p.name),
        additionalProperties:false
      }
    }];
  }
  function updateList() {
    const list = tools();
    byId('tool-list').textContent = JSON.stringify({tools:list},null,2);
    byId('count').textContent = ' · ' + list.length;
    byId('request').hidden = !list.length;
    byId('tool-name').textContent = current.name;
  }
  byId('expose').onchange = () => {
    updateList();
    status(byId('expose').checked ? t('Функция доступна для пробного вызова.','The function is available for a test call.') :
      t('Доступ закрыт. В списке нет инструментов.','Access is off. The tool list is empty.'));
  };
  byId('invoke').onclick = () => {
    if (!tools().length) return;
    try {
      preview(JSON.parse(byId('args').value));show('scene');
      status(t('Вызов выполнен. ','Call completed. ')+signature(values),'good');
    } catch (err) {
      status(err instanceof SyntaxError ? t('Проверьте синтаксис JSON.','Check the JSON syntax.') : err.message,'bad');
    }
  };

  function apply(message) {
    try {
      const next = window.GlueDemo.compile(editor.value, lang);
      next.run(next.example);
      if (!/^[A-Za-z0-9_-]+$/.test(next.name)) throw new Error(t('Для имени инструмента используйте латинские буквы, цифры, дефис или подчёркивание.','Use letters A–Z, digits, a hyphen or an underscore in the tool name.'));
      if (current && current.name !== next.name) byId('expose').checked = false;
      current = next;
      saved = editor.value;
      makeControls();
      preview(next.example);
      makeDocs();
      const different = {...next.example};
      if (different.turns === 3) {
        try {next.run({...different,turns:5});different.turns=5;} catch {}
      }
      byId('args').value = JSON.stringify(different);
      updateList();
      byId('repl').placeholder=signature(current.example);
      const added = next.parameters.some(p=>p.name==='twist');
      byId('extend').disabled = false;
      byId('extend').textContent = added ? t('− Убрать twist','− Remove twist') : t('+ Добавить twist','+ Add twist');
      status(message || t('Изменения применены. Откройте справку или MCP.','Applied. Open Docs or MCP to see the changes.'),'good');
      return true;
    } catch (err) {
      status(err.message,'bad');
      return false;
    }
  }
  function replaceCode(text,message) {
    editor.value = text;
    apply(message);
  }
  byId('reset').onclick = () => {
    byId('expose').checked = false;
    spin(false);byId('angle').value='default';viewer.reset();
    replaceCode(base,t('Исходный пример восстановлен.','Original example restored.'));
  };
  byId('extend').onclick = () => {
    const added = current.parameters.some(p=>p.name==='twist');
    let text = saved;
    if (!added && current.parameters.length < 4 && /:twist\s+([0-9]+)\b/.test(text)) {
      const twist = text.match(/:twist\s+([0-9]+)\b/)[1];
      text = text.replace(/^(\s*)\(example/m,extension+'$1(example')
        .replace(/(\(example\s+\([^()]+)\)/,'$1 '+twist+')')
        .replace(/(\(def\s+\([^()]+)\)/,'$1 twist)')
        .replace(/:twist\s+[0-9]+\b/,':twist twist');
    } else if (added && text.includes(extension)) {
      text = text.replace(extension,'')
        .replace(/(\(example\s+\([^()]+)\s+[0-9]+\)/,'$1)')
        .replace(/(\(def\s+\([^()]+)\s+twist\)/,'$1)')
        .replace(/:twist\s+twist\b/,':twist '+values.twist);
    } else {
      status(t('Для этой версии измените twist вручную или восстановите исходный код.','Edit twist manually in this version, or restore the original.'),'bad');
      return;
    }
    const prev = saved;
    replaceCode(text,added ? t('Поворот нитей снова задан в коде.','The twist is now fixed in the code.') :
      t('Новый параметр появился в интерфейсе, справке и схеме MCP.','The new parameter is in the preview, docs and MCP schema.'));
    if (saved !== text) replaceCode(prev,t('Для этой версии измените twist вручную.','Edit twist manually for this version.'));
  };
  const swatches = byId('swatches');
  const colorToken = /:color\s+"(?:mint|violet|amber)"/;
  const colorCss = { mint:'#71ecc1',violet:'#a99bff',amber:'#ffb462' };
  const names = { mint:t('Мятный','Mint'),violet:t('Фиолетовый','Violet'),amber:t('Янтарный','Amber') };
  function installPalette(items) {
    const buttons = [];
    for (const color of items) {
      const button = el('button', '');
      button.style.setProperty('--swatch',colorCss[color]);
      button.title = color;
      button.dataset.color = color;
      button.setAttribute('aria-label', names[color]);
      button.onclick = () => {
        if (saved !== editor.value && !apply()) return;
        const old = {...values};
        const code = saved.replace(colorToken,':color "'+color+'"');
        replaceCode(code, t('Цвет изменён в исходном коде.','Colour updated in the source.'));
        preview(old);
      };
      buttons.push(button);
    }
    byId('colors').replaceChildren(...buttons);
    swatches.hidden = false;
    markColor();
  }
  function markColor() {
    for (const button of byId('colors').children) {
      button.setAttribute('aria-pressed',button.dataset.color === shape.color);
    }
  }
  const machine = byId('machine');
  const bigger = t('Крупнее','Larger');
  const smaller = t('Мельче','Smaller');
  const loadLabel = t('Применить','Apply');
  const initialCode = `(do
  (def (apply) (reload))

  (def (zoom)
    (font-size (+ (font-size) 2)))

  (toolbar
    (button "${loadLabel}" apply)
    (button "${bigger}" zoom)))`;
  const patch = `
    (swap "+" "-")
    (swap "${bigger}" "${smaller}")
    (reload)`;
  const initialView = {fontSize:innerWidth<390?11:innerWidth<520?12:14, theme:'night', lines:true};
  const history = [];
  let active, inspecting = false;
  const note=(text,bad=false)=>status(text,bad?'bad':'good');
  function parseEditor(text) {
    return window.GlueDemo.editor(text,lang);
  }

  // Match whole atoms and quoted strings. A minus sign inside "font-size"
  // is never the subtraction operator. Do not edit swap's own arguments.
  function tokens(text) {
    return Array.from(text.matchAll(/;[^\r\n]*|"(?:[^"\\]|\\.)*"|[()]|[^\s();"]+/gu), m=>({
      start:m.index, end:m.index+m[0].length, value:m[0]
    })).filter(x=>!x.value.startsWith(';'));
  }
  function block(text,head,name) {
    const list = tokens(text);
    const i = list.findIndex((item,k) => item.value==='(' && list[k+1]?.value===head &&
      (name===undefined || (list[k+2]?.value==='(' && list[k+3]?.value===name)));
    if (i===-1) return null;
    let depth=0;
    for (let j=i;j<list.length;j++) {
      if (list[j].value==='(') depth++;
      if (list[j].value===')' && --depth===0) return {start:list[i].start,end:list[j].end};
    }
    return null;
  }
  function swapAtoms(text,a,b) {
    const list = tokens(text);
    let out='', last=0;
    for (let i=0;i<list.length;i++) {
      const tok = list[i];
      if (tok.value==='(' && list[i+1]?.value==='swap') { i+=4;continue; }
      const str = tok.value.startsWith('"');
      const atom = str ? JSON.parse(tok.value) : tok.value;
      if (atom!==a && atom!==b) continue;
      const replacement = atom===a ? b : a;
      out += text.slice(last,tok.start) + (str ? JSON.stringify(replacement) : replacement);
      if (out.length>8192) throw Error(t('Правка слишком длинная.','Edit is too large.'));
      last=tok.end;
    }
    return out+text.slice(last);
  }
  function paint(){
    const dirty=source.value!==active.text;
    machine.classList.toggle('dirty',dirty);
    byId('undo').disabled = !dirty && !history.length;
    const staged=source.value.includes('(swap ');
    const applied=active.text.includes('(swap ');
    byId('patch').disabled = staged;
    byId('patch').textContent = staged ?
      (applied?t('Правка применена','Patch applied'):t('Строки добавлены','Lines added')) :
      t('Вставить три строки','Insert three lines');
    const stage = active.changes>=2 && applied ? 3 : applied ? 2 : staged ? 1 : 0;
    [...byId('tour').children].forEach((li,i)=>{
      li.classList.toggle('current',i===stage);
      li.classList.toggle('done',i<stage);
    });
    for(const [id,part,label] of [['add-read','(def (read)',t('Режим чтения','Reading mode')],['add-colors','(palette ',t('Палитра узла','Knot palette')]]) {
      const exists=source.value.includes(part);
      byId(id).disabled=exists;
      byId(id).textContent=(exists?'✓ ':'+ ')+label;
    }
    byId('repl').placeholder=signature(current.example);
    if(ready)refresh();
  }
  function setBuffer(text){source.value=text;paint();}
  function setInspection(flag) {
    inspecting=flag;
    byId('inspect').setAttribute('aria-pressed',flag);
  }
  function find(command) {
    setInspection(false);
    const pos = block(source.value,'def',command);
    if(!pos) {
      note(t('В черновике нет такого определения. Вернитесь к работающей версии.','This definition is missing from the draft. Undo the edit to inspect it.'),true);
      return;
    }
    cm.editor.select(pos.start,pos.end);
    note(t('Выделено определение ','Selected the definition of ')+command+t('. Измените его и примените код.','. Edit it and apply the source.'));
  }
  function renderEditor() {
    const {view,program,rev} = active;
    machine.dataset.theme=view.theme;
    for(const instance of Object.values(cm))instance.setPrefs(view);
    byId('font-state').textContent=Number(view.fontSize.toFixed(2))+' px';
    byId('rev').textContent='v'+rev;
    const commands=program.buttons.map(({command,label})=>{
      const button=el('button',label);
      button.type='button';
      button.dataset.command=command;
      button.title='('+command+')';
      button.onclick=()=>inspecting?find(command):execute(command);
      return button;
    });
    byId('built').replaceChildren(...commands);
    setInspection(false);
    const palette=program.colors;
    if(palette.length) installPalette(palette);
    else {
      byId('colors').replaceChildren();
      swatches.hidden=true;
    }
    byId('to-knot').hidden=!palette.length;
    paint();
  }
  function remember() {
    history.push(active);
    if (history.length>40) history.shift();
  }
  function execute(command) {
    try {
      // The old definition runs to completion. Only a valid candidate can replace it.
      const op = command ? active.program.run(command,active.view) : {...active.view,reload:true};
      const {fontSize,theme,lines,reload,edits=[]} = op;
      const changed = edits.length>0;
      if (changed && source.value!==active.text)
        throw Error(t('Сначала примените или отмените черновик.','Apply or undo the draft first.'));
      let text=source.value;
      for (const [a,b] of edits) text=swapAtoms(text,a,b);
      const replace=reload && text!==active.text;
      const program=replace?parseEditor(text):active.program;
      const before=active;
      const viewChanged=fontSize!==before.view.fontSize || theme!==before.view.theme || lines!==before.view.lines;
      if (replace || viewChanged) remember();
      active={
        program, view:{fontSize,theme,lines},text:replace?text:before.text,
        rev:before.rev+(replace?1:0),
        changes:replace ? (changed?before.changes+1:0) : before.changes
      };
      setBuffer(text);
      renderEditor();
      const v='v'+active.rev;
      if (changed && replace) {
        machine.classList.remove('replaced');
        requestAnimationFrame(()=>requestAnimationFrame(()=>machine.classList.add('replaced')));
        const next=program.buttons.find(b=>b.command===command);
        const details=next?t(' Следующий вызов — «',' Next click runs “')+next.label+t('».','”.'):'';
        note('v'+before.rev+' → '+v+' · '+before.view.fontSize+' → '+fontSize+' px.'+details);
      } else if (changed) {
        note(t('Команда изменила черновик. Загрузите его через reload.','The command edited the draft. Use reload to load it.'));
      } else if (replace) {
        note(v+t(' загружена. ',' loaded. ')+(program.colors.length && !before.program.colors.length ?
          t('Палитра появилась в редакторе узла.','The palette is now in the knot editor.') :
          text.includes('(swap ')?t('Нажмите «Крупнее» и следите за кодом.','Click Larger and watch the code.') :
          t('Новые команды доступны на панели.','The toolbar now uses the new definitions.')));
      } else if (viewChanged) {
        note(t('Изменилось состояние редактора. Код остался прежним.','Editor state changed. The source stayed the same.'));
      } else {
        note(t('Код не изменился. Продолжает работать ','Source unchanged. Still running ')+v+'.');
      }
    } catch (error) {
      note(error.message+t(' Работает версия ',' Still running ')+'v'+active.rev+'.',true);
    }
  }
  function draft(next,message) {
    if (next.length>8192) return note(t('Слишком длинная программа.','Program is too long.'),true);
    setInspection(false);
    setBuffer(next);
    note(message);
  }
  function fresh() {
    history.length=0;
    active={text:initialCode,program:parseEditor(initialCode),view:{...initialView},rev:1,changes:0};
    setBuffer(initialCode);
    renderEditor();
    note(t('Нажмите «Крупнее». Изменится только размер текста.','Click Larger. Only the text size will change.'));
  }
  byId('inspect').onclick=()=>{
    setInspection(!inspecting);
    note(inspecting?t('Выберите кнопку на этой панели, чтобы найти её функцию.','Choose a toolbar button to find its function.'):
      t('Кнопки снова выполняют команды.','Buttons now run their commands again.'));
  };
  byId('undo').onclick=()=>{
    if(source.value!==active.text) {
      setBuffer(active.text);
      note(t('Черновик отменён.','Draft discarded.'));
    } else if(history.length) {
      active=history.pop();
      setBuffer(active.text);
      renderEditor();
      note(t('Восстановлены код и состояние редактора.','Restored the editor source and state.'));
    }
  };
  byId('restore-editor').onclick=fresh;
  byId('patch').onclick=()=>{
    const pos=block(source.value,'def','zoom');
    if(!pos) return note(t('Для этого опыта нужна исходная функция zoom. Нажмите «Сбросить».','This exercise needs the original zoom function. Click Reset.'),true);
    const end=pos.end-1;
    draft(source.value.slice(0,end)+patch+source.value.slice(end),
      t('Три строки добавлены в черновик. Нажмите «Применить».','Three lines added to the draft. Click Apply.'));
    cm.editor.select(end,end+patch.length);
  };
  function addFeature(read) {
    const bar=block(source.value,'toolbar');
    if(!bar) {
      note(t('Проверьте форму toolbar.','Check the toolbar form.'),true);
    } else {
      const def=read?'(def (read)\n    (theme "paper")\n    (font-size 18)\n    (lines false))\n\n  ':'';
      const item=read?'(button "'+t('Читать','Read')+'" read)':'(palette "mint" "violet" "amber")';
      const added=source.value.slice(0,bar.start)+def+source.value.slice(bar.start,bar.end-1)+'\n    '+item+source.value.slice(bar.end-1);
      draft(added,t('Правка в черновике. Нажмите «Применить» или ⌘ / Ctrl + Enter.','Draft ready. Click Apply or use ⌘ / Ctrl + Enter.'));
      const where=block(added,read?'def':'palette',read?'read':undefined);
      if(where)cm.editor.select(where.start,where.end);
    }
  }
  byId('add-read').onclick=()=>addFeature(true);
  byId('add-colors').onclick=()=>addFeature(false);
  byId('to-knot').onclick=()=>openFile('knot');
  byId('remove').onclick=()=>{
    if (source.value!==active.text) {
      status(t('Сначала примените или отмените черновик editor.glue.','Apply or undo the editor.glue draft first.'),'bad');
      return;
    }
    const pos=block(active.text,'palette');
    if(!pos) return;
    setBuffer(active.text.slice(0,pos.start).trimEnd()+active.text.slice(pos.end));
    execute(null);
    status(t('Палитра удалена из editor.glue.','Removed the palette from editor.glue.'));
  };

  replaceCode(base,t('Готово','Ready'));
  fresh();
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  function dimensions(){
    const w=studio.clientWidth;
    const narrow=w<720;
    const maxLeft=Math.min(w*.27,360);
    const leftSize=left&&!narrow?clamp(sizes.left,126,maxLeft):0;
    const rightSize=right?clamp(sizes.right,212,w-86-leftSize-296):0;
    studio.style.setProperty('--nav-width',leftSize+'px');
    studio.style.setProperty('--view-width',rightSize+'px');
    studio.style.setProperty('--console-height',bottom?clamp(sizes.bottom,96,Math.max(100,studio.clientHeight*.42))+'px':'0px');
    studio.classList.toggle('no-left',!left);
    studio.classList.toggle('no-right',!right);
    studio.classList.toggle('no-log',!bottom);
    studio.classList.toggle('phone',narrow);
    for(const node of studio.querySelectorAll('button[data-left]'))node.setAttribute('aria-pressed',left===node.dataset.left);
    for(const node of studio.querySelectorAll('button[data-right]'))node.setAttribute('aria-pressed',right===node.dataset.right);
    byId('console-toggle').setAttribute('aria-pressed',bottom);
    for(const [name,value] of [['left',leftSize],['right',rightSize],['log',sizes.bottom]])byId(name+'-split').setAttribute('aria-valuenow',Math.round(value));
    cm[file].resize();
  }
  function setLeft(panel){
    left=panel;
    byId('project').hidden=left!=='project';
    byId('structure').hidden=left!=='structure';
    byId('left-cap').textContent=left==='project'?t('Проект','Project'):t('Структура','Structure');
    dimensions();
  }
  const panels={scene:t('Вид 3D','3D View'),help:t('Справка','Docs'),mcp:'MCP',guide:t('Редактор','Editor')};
  function show(panel){
    if(panel==='code'){openFile('knot');return;}
    if(panel==='guide'&&file!=='editor') {openFile('editor');return;}
    if((panel==='mcp'||panel==='help') && file==='knot' && editor.value!==saved && !apply())return;
    right=panel;
    for(const name of Object.keys(panels))byId(name+'-pane').hidden=name!==panel;
    byId('right-cap').textContent=panels[panel]||'';
    dimensions();
  }
  function refresh(){
    if(!ready)return;
    const dirty={knot:editor.value!==saved,editor:source.value!==active.text,demo:cm.demo.getValue()!==lastDemo};
    byId('extend').disabled=dirty.knot;
    for(const node of studio.querySelectorAll('button[data-open]')){
      node.setAttribute('aria-pressed',node.dataset.open===file);
      node.classList.toggle('unsaved',dirty[node.dataset.open]);
    }
    byId('source-state').textContent=dirty[file]?t('Черновик','Draft'):'';
    byId('rev').hidden=file!=='editor';
    byId('file-path').textContent=(file==='demo'?'examples/':'src/')+file+'.glue';
    byId('run-caption').textContent=file+'.glue';
    byId('caret').textContent=cursors[file];
    const txt=cm[file].getValue();
    const defs=[...txt.matchAll(/\(def\s+\(([^\s()]+)/gu)].slice(0,32);
    function makeOutline(entire){
      const positions=entire?[...txt.matchAll(/\((def\s+\([^\s()]+|param\s+[^\s()]+|example|description|toolbar|button\s+"[^"]*"|palette)(?=\s|\))/gu)].slice(0,60):defs;
      const entries=positions.map(item=>{
        const entry=el('button','');
        entry.append(byId('symbol-icon').content.cloneNode(true),item[1].replace(/^def\s+\(/,'')+'');
        entry.onclick=()=>{
          if(studio.classList.contains('phone'))setLeft('');
          cm[file].select(item.index,item.index+item[0].length);
        };
        return entry;
      });
      if(!entries.length){
        const info=el('small',t('Нет определений','No definitions'));
        entries.push(info);
      }
      return entries;
    }
    byId('outline').replaceChildren(...makeOutline(false));
    byId('structure').replaceChildren(...makeOutline(true));
  }
  function openFile(name){
    file=name;
    for(const key of files){
      byId('cm-'+key).hidden=key!==name;byId('bar-'+key).hidden=key!==name;
    }
    if(studio.classList.contains('phone'))setLeft('');
    refresh();
    show(file==='editor'?'guide':'scene');
    const chosen=studio.querySelector('.open-files button[aria-pressed=true]');
    if(chosen)chosen.parentNode.scrollLeft=Math.max(0,chosen.offsetLeft-30);
    status(name==='editor'?t('Панель задана в editor.glue. Вставьте три строки.','editor.glue defines this toolbar. Insert three lines.') :
      name==='knot'?t('▶ Выполнить · ⌘/Ctrl F поиск · F3 к определению','▶ Run · ⌘/Ctrl F find · F3 definition'):
        t('▶ Выполнить вызов в текущем окружении','▶ Run this call in the current environment'));
  }
  function gotoSymbol(name){
    for(const key of [file,...files.filter(n=>n!==file)]){
      const pos=block(cm[key].getValue(),'def',name);
      if(pos){if(key!==file)openFile(key);cm[key].select(pos.start,pos.end);return;}
    }
    status(t('Определение не найдено в проекте · ','No definition in this project · ')+name);
  }
  function download(){
    const a=el('a','');a.href=URL.createObjectURL(new Blob([cm[file].getValue()],{type:'text/plain;charset=utf-8'}));
    a.download=file+'.glue';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    log(t('Экспорт · ','Export · ')+a.download);
  }

  function runExpression(src) {
    const clean=src.replace(/;[^\n]*/g,'').trim();
    if(clean.length>8192)throw Error(t('Слишком длинная команда.','Expression too long.'));
    const matched=clean.match(/^\(\s*([^\s()]+)([^()]*)\)$/u);
    if(!matched)throw Error(t('Ожидается один вызов, например ','Expected one call, for example ')+signature(current.example));
    const name=matched[1];
    const args=matched[2].trim()?matched[2].trim().split(/\s+/):[];
    if(name!==current.name){
      if(!args.length && block(active.text,'def',name)){
        if(file!=='editor')openFile('editor');
        execute(name);return;
      }
      throw Error(t('Неизвестная команда · ','Unknown command · ')+name);
    }
    if(args.length!==current.parameters.length || !args.every(x=>Number.isFinite(Number(x))))
      throw Error(t('Проверьте параметры · ','Check arguments · ')+signature());
    const inputs=Object.fromEntries(current.parameters.map((param,i)=>[param.name,Number(args[i])]));
    preview(inputs);show('scene');
    status(signature(inputs)+' → torus-knot  ·  '+shape.color,'good');
  }
  function runFile(){
    if(file==='editor')execute(null);
    if(file==='knot'&&apply())show('scene');
    if(file==='demo'){
      try{runExpression(cm.demo.getValue());lastDemo=cm.demo.getValue();refresh()}
      catch(e){status(e.message,'bad')}
    }
  }
  function toggleBottom(value){bottom=value;dimensions();messages.scrollTop=messages.scrollHeight}
  const inputs=[];
  let historyPos=0;
  byId('command-line').onsubmit=e=>{
    e.preventDefault();const input=byId('repl'),val=input.value.trim()||input.placeholder;
    inputs.push(val);historyPos=inputs.length;log('› '+val,'input');
    try{runExpression(val);input.value='';}catch(err){status(err.message,'bad')}
  };
  byId('repl').onkeydown=ev=>{
    if(!['ArrowUp','ArrowDown'].includes(ev.key))return;
    ev.preventDefault();historyPos=clamp(historyPos+(ev.key==='ArrowUp'?-1:1),0,inputs.length);
    ev.target.value=inputs[historyPos]||'';
  };
  byId('take-args').onclick=()=>{cm.demo.setValue(signature(values));refresh()};
  byId('demo-reset').onclick=()=>{cm.demo.setValue(initialDemo);lastDemo=initialDemo;refresh()};
  byId('clear-log').onclick=()=>messages.replaceChildren();
  byId('run-file').onclick=runFile;
  byId('save-file').onclick=download;
  byId('undo-code').onclick=()=>cm[file].undo();
  byId('redo-code').onclick=()=>cm[file].redo();
  byId('search-code').onclick=()=>cm[file].search();
  for(const node of studio.querySelectorAll('button[data-open]'))node.onclick=()=>openFile(node.dataset.open);
  for(const node of studio.querySelectorAll('button[data-right]'))node.onclick=()=>show(node.dataset.right===right?'':node.dataset.right);
  for(const node of studio.querySelectorAll('button[data-left]'))node.onclick=()=>setLeft(node.dataset.left===left?'':node.dataset.left);
  byId('left-hide').onclick=()=>setLeft('');
  byId('right-hide').onclick=()=>show('');
  byId('bottom-hide').onclick=()=>toggleBottom(false);
  byId('console-toggle').onclick=()=>toggleBottom(!bottom);
  for(const [name,id,axis,direction] of [['left','left-split','clientX',1],['right','right-split','clientX',-1],['bottom','log-split','clientY',-1]]){
    const node=byId(id);
    let at;
    function resize(n){
      sizes[name]=clamp(n,name==='bottom'?96:name==='left'?126:212,name==='bottom'?studio.clientHeight*.42:name==='left'?Math.min(studio.clientWidth*.27,360):studio.clientWidth-390-(left?byId('browser-panel').clientWidth:0));
      dimensions();
    }
    node.onpointerdown=e=>{
      node.setPointerCapture(e.pointerId);
      at=e[axis]-direction*(name==='bottom'?byId('console').clientHeight:byId(name==='left'?'browser-panel':'inspector').clientWidth);
    };
    node.onpointermove=e=>{if(node.hasPointerCapture(e.pointerId))resize((e[axis]-at)*direction);};
    node.onkeydown=e=>{
      if(!e.key.startsWith('Arrow'))return;
      e.preventDefault();resize(sizes[name]+direction*(['ArrowDown','ArrowRight'].includes(e.key)?16:-16));
    };
  }
  const spin=value=>{viewer.setAnimation(value);byId('spin').setAttribute('aria-pressed',value)};
  byId('in').onclick=()=>viewer.setZoom(zoom+.15);
  byId('out').onclick=()=>viewer.setZoom(zoom-.15);
  byId('scale').onclick=()=>viewer.setZoom(1);
  byId('angle').onchange=e=>{spin(false);viewer.setView(e.target.value)};
  byId('spin').onclick=()=>{byId('angle').value='default';spin(byId('spin').getAttribute('aria-pressed')!=='true')};
  byId('preview').addEventListener('pointerdown',()=>{byId('angle').value='default';spin(false)});
  byId('center').onclick=()=>{spin(false);byId('angle').value='default';viewer.setView('default');viewer.setZoom(1)};
  const expand=yes=>{
    studio.classList.toggle('full',yes);document.body.classList.toggle('ide-active',yes);
    const title=yes?t('К презентации','Return to presentation'):t('Развернуть редактор','Expand editor');
    byId('fullscreen').title=title;byId('fullscreen').setAttribute('aria-label',title);
    dimensions();
    if(!yes)studio.scrollIntoView({block:'center',behavior:'instant'});
  };
  function route(){
    const mode=location.hash;
    if(mode==='#ide'||mode==='#ide-editor'){
      expand(true);openFile(mode==='#ide-editor'?'editor':'knot');
    }else if(studio.classList.contains('full'))expand(false);
  }
  window.addEventListener('hashchange',route);
  byId('fullscreen').onclick=()=>{
    if(studio.classList.contains('full')){
      window.history.replaceState(null,'','#bench');expand(false);
    }else{
      window.history.replaceState(null,'',file==='editor'?'#ide-editor':'#ide');expand(true);
    }
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented&&studio.classList.contains('full'))byId('fullscreen').click();
  });
  for (const n of document.querySelectorAll('[data-jump]')) n.onclick=()=>{
    openFile('editor');
    if(n.dataset.jump==='patch'&&!byId('patch').disabled)byId('patch').click();
    if(n.dataset.jump==='reading'&&!byId('add-read').disabled)addFeature(true);
    if(n.dataset.jump==='palette'&&!byId('add-colors').disabled)addFeature(false);
    studio.scrollIntoView({block:'center'});
  };
  studio.querySelectorAll('button[title]').forEach(node=>{if(!node.textContent.trim())node.setAttribute('aria-label',node.title)});
  const resizeObserver=new ResizeObserver(()=>dimensions());
  resizeObserver.observe(studio);
  ready=true;
  const width=studio.clientWidth;
  sizes.left=width<980?142:width<1240?172:210;
  sizes.right=Math.round(width*.33);sizes.bottom=width<720?107:138;
  setLeft(width<950?'':'project');
  messages.replaceChildren();log(t('Интерпретатор готов · knot.glue · editor.glue','Interpreter ready · knot.glue · editor.glue'),'good');
  openFile('knot');route();
  // An explanatory diagram. It never opens a connection.
  const server = byId('icon-a').firstElementChild.cloneNode(true);
  const desktop = byId('icon-b').firstElementChild.cloneNode(true);
  const host = t('Сервер','Server');
  const client = t('Клиент','Client');
  const flows = {
    server:{
      first:[server,host,'Haskell',['rules.glue','ui.glue']],
      second:[desktop,client,'Dart · Flutter',[]],
      link:['API','Pub/Sub'],
      note:t('Оба модуля хранятся на сервере. Сервер выполняет rules.glue, а клиент подписывается на ui.glue и строит экран у себя.','Both modules live on the server. It runs rules.glue while the client subscribes to ui.glue and builds the screen locally.')
    },
    local:{
      first:[desktop,t('Локальные модули','Local modules'),t('Каталог проекта','Project folder'),['rules.glue','ui.glue']],
      second:[desktop,t('Десктоп','Desktop'),'Dart · Flutter',[]],
      link:[t('Запись','Write'),t('Импорт','Import')],
      note:t('Редактор, код и рантайм находятся на одном компьютере. Локальный рантайм отслеживает каталог и подхватывает изменения. Модулям доступны функции этого компьютера.','The editor, code and runtime share one machine. The local runtime watches the project folder for edits. Both modules use functions available on this computer.')
    },
    split:{
      first:[desktop,client,'Dart · Flutter',['ui.glue']],
      second:[server,host,'Haskell',['rules.glue']],
      link:[t('Два API','Two APIs'),'Glue RPC'],
      note:t('Редактор записывает ui.glue через локальный рантайм, а rules.glue — через серверный. При работе экран вызывает серверную функцию по WebSocket.','The editor saves ui.glue through the local runtime and rules.glue through the remote one. The running screen calls the server function over WebSocket.')
    }
  };
  function changeMode(mode) {
    const f = flows[mode];
    byId('map').dataset.mode = mode;
    document.querySelectorAll('[data-mode][aria-pressed]').forEach(b=>b.setAttribute('aria-pressed', b.dataset.mode===mode));
    for (const [suffix,[icon,name,route,files]] of [['a',f.first],['b',f.second]]) {
      byId('icon-'+suffix).replaceChildren(icon.cloneNode(true));
      byId('host-'+suffix).textContent=name;
      byId('route-'+suffix).textContent=route;
      byId('files-'+suffix).replaceChildren(...files.map(file=>{
        const item=el('code',file);
        if(file==='ui.glue')item.className='ui';
        return item;
      }));
    }
    byId('edit-label').textContent=f.link[0];
    byId('data-label').textContent=f.link[1];
    byId('topology-note').textContent=f.note;
  }
  document.querySelectorAll('#modes button').forEach(b=>b.onclick=()=>changeMode(b.dataset.mode));
  changeMode('server');
})();
