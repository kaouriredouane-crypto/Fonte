/* Bibliothèque d'exercices et programmes de départ */
window.FONTE_DATA = (function () {
  const MUSCLES = [
    { id: 'pecs', name: 'Pectoraux', color: '#FF6A3D' },
    { id: 'dos', name: 'Dos', color: '#3DA9FF' },
    { id: 'epaules', name: 'Épaules', color: '#8B7CFF' },
    { id: 'biceps', name: 'Biceps', color: '#FF3D9A' },
    { id: 'triceps', name: 'Triceps', color: '#FFB23D' },
    { id: 'jambes', name: 'Jambes', color: '#3DDC97' },
    { id: 'fessiers', name: 'Fessiers', color: '#2FD3C9' },
    { id: 'mollets', name: 'Mollets', color: '#9BE15D' },
    { id: 'abdos', name: 'Abdos', color: '#F5D547' },
  ];

  // [id, nom, muscle, matériel, autres mots pour la recherche]
  const OBL = 'obliques taille', BALL = 'swiss ball gros ballon boule de gym gymball fitball';
  const RAW = [
    ['dc-barre', 'Développé couché', 'pecs', 'Barre'],
    ['dc-halteres', 'Développé couché haltères', 'pecs', 'Haltères'],
    ['di-barre', 'Développé incliné', 'pecs', 'Barre'],
    ['di-halteres', 'Développé incliné haltères', 'pecs', 'Haltères'],
    ['dd-barre', 'Développé décliné', 'pecs', 'Barre'],
    ['ecarte-halteres', 'Écarté couché haltères', 'pecs', 'Haltères'],
    ['ecarte-poulie', 'Écarté poulie vis-à-vis', 'pecs', 'Poulie'],
    ['pec-deck', 'Pec deck', 'pecs', 'Machine'],
    ['dc-machine', 'Développé assis machine', 'pecs', 'Machine'],
    ['dc-smith', 'Développé couché Smith machine', 'pecs', 'Machine'],
    ['pompes', 'Pompes', 'pecs', 'Poids du corps'],
    ['dips', 'Dips', 'pecs', 'Poids du corps'],

    ['tractions', 'Tractions', 'dos', 'Poids du corps'],
    ['tirage-vertical', 'Tirage vertical', 'dos', 'Poulie'],
    ['tirage-horizontal', 'Tirage horizontal assis', 'dos', 'Poulie'],
    ['rowing-barre', 'Rowing barre', 'dos', 'Barre'],
    ['rowing-haltere', 'Rowing haltère un bras', 'dos', 'Haltères'],
    ['rowing-t', 'Rowing T-bar', 'dos', 'Barre'],
    ['rowing-machine', 'Rowing machine', 'dos', 'Machine'],
    ['sdt', 'Soulevé de terre', 'dos', 'Barre'],
    ['pull-over', 'Pull-over poulie', 'dos', 'Poulie'],
    ['shrugs', 'Haussements d\'épaules', 'dos', 'Haltères'],
    ['lombaires', 'Extensions lombaires', 'dos', 'Poids du corps'],

    ['dev-militaire', 'Développé militaire', 'epaules', 'Barre'],
    ['dev-halteres', 'Développé épaules haltères', 'epaules', 'Haltères'],
    ['dev-machine', 'Développé épaules machine', 'epaules', 'Machine'],
    ['arnold', 'Arnold press', 'epaules', 'Haltères'],
    ['elev-lat', 'Élévations latérales', 'epaules', 'Haltères'],
    ['elev-lat-poulie', 'Élévations latérales poulie', 'epaules', 'Poulie'],
    ['elev-front', 'Élévations frontales', 'epaules', 'Haltères'],
    ['oiseau', 'Oiseau (arrière d\'épaule)', 'epaules', 'Haltères'],
    ['face-pull', 'Face pull', 'epaules', 'Poulie'],
    ['rowing-menton', 'Rowing menton', 'epaules', 'Barre'],

    ['curl-barre', 'Curl barre', 'biceps', 'Barre'],
    ['curl-ez', 'Curl barre EZ', 'biceps', 'Barre'],
    ['curl-halteres', 'Curl haltères', 'biceps', 'Haltères'],
    ['curl-marteau', 'Curl marteau', 'biceps', 'Haltères'],
    ['curl-incline', 'Curl incliné', 'biceps', 'Haltères'],
    ['curl-pupitre', 'Curl pupitre', 'biceps', 'Machine'],
    ['curl-poulie', 'Curl poulie', 'biceps', 'Poulie'],

    ['barre-front', 'Barre au front', 'triceps', 'Barre'],
    ['ext-poulie', 'Extension poulie corde', 'triceps', 'Poulie'],
    ['ext-poulie-barre', 'Extension poulie barre', 'triceps', 'Poulie'],
    ['ext-nuque', 'Extension nuque haltère', 'triceps', 'Haltères'],
    ['dc-serre', 'Développé couché prise serrée', 'triceps', 'Barre'],
    ['dips-machine', 'Dips machine', 'triceps', 'Machine'],
    ['kickback', 'Kickback', 'triceps', 'Haltères'],
    ['dips-banc', 'Dips entre bancs', 'triceps', 'Poids du corps'],

    ['squat', 'Squat', 'jambes', 'Barre'],
    ['squat-smith', 'Squat Smith machine', 'jambes', 'Machine'],
    ['front-squat', 'Front squat', 'jambes', 'Barre'],
    ['hack-squat', 'Hack squat', 'jambes', 'Machine'],
    ['presse', 'Presse à cuisses', 'jambes', 'Machine'],
    ['fentes', 'Fentes', 'jambes', 'Haltères'],
    ['fentes-bulgares', 'Fentes bulgares', 'jambes', 'Haltères'],
    ['leg-ext', 'Leg extension', 'jambes', 'Machine'],
    ['leg-curl', 'Leg curl allongé', 'jambes', 'Machine'],
    ['leg-curl-assis', 'Leg curl assis', 'jambes', 'Machine'],
    ['sdt-roumain', 'Soulevé de terre roumain', 'jambes', 'Barre'],
    ['goblet', 'Goblet squat', 'jambes', 'Haltères'],
    ['adducteurs', 'Adducteurs machine', 'jambes', 'Machine'],

    ['hip-thrust', 'Hip thrust', 'fessiers', 'Barre'],
    ['abducteurs', 'Abducteurs machine', 'fessiers', 'Machine'],
    ['kickback-fessier', 'Kickback fessier poulie', 'fessiers', 'Poulie'],

    ['mollets-debout', 'Mollets debout', 'mollets', 'Machine'],
    ['mollets-assis', 'Mollets assis', 'mollets', 'Machine'],
    ['mollets-presse', 'Mollets à la presse', 'mollets', 'Machine'],

    ['crunch', 'Crunch', 'abdos', 'Poids du corps'],
    ['crunch-poulie', 'Crunch poulie', 'abdos', 'Poulie'],
    ['releve-jambes', 'Relevés de jambes suspendu', 'abdos', 'Poids du corps'],
    ['crunch-machine', 'Crunch machine', 'abdos', 'Machine'],
    ['roue', 'Roue abdominale', 'abdos', 'Poids du corps'],
    ['russian-twist', 'Russian twist', 'abdos', 'Poids du corps', OBL],
    ['crunch-oblique', 'Crunch oblique', 'abdos', 'Poids du corps', OBL],
    ['crunch-velo', 'Crunch vélo', 'abdos', 'Poids du corps', OBL],
    ['genoux-obliques', 'Relevés de genoux obliques suspendu', 'abdos', 'Poids du corps', OBL],
    ['inclinaison-laterale', 'Inclinaison latérale', 'abdos', 'Haltères', OBL + ' flexion buste side bend'],
    ['bucheron-poulie', 'Bûcheron à la poulie', 'abdos', 'Poulie', OBL + ' rotation buste woodchopper'],
    ['rotation-machine', 'Rotation du buste machine', 'abdos', 'Machine', OBL + ' torso twist'],
    ['crunch-ballon', 'Crunch sur ballon', 'abdos', 'Poids du corps', BALL],
    ['crunch-oblique-ballon', 'Crunch oblique sur ballon', 'abdos', 'Poids du corps', OBL + ' ' + BALL],
    ['rentres-ballon', 'Rentrés de genoux sur ballon', 'abdos', 'Poids du corps', BALL],
  ];

  const EXERCISES = RAW.map(([id, name, muscle, equip, kw = '']) => ({ id, name, muscle, equip, kw }));

  const PROGRAMS = [
    {
      id: 'p-push', name: 'Push', color: '#FF6A3D',
      items: [['dc-barre', 4], ['di-halteres', 3], ['dev-halteres', 3], ['elev-lat', 3], ['ext-poulie', 3]],
    },
    {
      id: 'p-pull', name: 'Pull', color: '#3DA9FF',
      items: [['tractions', 4], ['rowing-barre', 4], ['tirage-horizontal', 3], ['face-pull', 3], ['curl-halteres', 3]],
    },
    {
      id: 'p-legs', name: 'Jambes', color: '#3DDC97',
      items: [['squat', 4], ['presse', 3], ['sdt-roumain', 3], ['leg-curl', 3], ['mollets-debout', 4]],
    },
  ].map(p => ({ id: p.id, name: p.name, color: p.color, items: p.items.map(([exId, sets]) => ({ exId, sets })) }));

  // Méthodes d'entraînement : programmes types, rythme conseillé et groupes pour l'équilibre du Bilan
  const P = (name, color, items) => ({ name, color, items: items.map(([exId, sets]) => ({ exId, sets })) });
  const UPPER = ['pecs', 'dos', 'epaules', 'biceps', 'triceps'], LOWER = ['jambes', 'fessiers', 'mollets', 'abdos'];
  const METHODS = [
    {
      id: 'half', name: 'Half body', sub: 'Haut du corps / bas du corps en alternance', perWeek: 4,
      groups: [['Haut du corps', UPPER, '#FF6A3D'], ['Bas du corps', LOWER, '#3DDC97']],
      programs: [
        P('Haut A', '#FF6A3D', [['dc-barre', 4], ['rowing-barre', 4], ['dev-halteres', 3], ['tirage-vertical', 3], ['curl-halteres', 3], ['ext-poulie', 3]]),
        P('Bas A', '#3DDC97', [['squat', 4], ['sdt-roumain', 3], ['presse', 3], ['leg-curl', 3], ['mollets-debout', 4], ['crunch-poulie', 3]]),
        P('Haut B', '#3DA9FF', [['di-halteres', 4], ['tractions', 4], ['dev-militaire', 3], ['rowing-haltere', 3], ['elev-lat', 3], ['curl-marteau', 3], ['barre-front', 3]]),
        P('Bas B', '#2FD3C9', [['hip-thrust', 4], ['fentes-bulgares', 3], ['leg-ext', 3], ['leg-curl-assis', 3], ['mollets-assis', 4], ['releve-jambes', 3]]),
      ],
    },
    {
      id: 'ppl', name: 'Push / Pull / Jambes', sub: 'Poussée, tirage, puis jambes', perWeek: 3,
      groups: [['Push', ['pecs', 'epaules', 'triceps'], '#FF6A3D'], ['Pull', ['dos', 'biceps'], '#3DA9FF'], ['Jambes', LOWER, '#3DDC97']],
      programs: PROGRAMS.map(p => ({ name: p.name, color: p.color, items: p.items })),
    },
    {
      id: 'full', name: 'Full body', sub: 'Tout le corps à chaque séance', perWeek: 3,
      groups: [['Haut du corps', UPPER, '#FF6A3D'], ['Bas du corps', LOWER, '#3DDC97']],
      programs: [
        P('Full A', '#FF6A3D', [['squat', 3], ['dc-barre', 3], ['rowing-barre', 3], ['dev-halteres', 3], ['curl-halteres', 2], ['crunch', 2]]),
        P('Full B', '#3DA9FF', [['sdt', 3], ['di-halteres', 3], ['tractions', 3], ['fentes', 3], ['elev-lat', 3], ['ext-poulie', 2]]),
        P('Full C', '#3DDC97', [['presse', 3], ['dc-halteres', 3], ['tirage-horizontal', 3], ['hip-thrust', 3], ['face-pull', 3], ['mollets-debout', 3]]),
      ],
    },
    {
      id: 'split', name: 'Split', sub: 'Un groupe musculaire par séance', perWeek: 5,
      groups: [['Pecs', ['pecs'], '#FF6A3D'], ['Dos', ['dos'], '#3DA9FF'], ['Épaules', ['epaules'], '#8B7CFF'], ['Bras', ['biceps', 'triceps'], '#FF3D9A'], ['Jambes', LOWER, '#3DDC97']],
      programs: [
        P('Pecs', '#FF6A3D', [['dc-barre', 4], ['di-halteres', 3], ['ecarte-poulie', 3], ['dips', 3]]),
        P('Dos', '#3DA9FF', [['tractions', 4], ['rowing-barre', 4], ['tirage-horizontal', 3], ['pull-over', 3], ['lombaires', 3]]),
        P('Épaules', '#8B7CFF', [['dev-militaire', 4], ['elev-lat', 4], ['face-pull', 3], ['elev-front', 3], ['rowing-menton', 3]]),
        P('Bras', '#FF3D9A', [['curl-barre', 4], ['barre-front', 4], ['curl-marteau', 3], ['ext-poulie', 3], ['curl-incline', 3], ['kickback', 3]]),
        P('Jambes', '#3DDC97', [['squat', 4], ['presse', 3], ['leg-ext', 3], ['leg-curl', 3], ['hip-thrust', 3], ['mollets-debout', 4]]),
      ],
    },
    {
      id: 'custom', name: 'Personnalisée', sub: 'Tes propres programmes, dans ton ordre', perWeek: null,
      groups: [['Haut du corps', UPPER, '#FF6A3D'], ['Bas du corps', LOWER, '#3DDC97']],
      programs: [],
    },
  ];

  return { MUSCLES, EXERCISES, PROGRAMS, METHODS };
})();
