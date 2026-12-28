(() => {
    const ru = document.documentElement.lang === 'ru'
    const guess = document.getElementById('guess')
    const feedback = document.getElementById('feedback')
    guess.addEventListener('click', event => {
        const button = event.target.closest('button')
        if (!button) return
        const n = Number(button.dataset.i)
        for (const item of guess.querySelectorAll('button')) {
            item.setAttribute('aria-pressed', String(button === item))
        }
        if (n === 2) {
            feedback.textContent = ru ? 'Верно! 2 − 1 = 1. Справа от первого дома стоит второй.' : 'Correct! 2 − 1 = 1. House 2 is immediately right of house 1.'
        } else if (n === 1) {
            feedback.textContent = ru ? 'Сдвиг равен нулю. Вы выбрали дом самого норвежца.' : 'The offset is zero. This is the Norwegian’s own house.'
        } else {
            feedback.textContent = ru ? 'Сдвиг равен ' + (n - 1) + '. Для соседства нужен один шаг.' : 'The offset is ' + (n - 1) + '. Neighbors are one step apart.'
        }
    })
    const pos = document.getElementById('pos')
    const distance = document.getElementById('distance')
    const track = document.getElementById('track')
    function update() {
        const i = Number(pos.value)
        const offsets = distance.value.match(/-?\d+/g).map(Number)
        const pairs = []
        for (const cell of track.children) {
            const j = Number(cell.textContent)
            cell.classList.toggle('start', j === i)
            cell.classList.toggle('allowed', offsets.includes(j - i))
            if (offsets.includes(j - i)) pairs.push('(' + i + ', ' + j + ')')
        }
        document.getElementById('pairs').textContent = pairs.length
            ? (ru ? 'Допустимые пары (i, j) — ' : 'Allowed pairs (i, j) — ') + pairs.join('  ·  ')
            : (ru ? 'Подходящих позиций нет. Вы вышли за край ряда.' : 'No positions fit. The offset goes past the edge.')
    }
    pos.addEventListener('change', update)
    distance.addEventListener('change', update)
    update()
    const menu = document.querySelector('.glue-site-sections')
    document.addEventListener('click', event => {
        if (!event.target.closest('.glue-site-sections summary')) menu.open = false
    })
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && menu.open) {
            menu.open = false
            menu.querySelector('summary').focus()
        }
    })
    const links = Array.from(document.querySelectorAll('.toc a'))
    const sections = links.map(a => document.getElementById(a.hash.slice(1)))
    function highlight() {
        const index = Math.max(0, sections.findLastIndex(section => section.getBoundingClientRect().top <= 182))
        links.forEach((link, i) => {
            if (index === i) link.setAttribute('aria-current', 'location')
            else link.removeAttribute('aria-current')
        })
    }
    window.addEventListener('scroll', highlight, {passive: true})
    highlight()
})()

;(() => {
    const form = document.getElementById('guesses')
    const ru = document.documentElement.lang === 'ru'
    const message = form.querySelector('[aria-live]')
    const [water, zebra] = form.querySelectorAll('select')
    form.addEventListener('change', () => { message.textContent = '' })
    form.addEventListener('submit', event => {
        event.preventDefault()
        const correct = Number(water.value === '3') + Number(zebra.value === '4')
        const responses = ru
            ? ['Проверьте оба ответа. Начните с соседства синего дома и норвежца.', 'Один ответ верный. Сверьте обе строки с подсказками о напитках и питомцах.', 'Оба ответа верны! В разделе 10 можно проверить все пять домов.']
            : ['Check both answers. Start with the Norwegian and the blue house.', 'One answer is correct. Check the drink and pet clues again.', 'Both answers are correct! Check the five houses in section 10.']
        message.textContent = responses[correct]
    })
})()
