// Apply both choices before the first paint, including when storage is unavailable.
(function () {
  var root = document.documentElement;
  root.dataset.design = 'classic';
  var design, mode;
  try {
    design = localStorage.getItem('bls-design');
    if (['blue-lane', 'league-sheet', 'clubhouse', 'scoreboard', 'cardinal', 'burnt-orange'].includes(design)) {
      root.dataset.design = design;
    }
    mode = localStorage.getItem(root.dataset.design === 'classic' ? 'bls-theme' : 'bls-theme.' + design);
  } catch (_) { /* Use the device preference. */ }
  if (mode !== 'light' && mode !== 'dark') {
    mode = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  root.dataset.bsTheme = mode;
  root.style.colorScheme = mode;

  // Icons follow the device even when a visitor overrides the page theme.
  var device = window.matchMedia('(prefers-color-scheme: dark)');
  var icons = document.querySelectorAll('link[rel="apple-touch-icon"], link[rel="icon"][type="image/png"], link[rel="manifest"]');
  function updateIcons() {
    icons.forEach(function (icon) {
      icon.href = icon.href.replace(/boom-board-(dark-)?/, device.matches ? 'boom-board-dark-' : 'boom-board-')
        .replace(/site(-light)?\.webmanifest$/, device.matches ? 'site.webmanifest' : 'site-light.webmanifest');
    });
  }
  updateIcons();
  device.addEventListener('change', updateIcons);
})();
