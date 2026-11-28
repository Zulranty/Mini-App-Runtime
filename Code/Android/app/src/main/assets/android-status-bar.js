(() => {
  const bridge = window.MiniAppsStatusBar;
  if (!bridge) return;

  const darkScheme = matchMedia('(prefers-color-scheme: dark)');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const pixel = canvas.getContext('2d', { willReadFrequently: true });
  if (!pixel) return;

  let previousColor;
  let framePending = false;

  function paint(color) {
    pixel.fillStyle = 'transparent';
    pixel.fillStyle = color;
    pixel.fillRect(0, 0, 1, 1);
  }

  function reportColor() {
    framePending = false;
    const root = document.documentElement;
    if (!root) return;
    const rootStyle = getComputedStyle(root);
    const schemes = rootStyle.colorScheme.split(/\s+/);
    const darkCanvas = schemes.includes('dark') && (!schemes.includes('light') || darkScheme.matches);
    paint(darkCanvas ? '#121212' : '#ffffff');
    paint(rootStyle.backgroundColor);
    if (document.body) paint(getComputedStyle(document.body).backgroundColor);
    for (const meta of document.querySelectorAll('meta[name="theme-color" i]')) {
      if ((!meta.media || matchMedia(meta.media).matches) && CSS.supports('color', meta.content)) {
        paint(meta.content);
        break;
      }
    }
    const color = Array.from(pixel.getImageData(0, 0, 1, 1).data.slice(0, 3),
      channel => channel.toString(16).padStart(2, '0')).join('');
    if (color !== previousColor) {
      previousColor = color;
      bridge.postMessage(color);
    }
  }

  function schedule() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(reportColor);
  }

  function observeTheme() {
    const observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, { attributes: true });
    if (document.head) {
      observer.observe(document.head, { attributes: true, childList: true, subtree: true, characterData: true });
    }
    if (document.body) observer.observe(document.body, { attributes: true });
    schedule();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observeTheme, { once: true });
  else observeTheme();
  window.addEventListener('load', schedule, { once: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  document.addEventListener('transitionend', event => {
    if (event.target === document.documentElement || event.target === document.body) schedule();
  });
  darkScheme.addEventListener('change', schedule);
})();
