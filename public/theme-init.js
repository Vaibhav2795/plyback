// SPDX-License-Identifier: GPL-3.0-or-later
// Runs in <head> before the first paint, so a saved Light theme never flashes dark.
// The page is dark by default (data-theme="dark" on <html>); see src/lib/theme.ts.
(function () {
  try {
    if (localStorage.getItem('plyback:theme') !== 'light') return;
    document.documentElement.setAttribute('data-theme', 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', '#fafafa');
  } catch (e) {}
})();
