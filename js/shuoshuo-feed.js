(() => {
  const root = document.querySelector('.public-shuoshuo')
  if (!root || root.dataset.feedReady) return
  root.dataset.feedReady = 'true'

  const cards = [...root.querySelectorAll('article.shuoshuo-item')]
  const month = root.querySelector('.diary-month select')
  const total = root.querySelector('.diary-total')
  const year = root.querySelector('.diary-tools .shuoshuo-year')
  const count = root.querySelector('.shuoshuo-count')
  const batch = Number(root.dataset.batch)
  const preload = Number(root.dataset.preload)
  let matches = cards
  let shown = 0

  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(entries => {
      if (!root.isConnected) return observer.disconnect()
      if (entries.some(entry => entry.isIntersecting)) showThrough(shown + batch)
    }, {rootMargin: '0px 0px ' + preload + 'px 0px'})
    : null

  function showThrough (limit) {
    observer?.disconnect()
    const end = observer ? Math.min(limit, matches.length) : matches.length
    while (shown < end) matches[shown++].hidden = false
    count.textContent = '已显示 ' + shown + ' / ' + matches.length + ' 条'
    // Recheck after layout, even when a short batch still fits on screen.
    if (shown < matches.length) observer.observe(count)
  }

  function render (limit = batch) {
    matches = month?.value ? cards.filter(card => card.dataset.month === month.value) : cards
    for (const card of cards) card.hidden = true
    shown = 0
    if (year) year.textContent = matches[0].dataset.month.slice(0, 4)
    total.textContent = matches.length + ' 条说说'
    showThrough(limit)
  }

  function filter () {
    render()
    // A hidden entry should no longer be the destination when the page is reloaded.
    const url = new URL(location.href)
    if (url.hash.startsWith('#memo-') || url.searchParams.has('memo')) {
      url.hash = ''
      url.searchParams.delete('memo')
      history.replaceState(history.state, '', url)
    }
  }

  function reveal (id) {
    const index = cards.findIndex(card => card.id === id)
    if (index < 0) return
    const card = cards[index]
    if (card.hidden) {
      if (month) month.value = ''
      render(Math.ceil((index + 1) / batch) * batch)
    }
    card.scrollIntoView({block: 'start'})
  }

  month?.addEventListener('change', filter)
  if (month) month.closest('.diary-month').hidden = false
  render()
  const memo = new URLSearchParams(location.search).get('memo')
  reveal(memo ? 'memo-' + memo : location.hash.slice(1))
  function navigate () {
    reveal(location.hash.slice(1))
  }
  window.addEventListener('hashchange', navigate)
  document.addEventListener('pjax:send', () => {
    observer?.disconnect()
    window.removeEventListener('hashchange', navigate)
  }, {once: true})
})()
