/* Fonte — silhouette musculaire (avant / arrière), dessinée en SVG.
   Chaque muscle est une zone cliquable dont la couleur suit le nombre de séries de la semaine. */
window.FonteBody = (function () {
  // Moitié gauche de la silhouette (x de 0 à 80), l'autre moitié est obtenue par symétrie.
  const BASE_FRONT = [
    'M80 6c-9 0-15 7-15 17 0 8 3 14 7 18v7l-3 3h22l-3-3v-7c4-4 7-10 7-18 0-10-6-17-15-17z', // tête et cou (complète)
  ];
  const HALF = {
    front: {
      base: [
        // tronc
        'M80 47h-8c-5 4-11 6-18 8-6 1-10 4-13 8-3 6-3 14 0 22l9 7c3 14 5 30 6 46 0 8-1 14-3 20 0 6 1 12 3 18l26 10z',
        // bras
        'M41 68c-5 4-7 12-7 20-1 12-2 24-3 34-2 14-4 28-5 44-3 6-3 14 1 18 5 3 9-1 10-7l2-10c3-14 7-28 9-40 2-12 3-26 3-38 0-10-3-17-10-21z',
        // jambe
        'M56 168c-4 26-5 56-2 84 0 9 0 17 1 26-1 20 1 34 3 44-4 5-3 10 1 10h13c1-5 0-9-1-12 2-18 3-36 2-56 2-26 4-52 4-80l1-14z',
      ],
      m: {
        epaules: 'M56 58c-9 1-16 6-19 15-1 6 0 11 2 14 5-6 11-10 18-12l3-15z',
        pecs: 'M60 60c-3 6-4 13-3 22 1 9 6 15 13 17 4 1 8 0 10-1V62c-6-3-13-4-20-2z',
        biceps: 'M38 89c-3 10-4 22-2 33l9 2c3-10 5-21 6-32-4-4-9-5-13-3z',
        abdos: 'M68 104h11v13H68zM68 120h11v13H68zM68 136h11v14H68zM69 153h10v14c-4 0-8-3-10-7z',
        jambes: 'M58 168c-5 22-6 48-2 82h20c3-24 4-50 1-74-5-5-12-8-19-8z',
        mollets: 'M58 268c-3 14-3 30 0 50h12c2-18 3-34 2-50z',
      },
    },
    back: {
      base: [
        // tronc
        'M80 47h-8c-5 4-11 6-18 8-6 1-10 4-13 8-3 6-3 14 0 22l9 7c3 14 5 30 6 46 0 8-1 14-3 20 0 6 1 12 3 18l26 10z',
        // bras
        'M41 68c-5 4-7 12-7 20-1 12-2 24-3 34-2 14-4 28-5 44-3 6-3 14 1 18 5 3 9-1 10-7l2-10c3-14 7-28 9-40 2-12 3-26 3-38 0-10-3-17-10-21z',
        // jambe
        'M56 168c-4 26-5 56-2 84 0 9 0 17 1 26-1 20 1 34 3 44-4 5-3 10 1 10h13c1-5 0-9-1-12 2-18 3-36 2-56 2-26 4-52 4-80l1-14z',
      ],
      m: {
        epaules: 'M56 58c-9 1-16 6-19 15-1 6 0 11 2 14 5-6 11-10 18-12l3-15z',
        dos: 'M80 46l-12 4c-5 3-9 5-12 9 8 4 15 12 20 24l4 12z M59 70c-2 18 0 38 6 54 4 10 9 18 15 24v-46c-5-14-12-25-21-32z',
        triceps: 'M38 89c-3 10-4 22-2 33l9 2c3-10 5-21 6-32-4-4-9-5-13-3z',
        fessiers: 'M60 158c-4 8-5 18-3 28 4 6 12 9 22 8v-38c-7-2-14-1-19 2z',
        jambes: 'M57 198c-3 18-3 36 0 52h19c2-16 3-34 2-52-7 2-14 2-21 0z',
        mollets: 'M58 266c-4 10-5 22-2 34 2 8 5 14 8 18h7c2-14 3-30 1-48-4-4-9-5-14-4z',
      },
    },
  };
  const ORDER = { front: ['epaules', 'pecs', 'biceps', 'abdos', 'jambes', 'mollets'], back: ['epaules', 'dos', 'triceps', 'fessiers', 'jambes', 'mollets'] };

  // échelle séquentielle d'une seule teinte : du gris de la silhouette à l'orange vif de Fonte
  const STEPS = ['#2A2A37', '#4A2E2A', '#7A3A27', '#B44A26', '#E85A2A', '#FF7A45'];
  function color(sets) {
    if (!sets) return STEPS[0];
    const t = Math.min(1, sets / 16);
    return STEPS[Math.max(1, Math.round(t * (STEPS.length - 1)))];
  }

  function side(name, data, label, inline) {
    const H = HALF[name];
    const base = d => `<path d="${d}" class="b-base"${inline ? ' fill="#22222D"' : ''}/>`;
    const half = H.base.map(base).join('') + ORDER[name].map(id => {
      const v = data[id] || 0, c = color(v);
      return inline ? `<path d="${H.m[id]}" fill="${c}" stroke="#0E0E14" stroke-width="1"/>`
        : `<path d="${H.m[id]}" class="b-mus${v >= 10 ? ' hot' : ''}" data-a="b-mus" data-m="${id}" style="--c:${c}"/>`;
    }).join('');
    return `<svg class="body-svg" viewBox="0 0 160 340" role="img" aria-label="${label}"${inline ? ' xmlns="http://www.w3.org/2000/svg" width="320" height="680"' : ''}>
      <g class="b-sil">${BASE_FRONT.map(base).join('')}
        <g class="b-l">${half}</g><g class="b-r" transform="translate(160 0) scale(-1 1)">${half}</g></g></svg>`;
  }

  /** data : { idMuscle: séries } ; renvoie les deux faces côte à côte. */
  function figure(data, opts = {}) {
    return `<div class="body-fig${opts.small ? ' small' : ''}">
      <figure><div class="bf-in">${side('front', data, 'Silhouette de face')}</div>${opts.small ? '' : '<figcaption>Face</figcaption>'}</figure>
      <figure><div class="bf-in">${side('back', data, 'Silhouette de dos')}</div>${opts.small ? '' : '<figcaption>Dos</figcaption>'}</figure></div>`;
  }
  /** SVG autonome (couleurs écrites en dur) pour le dessiner dans une image. */
  const standalone = (name, data) => side(name, data, '', true);
  return { figure, standalone, color, STEPS };
})();
