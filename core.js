(function (root) {
  'use strict';
  const valid = v => typeof v === 'string' && /^\d{8}-\d{4}$/.test(v) ? v : null;
  const apps = [
    { id:'balda', name:'Balda', url:'https://atopdotcom.github.io/balda/', repo:'https://github.com/atopdotcom/balda', source:'index.html', note:'Balda may activate an update automatically when opened.' },
    { id:'cards', name:'Card Editor', url:'https://atopdotcom.github.io/manuscript-cards/', repo:'https://github.com/atopdotcom/manuscript-cards', source:'release.js', note:'Use Update available inside Manuscript Cards to apply an update safely.' }
  ];
  function parse(id, text) {
    if(id==='balda') {
      const tag = text.match(/<meta\b[^>]*\bname\s*=\s*["']balda-version["'][^>]*>/i)?.[0];
      return valid(tag?.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1]);
    }
    const key = id==='cards' ? 'MANUSCRIPT_VERSION' : 'MARKS_APPS_VERSION';
    return valid(text.match(new RegExp('\\b'+key+'\\s*=\\s*["\x27]([^"\x27]+)["\x27]'))?.[1]);
  }
  function status(local, latest) {
    if(!valid(latest)) return 'Not verified';
    if(!valid(local)) return 'Local version unknown';
    return local===latest?'Up to date':local<latest?'Update available':'Local version newer';
  }
  function baldaWorker(url) { try { return valid(new URL(url).searchParams.get('v')); } catch { return null; } }
  const api = { valid, apps, parse, status, baldaWorker };
  if(typeof module!=='undefined') module.exports=api; else root.LauncherCore=api;
})(globalThis);
