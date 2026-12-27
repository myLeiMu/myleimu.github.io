(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const find = selector => document.querySelector(selector)
  const all = selector => Array.from(document.querySelectorAll(selector))
  const key = 'journal.reading'
  const lastRead = () => {
    try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
  }

  function mountShelf(track) {
    const covers = all('.sleeve')
    const hover = track.dataset.hover !== 'false'
    const captionMs = Number(track.dataset.captionMs)
    const captions = all('.selection')
    const ticker = find('.browse .ticker')
    const narrow = matchMedia('(max-width:840px)')
    // The server renders the first caption for first paint and no-script readers.
    // Reconcile it before restoring another selection from a history entry.
    let current = -1
    covers.forEach((cover, i) => {
      cover.classList.remove('active')
      captions[i].hidden = true
    })
    function select(index, move = false) {
      const next = covers[index]
      if (!next) return
      const prev = current
      if (prev === index && !move) return
      if (current !== index) {
        if (prev >= 0) {
          covers[prev].classList.remove('active')
          captions[prev].hidden = true
        }
        current = index
        next.classList.add('active')
        captions[index].hidden = false
        ticker?.style.setProperty('--filled', (index + 1) / covers.length * 100 + '%')
        if (prev >= 0 && captionMs > 0 && !reduced.matches) {
          captions[index].animate?.([{opacity:.45, translate:'0 6px'}, {opacity:1, translate:'none'}], {duration:captionMs})
        }
      }
      if (!move) return
      const gap = parseFloat(getComputedStyle(track).columnGap)
      if (narrow.matches) {
        track.scrollTo({left:index * (next.offsetWidth + gap), behavior:reduced.matches || prev < 0 ? 'instant' : 'smooth'})
      } else if (covers.length > 6) {
        const step = (track.clientWidth - gap * 5) / 10 + gap
        track.scrollLeft = Math.min(step * index, Math.max(track.scrollLeft, (index - 5) * step))
      }
    }
    function turn(dir, focus) {
      const index = (current + dir + covers.length) % covers.length
      select(index, true)
      if (focus) covers[index].focus({preventScroll:true})
    }
    covers.forEach((cover, index) => {
      cover.onpointermove = e => {
        if (hover && current !== index && e.pointerType === 'mouse' && !narrow.matches) select(index, true)
      }
      cover.onfocus = () => { if (cover.matches(':focus-visible')) select(index, true) }
      cover.onclick = e => {
        if (current !== index && e.detail && (narrow.matches || matchMedia('(hover:none)').matches)) {
          e.preventDefault()
          select(index, true)
        }
      }
    })
    all('[data-browse]').forEach(btn => { btn.onclick = () => turn(Number(btn.dataset.browse)) })
    find('.shelf').onkeydown = e => {
      if (!['ArrowLeft','ArrowRight'].includes(e.key)) return
      e.preventDefault()
      turn(e.key === 'ArrowRight' ? 1 : -1, covers.includes(e.target))
    }
    track.onscroll = () => {
      if (!narrow.matches) return
      const width = covers[0].offsetWidth + parseFloat(getComputedStyle(track).columnGap)
      select(Math.round(track.scrollLeft / width))
    }
    let previousWidth = track.clientWidth
    const resize = new ResizeObserver(() => {
      if (track.clientWidth === previousWidth) return
      previousWidth = track.clientWidth
      select(current, true)
    })
    resize.observe(track)
    select(Math.max(0, covers.findIndex(a => a.pathname === history.state?.journalPost)), true)
    return () => resize.disconnect()
  }

  function setupReader(article) {
    const title = find('#post-info .post-title')
    function enhanceTools() {
      const controls = {expand:'折叠或展开代码', 'copy-button':'复制代码', 'fullpage-button':'切换全屏代码'}
      for (const [name, label] of Object.entries(controls)) {
        article.querySelectorAll('.highlight-tools .' + name).forEach(button => {
          button.tabIndex = 0
          button.setAttribute('role', 'button')
          button.setAttribute('aria-label', label)
          button.onkeydown = e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); button.click() }
          }
        })
      }
    }
    if (document.readyState === 'complete') enhanceTools()
    else window.addEventListener('DOMContentLoaded', enhanceTools, {once:true})
    if (!title) return
    function save() {
      const {top, bottom} = article.getBoundingClientRect()
      if (top > -20) return
      try {
        if (bottom <= innerHeight + 40) {
          if (lastRead()?.path === location.pathname) localStorage.removeItem(key)
        } else {
          const percent = Math.round(-100 * top / (bottom - top - innerHeight))
          localStorage.setItem(key, JSON.stringify({path:location.pathname, title:title.textContent.trim(), y:scrollY, percent}))
        }
      } catch {}
    }
    const saved = lastRead()
    if (location.hash === '#continue-reading' && saved?.path === location.pathname) {
      const restore = () => window.scrollTo({top:saved.y,behavior:'instant'})
      if (document.readyState === 'complete') restore()
      else window.addEventListener('load', restore, {once:true})
    }
    window.addEventListener('pagehide', save)
    document.addEventListener('pjax:send', save, {once:true})
    return () => window.removeEventListener('pagehide', save)
  }

  function showResume() {
    const link = find('.journal-resume')
    if (!link) return
    const saved = lastRead()
    const post = all('.sleeve').find(a => a.origin === location.origin && a.pathname === saved?.path)
    link.hidden = !post
    if (post) {
      link.href = post.pathname + '#continue-reading'
      link.textContent = '继续阅读 · ' + saved.percent + '%　' + post.getAttribute('aria-label') + ' ↗'
    }
  }

  function syncYear() {
    const years = find('.edition-years')
    if (!years) return
    const {since, zone} = years.parentElement.dataset
    const current = new Intl.DateTimeFormat('en', {year:'numeric', timeZone:zone || 'Asia/Shanghai'}).format(new Date())
    years.textContent = +since && +since < +current ? since + '-' + current : current
  }

  document.addEventListener('click', e => {
    const post = e.target.closest('.sleeve,.selection,.archive-list .article-sort-item-title,.archive-type,.archive-description')
    if (post && !e.defaultPrevented) history.replaceState({...history.state, journalPost:post.pathname}, '')
  })

  // The post footer has a second photo. Use it only for navigation to that article.
  function matchNextCover(event, other) {
    const photo = find('.edition-next a:has(img)')
    if (!event.viewTransition || !photo || !other?.url) return
    const rect = photo.getBoundingClientRect()
    if (photo.pathname !== new URL(other.url).pathname || rect.bottom <= 0 || rect.top >= innerHeight) return
    const root = document.documentElement
    root.setAttribute('data-next-cover', '')
    const clear = () => root.removeAttribute('data-next-cover')
    event.viewTransition.finished.then(clear, clear)
  }
  window.addEventListener('pageswap', e => matchNextCover(e, e.activation?.entry))
  window.addEventListener('pagereveal', e => {
    document.documentElement.removeAttribute('data-next-cover')
    matchNextCover(e, window.navigation?.activation?.from)
  })

  function mountNavigation(article) {
    const bar = find('#edition-bar')
    const hero = find('#page-header.full_page')
    const menu = find('#edition-sections')
    const panel = find('#card-toc')
    const button = find('#mobile-toc-button')
    const meters = all('.edition-progress')
    const percent = panel?.querySelector('.toc-percentage')
    const contents = panel?.querySelector('.toc-content')
    const links = Array.from(contents?.querySelectorAll('a[href^="#"]') || [])
    const sections = links.map(link => {
      try { return document.getElementById(decodeURIComponent(link.hash.slice(1))) }
      catch { return document.getElementById(link.hash.slice(1)) }
    })
    const controller = new AbortController()
    const on = (el, name, fn) => el?.addEventListener(name, fn, {passive:true,signal:controller.signal})
    for (const opener of all('[data-sections]')) opener.onclick = () => menu.showModal()
    menu.onclick = e => {
      if (e.target.closest('a')) menu.close()
      if (e.target !== menu) return
      const box = menu.getBoundingClientRect()
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) menu.close()
    }
    const readmode = find('.edition-readmode')
    if (readmode) readmode.onclick = () => { menu.close(); find('#readmode')?.click() }
    const up = find('[data-top]')
    if (up) up.onclick = () => window.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'})

    function toggleContents(open) {
      panel.classList.toggle('open', open)
      panel.inert = !open && innerWidth <= 900
      button.setAttribute('aria-expanded', String(open))
      if (open) contents.querySelector('.active')?.focus({preventScroll:true})
    }
    if (button && panel) {
      button.onclick = () => toggleContents(!panel.classList.contains('open'))
      panel.onclick = e => {
        if (e.target.closest('a') && innerWidth <= 900) toggleContents(false)
      }
    }
    let current = -1
    let raf = 0
    function update() {
      raf = 0
      // The edge of the cover is the only switch point, in both scroll directions.
      bar.classList.toggle('over-hero', !!hero && hero.getBoundingClientRect().bottom > bar.offsetHeight)
      if (!article || !meters.length) return
      const end = article.getBoundingClientRect().bottom + scrollY
      const pct = Math.round(100 * Math.min(1, Math.max(0,scrollY / Math.max(1,end - innerHeight + 36))))
      for (const meter of meters) {
        meter.hidden = pct === 0
        meter.style.width = pct + '%'
      }
      if (!contents) return
      percent.textContent = pct + '%'
      let index = 0
      for (let i = 0; i < sections.length; i++) {
        if (sections[i]?.getBoundingClientRect().top <= bar.offsetHeight + 56) index = i
      }
      if (!links[index] || index === current) return
      links[current]?.classList.remove('active')
      links[current]?.removeAttribute('aria-current')
      current = index
      const active = links[index]
      active.setAttribute('aria-current','location')
      active.classList.add('active')
      const offset = active.getBoundingClientRect().top - contents.getBoundingClientRect().top
      if (offset < 0 || offset + active.offsetHeight > contents.clientHeight) contents.scrollTop += offset - 80
    }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update) }
    if (hero || article) {
      on(window,'scroll',schedule)
      on(window,'resize',schedule)
      on(window,'pageshow',schedule)
      on(window,'load',schedule)
    }
    const observer = new ResizeObserver(schedule)
    if (article) observer.observe(article)
    if (hero) observer.observe(hero)
    update()
    document.addEventListener('pjax:send', () => {
      controller.abort()
      observer.disconnect()
      cancelAnimationFrame(raf)
    }, {once:true})
  }

  function init() {
    const track = find('.shelfTrack')
    const article = find('#post .post-content')
    mountNavigation(article)
    const dispose = track ? mountShelf(track) : article ? setupReader(article) : null
    if (dispose) document.addEventListener('pjax:send', dispose, {once:true})
    const toggle = find('#edition-theme')
    if (toggle) toggle.onclick = () => find('#darkmode')?.click()
    syncYear()
    showResume()
  }
  init()
  document.addEventListener('pjax:complete', init)
  window.addEventListener('pageshow', () => { syncYear(); showResume() })
  setInterval(syncYear, 60000)
})()
