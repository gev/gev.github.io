(() => {
    'use strict';

    // Studio uses fn, ty, key, str and val spans. Preserve source text verbatim.
    const words = new Set(('def type lambda if and or not true false void do let in case of where ' +
        'data newtype deriving instance class module import export qualified as hiding ' +
        'rule fact solve solve-planned explain permute offset at select valid? match ' +
        'construct union intersection difference complement quote list head tail filter ' +
        'length eq equal member fresh run* conde all any').split(' '));

    function language(pre, text) {
        if (pre.id === 'tool-list') return 'json';
        if (/^(globalCode|localCode|code)$/.test(pre.id) && !text.startsWith('(')) return 'vm';
        if (text.startsWith('(')) return 'glue';
        const label = pre.closest('.codebox')?.querySelector('.codehead')?.textContent || '';
        if (/^(Types\.|Logic\.|Haskell)/.test(label) || /^(data |newtype |type |import |module |\w+\s+::)/m.test(text)
            || location.pathname.includes('-haskell.')) return 'hs';
        if (/^(?:% |\?-|[a-z]\w*\(|\w+\s*:-)/m.test(text)) return 'prolog';
        return 'glue';
    }

    function paint(pre) {
        const source = pre.querySelector('code') || pre;
        const caption = source.querySelector(':scope > small');
        const text = [...source.childNodes].filter(n => n !== caption).map(n => n.textContent).join('');
        if (!text.trim() || /[┌└├│─]/.test(text)) return;
        if (!source.matches('code, .code-block, [id]') && !caption && !/\w+\(/.test(text)) return;
        const lang = language(pre, text.trimStart());
        const hs = lang === 'hs';
        const pattern = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\\n])'|--[^\n]*|;[^\n]*|%|:[\w-]+|'[\w.-]+|\?[\w-]+|[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[a-zA-Z_][\w.'-]*[?!*]?|[<>=+*/!|-]+/g;
        const result = document.createDocumentFragment();
        let cursor = 0;
        let match;
        while ((match = pattern.exec(text))) {
            const i = match.index;
            let token = match[0];
            let kind;
            if (token === '%' && lang === 'prolog') {
                const end = text.indexOf('\n', i);
                pattern.lastIndex = end < 0 ? text.length : end;
                token = text.slice(i, pattern.lastIndex);
                kind = 'comment';
            } else if (token.startsWith('--') || token.startsWith(';')) kind = 'comment';
            else if (token.startsWith('"')) kind = lang === 'json' && text[i + token.length] === ':' ? 'key' : 'str';
            else if (token.startsWith(':') || token.startsWith('?')) kind = 'key';
            else if (/^(?:'|[+-]?\d)/.test(token)) kind = 'val';
            else if (words.has(token)) kind = 'fn';
            else if (/^[A-Z]/.test(token)) kind = lang === 'vm' ? 'fn' : 'ty';
            else if (lang === 'prolog' && text[i + token.length] === '(') kind = 'fn';
            else if (hs && (/^[<>=+*/!|-]/.test(token) || (i === 0 || text[i - 1] === '\n') && /^[a-z]/.test(token))) kind = 'fn';
            else if (lang === 'glue' && text[i - 1] === '(' && token !== '_') kind = 'fn';
            if (!kind) continue;
            const span = document.createElement('span');
            span.className = kind;
            span.textContent = token;
            result.append(text.slice(cursor, i), span);
            cursor = i + token.length;
        }
        if (!cursor) return;
        result.append(text.slice(cursor));
        if (caption) result.prepend(caption);
        source.replaceChildren(result);
        pre.classList.add('studio-syntax');
    }

    // Leave prose, file paths and links inside inline code untouched.
    for (const code of document.querySelectorAll('code:not(pre code)')) {
        const text = code.textContent.trim();
        if (code.childElementCount || code.closest('.code-block')) continue;
        if (words.has(text) || /^(?:[(:"'?]|[A-Z]\w*$|[+-]?\d+(?:\.\d+)?$|[a-z]\w*\()/.test(text)) paint(code);
    }

    for (const pre of document.querySelectorAll('pre, .code-block')) {
        if (pre.matches('#wireLog,#stackLog,#vmTrace,#proof')) continue;
        paint(pre);
        // Interactive examples replace their text when the reader changes a setting.
        if (pre.matches('#code,#globalCode,#localCode,#tool-list,#fpFacts,#supportFacts')) {
            const observe = () => observer.observe(pre, {childList: true});
            const observer = new MutationObserver(() => {
                observer.disconnect();
                paint(pre);
                observe();
            });
            observe();
        }
    }
})();
