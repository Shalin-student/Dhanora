// Synchronously restore explicit language preference before first paint (CSP-safe)
(function () {
  try {
    var saved = window.localStorage && window.localStorage.getItem('hearthledger_lang_v1');
    if (saved === 'gu' || saved === 'en') {
      document.documentElement.lang = saved;
    }
  } catch (e) {
    // ignore storage access errors
  }
})();
