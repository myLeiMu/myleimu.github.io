(() => {
  'use strict'
  const { endpoint, website, site } = document.currentScript.dataset
  const map = { site_uv: 'umami-site-uv', site_pv: 'umami-site-pv', page_pv: 'umamiPV' }
  const timeout = ms => {
    const controller = new AbortController()
    setTimeout(() => controller.abort(), ms)
    return controller.signal
  }
  let previous = '', sequence = 0
  const referrer = () => {
    try { return new URL(document.referrer).origin } catch { return '' }
  }
  async function visit () {
    const path = location.pathname
    const nodes = Object.entries(map).map(([key, id]) => [key, document.getElementById(id)]).filter(([, node]) => node)
    const current = ++sequence
    const live = endpoint && website && location.origin === new URL(site).origin
    const paint = (result, cached = false) => {
      if (current !== sequence) return
      for (const [key, node] of nodes) {
        const n = result?.[key]
        node.textContent = Number.isSafeInteger(n) && n >= 0 ? n.toLocaleString('zh-CN') : '—'
        node.title = cached ? '上次成功读取的统计' : !live ? '仅正式站统计' : node.textContent === '—' ? '统计暂不可用' : 'Umami 统计，约一分钟更新'
      }
    }
    if (!live) return paint()
    paint()
    // One event per navigation. Never send query strings, hashes or full referrers.
    if (previous !== path) {
      const from = previous ? location.origin : referrer()
      previous = path
      if (typeof fetch !== 'function' || typeof AbortController !== 'function') return
      await fetch(endpoint + '/collect', {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        signal: timeout(4000),
        body: JSON.stringify({ website, path, title: document.title, referrer: from,
          screen: screen.width + 'x' + screen.height, language: navigator.language })
      }).catch(() => {})
    }
    if (!nodes.length || current !== sequence) return
    const article = nodes.some(([key]) => key === 'page_pv') ? path : ''
    const cacheKey = 'rem-counts:' + website + ':' + article
    let fallback
    try {
      const item = JSON.parse(localStorage.getItem(cacheKey))
      if (item?.at > Date.now() - 86400000) fallback = item.data
    } catch {}
    paint(fallback, !!fallback)
    try {
      const response = await fetch(endpoint + '/counts' + (article ? '?path=' + encodeURIComponent(path) : ''), {
        credentials: 'omit', referrerPolicy: 'no-referrer', signal: timeout(6000)
      })
      if (!response.ok) return
      const result = await response.json()
      if (!nodes.every(([key]) => Number.isSafeInteger(result?.[key]) && result[key] >= 0)) return
      paint(result)
      localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data: result }))
    } catch { /* Preserve the last good reading during a network failure. */ }
  }
  document.addEventListener('pjax:complete', visit)
  visit()
})()
