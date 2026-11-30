// SPDX-License-Identifier: GPL-3.0-or-later
// Loaded from the root layout before the app starts, because Chrome fires
// beforeinstallprompt only once and early. The event is kept on
// window.__plybackInstall for the install drawer (src/features/install/installStore.ts).
(function () {
  var s = window.__plybackInstall || (window.__plybackInstall = { prompt: null, installed: false });
  function tell() {
    try {
      window.dispatchEvent(new Event('plyback-install'));
    } catch (e) {}
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    s.prompt = e;
    tell();
  });
  window.addEventListener('appinstalled', function () {
    s.prompt = null;
    s.installed = true;
    tell();
  });
})();
