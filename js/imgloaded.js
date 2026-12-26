// 首页头图加载优化
/**
 * @description 实现medium的渐进加载背景的效果
 */
class ProgressiveLoad {
    constructor(smallSrc, largeSrc) {
      this.smallSrc = smallSrc;
      this.largeSrc = largeSrc;
      this.initTpl();
    }

    /**
     * @description 生成ui模板
     */
    initTpl() {
      this.container = document.createElement('div');
      this.smallStage = document.createElement('div');
      this.largeStage = document.createElement('div');
      this.smallImg = new Image();
      this.largeImg = new Image();
      this.container.className = 'pl-container';
      this.smallStage.className = 'pl-img pl-blur';
      this.largeStage.className = 'pl-img';
      this.container.appendChild(this.smallStage);
      this.container.appendChild(this.largeStage);
      this.smallImg.onload = this._onSmallLoaded.bind(this);
      this.largeImg.onload = this._onLargeLoaded.bind(this);
    }

    /**
     * @description 加载背景
     */
    progressiveLoad() {
      this.smallImg.src = this.smallSrc;
      this.largeImg.src = this.largeSrc;
    }

    /**
     * @description 大图加载完成
     */
    _onLargeLoaded() {
      this.largeStage.classList.add('pl-visible');
      this.largeStage.style.backgroundImage = `url('${this.largeSrc}')`;
    }

    /**
     * @description 小图加载完成
     */
    _onSmallLoaded() {
      this.smallStage.classList.add('pl-visible');
      this.smallStage.style.backgroundImage = `url('${this.smallSrc}')`;
    }
  }
  
// Leave a successfully decoded scene visible while the next one is loading.
if (document.documentElement.dataset.edition) {
  const root = document.documentElement
  const mobile = matchMedia('(max-width: 767px)')
  const {hero, day} = window.BLOG_CONFIG.images
  const cache = new Map()
  function prepare(mode) {
    const light = mode === 'light' && day
    const large = light || (mobile.matches && hero.mobile_large) || hero.large
    const small = !light && hero.progressive && ((mobile.matches && hero.mobile_small) || hero.small)
    if (!large) return
    if (cache.has(large)) return cache.get(large)
    const loader = new ProgressiveLoad(small, large)
    if (!hero.progressive) loader.container.classList.add('swapped')
    const state = {loader, ready:false}
    cache.set(large, state)
    state.prepared = new Promise(resolve => {
      let remaining = small && small !== large ? 2 : 1
      function loaded() { state.ready = true; resolve(true) }
      function failed() {
        if (!--remaining && !state.ready) { cache.delete(large); resolve(false) }
      }
      function request(img, url) {
        img.addEventListener('load', loaded)
        img.onerror = failed
        img.fetchPriority = 'high'
        img.src = url
      }
      if (remaining === 2) request(loader.smallImg, small)
      request(loader.largeImg, large)
    })
    return state
  }
  function sync() {
    const mast = document.querySelector('#page-header.full_page')
    const stage = mast?.querySelector('.journal-scene')
    if (!stage || !hero.large) return
    const mode = root.dataset.theme === 'dark' ? 'dark' : 'light'
    const next = prepare(mode)
    function mount(state) {
      if (root.dataset.theme !== mode || !mast.isConnected || !state) return
      const container = state.loader.container
      if (stage.firstChild && stage.firstChild !== container) container.classList.add('swapped')
      if (stage.firstChild !== container) stage.replaceChildren(container)
      mast.dataset.sky = mode
      document.dispatchEvent(new Event('sky:change'))
    }
    if (!stage.firstChild || next.ready) mount(next)
    next.prepared.then(ok => {
      if (!mast.isConnected || mode !== root.dataset.theme) return
      if (ok) {
        if (stage.firstChild !== next.loader.container && next === prepare(mode)) mount(next)
      } else if (stage.firstChild === next.loader.container) {
        const fallback = prepare(mode === 'light' ? 'dark' : 'light')
        fallback?.prepared.then(ready => { if (ready && stage.firstChild === next.loader.container) mount(fallback) })
      }
    })
  }
  window.prepareJournalSky = mode => document.querySelector('#page-header.full_page') && prepare(mode)
  new MutationObserver(sync).observe(root, {attributes:true, attributeFilter:['data-theme']})
  mobile.addEventListener('change', sync)
  document.addEventListener('pjax:complete', sync)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync, {once:true})
  else sync()
} else {
  const executeLoad = (config, target) => {
    if (target.querySelector('.pl-container')) return;
    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    const loader = new ProgressiveLoad(
      isMobile ? config.mobileSmallSrc : config.smallSrc,
      isMobile ? config.mobileLargeSrc : config.largeSrc
    );
    // 和背景图颜色保持一致，防止高斯模糊后差异较大
    const stage = target.querySelector('.journal-scene') || target;
    stage.prepend(loader.container);
    loader.progressiveLoad();
  };
  
  const heroSettings = window.BLOG_CONFIG.images.hero;
  const config = {
    smallSrc: heroSettings.small || heroSettings.large,
    largeSrc: heroSettings.large,
    mobileSmallSrc: heroSettings.mobile_small || heroSettings.small || heroSettings.large,
    mobileLargeSrc: heroSettings.mobile_large || heroSettings.large
  };

  function initProgressiveLoad(config) {
    const target = document.getElementById('page-header');
    if (heroSettings.progressive && heroSettings.large && target && target.classList.contains('full_page')) {
      executeLoad(config, target);
    }
  }
  
  function onPJAXComplete(config) {
    const target = document.getElementById('page-header');
    if (target && target.classList.contains('full_page')) {
      initProgressiveLoad(config);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initProgressiveLoad(config), { once: true });
  } else {
    initProgressiveLoad(config);
  }
  
  document.addEventListener("pjax:complete", function() {
    onPJAXComplete(config);
  });
}
