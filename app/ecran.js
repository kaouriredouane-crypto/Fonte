/* Fonte — hauteur d'écran sur iPhone.
   Depuis iOS 26, une app installée peut garder la hauteur réduite par le clavier une fois celui-ci fermé : tout ce qui
   est fixé en bas flotte alors au milieu de l'écran. On fait remesurer la page ; si cela ne suffit pas, on décale d'autant.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

const Ecran = (() => {
  const vv = window.visualViewport, root = document.documentElement, tall = {}; // plus grande hauteur vue, par largeur
  const on = /iP(hone|ad|od)/.test(navigator.userAgent) && (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches);
  let timer = 0, tries = 0, last = '';
  const typing = () => { const a = document.activeElement; return !!a && (/^(TEXTAREA|SELECT)$/.test(a.tagName) || (a.tagName === 'INPUT' && !/^(button|checkbox|radio|file|range)$/.test(a.type))); };
  const missing = () => (tall[innerWidth] || 0) - innerHeight;
  const stuck = () => missing() > 4 || (!!vv && Math.abs(vv.scale - 1) < .01 && (vv.offsetTop > 1 || innerHeight - vv.height > 4));
  // la feuille de style compare cette hauteur à la hauteur réelle : le décalage s'annule seul dès qu'elle redevient bonne
  const shift = on => { if (on) root.style.setProperty('--vtall', tall[innerWidth] + 'px'); else root.style.removeProperty('--vtall'); };
  const measure = () => `écran ${screen.height}, page ${innerHeight} sur ${tall[innerWidth] || innerHeight}, visible ${vv ? Math.round(vv.height) : '?'} à ${vv ? Math.round(vv.offsetTop) : '?'}`;
  /** Oblige iOS à remesurer : on retire la page un instant, puis on la remet où elle était. */
  function remeasure() {
    const app = $('#app'), x = scrollX, y = scrollY, step = y > 0 ? -1 : 1;
    $('#view').classList.remove('view-enter');
    app.style.display = 'none'; void app.offsetHeight; app.style.display = '';
    scrollTo(x, y); scrollBy(0, step); setTimeout(() => { if (!typing()) scrollBy(0, -step); }, 50);
  }
  function check() {
    if (typing()) { shift(false); tries = 0; return; }
    tall[innerWidth] = Math.max(tall[innerWidth] || 0, innerHeight);
    if (!stuck()) { shift(false); tries = 0; return; }
    if (!tries) last = measure();
    if (tries < 3) { tries++; remeasure(); clearTimeout(timer); timer = setTimeout(check, 250 * tries); return; }
    shift(missing() > 100); // un clavier, pas une petite différence de barre
    if (tries === 3) { tries++; Diag.add('hauteur d\'écran', measure()); }
  }
  const soon = () => { if (!on) return; clearTimeout(timer); timer = setTimeout(check, 180); };
  if (on) {
    tall[innerWidth] = innerHeight;
    addEventListener('resize', () => { const m = missing(); if (!(m > 100) || typing()) shift(false); }); // retour à la normale : sans attendre
    document.addEventListener('focusin', () => { if (typing()) shift(false); });
    ['resize', 'scroll', 'pageshow'].forEach(e => addEventListener(e, soon, { passive: true }));
    ['focusin', 'focusout', 'change', 'visibilitychange'].forEach(e => document.addEventListener(e, soon));
    if (vv) ['resize', 'scroll'].forEach(e => vv.addEventListener(e, soon));
  }
  /** Ferme le clavier avant de retirer un champ : sinon Safari n'est pas prévenu que la saisie est finie. */
  const release = el => { const a = document.activeElement; if (a && el.contains(a) && typing()) a.blur(); soon(); };
  return { release, soon, info: () => measure() + (last ? ` (corrigé : ${last})` : '') };
})();
