(() => {
  const config = document.getElementById('theme-transition-config');
  if (!config || window.blogThemeTransition) return;
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pictureMode = config.dataset.mode === 'picture';
  const seconds = Number(config.dataset.duration);
  const duration = Number.isFinite(seconds) && seconds >= .6 && seconds <= 5 ? seconds : 3;
  if (config.dataset.mode === 'sky') {
    let switching = false
    window.blogThemeTransition = change => {
      if (switching) return
      if (config.dataset.enabled !== 'true' || reduced.matches || document.hidden || !root.animate) return change()
      switching = true
      let applied = false
      const apply = () => {
        if (!applied) { applied = true; change() }
      }
      passThroughSky(root.dataset.theme !== 'dark', apply).catch(apply).finally(() => { switching = false })
    }
    return
  }
function skyArtwork(night){
 const disc=night?'<path class="disk" d="M128 80a41 41 0 1 0 35 60A41 41 0 0 1 128 80Z"/>':'<circle class="disk" cx="120" cy="120" r="32"/>'
 const rays=night?'':Array.from({length:12},(_,i)=>'<path d="M120 73v-9" stroke="#e79746" stroke-linecap="round" stroke-width="2" transform="rotate('+30*i+' 120 120)"/>').join('')
 const points=[[48,94,6],[197,134,4],[165,49,4],[74,194,3],[170,180,5],[85,69,2.5],[188,78,2],[41,153,2],[149,97,night?5:0]]
 const glints=points.map(([x,y,r])=>'<path fill="currentColor" transform="translate('+x+' '+y+') scale('+r+')" d="M0 -1Q.07 -.08 1 0Q.07 .08 0 1Q-.07 .08 -1 0Q-.07 -.08 0 -1Z"/>').join('')
 return '<svg class="orbit" aria-hidden="true" viewBox="0 0 240 240"><circle class="trace" cx="120" cy="120" r="88"/><ellipse class="trace" cx="120" cy="120" rx="112" ry="47" transform="rotate(-30 120 120)"/><g class="glints">'+glints+rays+'</g>'+disc+'</svg>'
}
async function passThroughSky(night,apply){
 const curtain=document.createElement('div')
 curtain.className='daybreak '+(night?'toDark':'toLight')
 curtain.setAttribute('aria-hidden','true')
 curtain.innerHTML=skyArtwork(night)
 const full='ellipse(155% 145% at 50% '+(night?'0%':'100%')+')'
 const shut='ellipse(110% 0% at 50% '+(night?'0%':'100%')+')'
 const open='ellipse(110% 0% at 50% '+(night?'100%':'0%')+')'
 const end='ellipse(155% 145% at 50% '+(night?'100%':'0%')+')'
 const cover=window.prepareJournalSky?.(night ? 'dark' : 'light')
 document.body.append(curtain)
 const motion=(el,frames,ms,ease)=>el.animate(frames,{duration:ms * duration / 1.1,easing:ease,fill:'both'})
 try{
  motion(curtain.querySelector('.glints'),[{transform:'rotate(-14deg)'},{transform:'rotate(30deg)'}],1400,'ease-in-out')
  const art=curtain.querySelector('.orbit')
  motion(art,[{opacity:0,transform:'translateY('+(night?'-34':'34')+'px) scale(.74)'},{opacity:1,transform:'none'}],480,'cubic-bezier(.2,.7,.25,1)')
  await motion(curtain,[{clipPath:shut},{clipPath:full}],410,'cubic-bezier(.55,0,.25,1)').finished
  if(cover&&!cover.ready)await Promise.race([cover.prepared,new Promise(ok=>setTimeout(ok,340))])
  apply()
  await new Promise(ok=>setTimeout(ok,180 * duration / 1.1))
  motion(art,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY('+(night?'24':'-24')+'px) scale(1.15)'}],330,'ease-in')
  await motion(curtain,[{clipPath:end},{clipPath:open}],515,'cubic-bezier(.65,0,.16,1)').finished
 }finally{
  curtain.remove()
 }
}
  let gifUrl;
  try {
    gifUrl = new URL(config.dataset.gif || '', location.href);
    if (!config.dataset.gif || gifUrl.username || gifUrl.password ||
      (gifUrl.protocol !== 'https:' && gifUrl.origin !== location.origin)) return;
  } catch { return; }
  const supported = () => config.dataset.enabled === 'true' && !reduced.matches &&
    typeof document.startViewTransition === 'function' && CSS.supports('mask-image', 'url("")');
  let mask = '', loading = null, busy = false, active = null, gifImage = null;
  // Fetch with CORS before using an image as a CSS mask. A displayable <img>
  // alone does not prove that an external host allows mask usage.
  function preload() {
    if (!supported() || loading || mask) return;
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 10000);
    loading = (async () => {
      let objectUrl = '';
      try {
        const response = await fetch(gifUrl.href, { mode: 'cors', credentials: 'omit', signal: abort.signal });
        if (!response.ok) throw new Error('GIF unavailable');
        const blob = await response.blob();
        if (blob.type !== 'image/gif') throw new Error('Expected a GIF');
        objectUrl = URL.createObjectURL(blob);
        const image = document.createElement('img');
        image.src = objectUrl;
        await image.decode();
        gifImage = image;
        mask = objectUrl;
        root.style.setProperty('--theme-gif-mask', `url("${mask}")`);
      } catch {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      } finally { clearTimeout(timeout); loading = null; }
    })();
  }
  window.blogThemeTransition = changeTheme => {
    if (busy) return;
    if (!supported() || !mask || document.hidden) {
      preload();
      changeTheme();
      return;
    }
    busy = true;
    let applied = false;
    const applyOnce = () => {
      if (applied) return;
      applied = true;
      changeTheme();
      if (pictureMode && gifImage) {
        gifImage.id = 'theme-gif-character';
        gifImage.alt = '';
        gifImage.setAttribute('aria-hidden', 'true');
        document.body.appendChild(gifImage);
      }
    };
    const clean = () => {
      if (pictureMode) gifImage?.remove();
      root.classList.remove('theme-gif-transition', 'theme-gif-picture');
      busy = false; active = null;
    };
    if (!pictureMode && gifImage) {
      // Fit the complete GIF, including portrait assets, inside the viewport.
      // Recalculate on each click so rotating a phone keeps the same margins.
      const ratio = gifImage.naturalWidth / gifImage.naturalHeight || 1;
      const width = Math.min(240, innerWidth * .55, Math.min(320, innerHeight * .55) * ratio);
      root.style.setProperty('--theme-gif-start-width', `${width}px`);
    }
    if (pictureMode && gifImage) {
      const ratio = gifImage.naturalWidth / gifImage.naturalHeight || 16 / 9;
      const width = Math.min(innerWidth * .8, 420, innerHeight * .5 * ratio);
      root.style.setProperty('--theme-gif-width', `${width}px`);
      root.style.setProperty('--theme-gif-height', `${width / ratio}px`);
      root.classList.add('theme-gif-picture');
    }
    root.style.setProperty('--theme-gif-duration', `${duration}s`);
    root.classList.add('theme-gif-transition');
    try {
      active = document.startViewTransition(applyOnce);
      active.ready.catch(() => {});
      active.finished.then(clean, () => { applyOnce(); clean(); });
    } catch { applyOnce(); clean(); }
  };
  reduced.addEventListener('change', () => {
    if (reduced.matches) active?.skipTransition();
    else preload();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) active?.skipTransition(); });
  preload();
})();
