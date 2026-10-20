(() => {
  const root = document.documentElement;
  const button = document.querySelector('.theme-toggle');

  function applyTheme(theme) {
    root.dataset.theme = theme;
    const dark = theme === 'dark';
    const label = dark ? '切换为浅色主题' : '切换为暗色主题';
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(dark));
    button.title = label;
    document.querySelector('meta[name="theme-color"]').content = dark ? '#151b17' : '#eae8e0';
  }

  button.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('tmux-theme', theme); } catch {}
    applyTheme(theme);
  });

  applyTheme(root.dataset.theme);
})();
