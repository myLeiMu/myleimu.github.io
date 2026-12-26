(() => {
  // Keep Butterfly's original Busuanzi script as the only automatic counter.
  const keys = ['site_uv', 'site_pv', 'page_pv'];
  const prefix = 'remblog:visits:';
  const timeout = 8000;
  const maxAge = 24 * 60 * 60 * 1000;
  let dispose;

  function init() {
    if (dispose) dispose();
    const script = document.querySelector('script[data-visit-source]');
    if (!script) return;
    const items = keys.map(key => ({
      node: document.getElementById('busuanzi_value_' + key),
      storage: prefix + key + (key === 'page_pv' ? ':' + location.pathname : '')
    })).filter(item => item.node);
    if (!items.length) return;

    let timer, retryScript;
    const pending = new Set(items);
    const observer = new MutationObserver(collect);
    function collect() {
      for (const item of pending) {
        const text = item.node.textContent.trim();
        if (!/^\d+$/.test(text)) continue;
        pending.delete(item);
        try {
          localStorage.setItem(item.storage, JSON.stringify({ text, time: Date.now() }));
        } catch { /* Storage is optional. */ }
      }
      if (!pending.size) {
        clearTimeout(timer);
        observer.disconnect();
      }
    }

    function fallback() {
      clearTimeout(timer);
      collect();
      for (const { node, storage } of pending) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = '重试';
        button.title = '不蒜子暂时无法返回数据，点击重新获取';
        button.style.cssText = 'font:inherit;color:inherit;padding:0 3px;cursor:pointer;text-decoration:underline;text-underline-offset:3px;background:none;border:0';
        try {
          const cached = JSON.parse(localStorage.getItem(storage)) || {};
          const age = Date.now() - cached.time;
          if (age >= 0 && age < maxAge && /^\d+$/.test(cached.text)) {
            button.textContent = cached.text + '（上次）';
            button.title = '上次获取于 ' + new Date(cached.time).toLocaleString() + '，点击重试';
          }
        } catch { /* No readable cache. */ }
        button.addEventListener('click', retry);
        node.replaceChildren(button);
      }
      // A slow response may still replace the button with the real number.
    }

    function retry() {
      for (const { node } of pending) node.textContent = '加载中…';
      clearTimeout(timer);
      timer = setTimeout(fallback, timeout);
      retryScript?.remove();
      retryScript = document.createElement('script');
      retryScript.async = true;
      retryScript.src = script.src;
      retryScript.onerror = fallback;
      document.head.appendChild(retryScript);
    }

    for (const { node } of items) observer.observe(node, { childList: true, subtree: true, characterData: true });
    timer = setTimeout(fallback, timeout);
    script.addEventListener('error', fallback);
    collect();
    dispose = () => {
      clearTimeout(timer);
      observer.disconnect();
      script.removeEventListener('error', fallback);
      if (retryScript) {
        retryScript.onerror = null;
        retryScript.remove();
      }
    };
  }

  init();
  document.addEventListener('pjax:send', () => dispose?.());
  document.addEventListener('pjax:complete', init);
})();
