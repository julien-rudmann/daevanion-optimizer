// The page's language: English or French, chosen with the toggle in the header and remembered in
// the browser (the first visit follows the browser's language). Switching reloads the page; the
// plan itself lives in the address bar and in storage, so nothing is lost.
//
// Game data (CSV files, saved priorities, build links) always uses the English names; only what's
// shown is translated. French class, stat and skill names come from the official site, through
// `npm run import:boards` (data/i18n/fr.json).
import frJson from '../data/i18n/fr.json';

export type Lang = 'en' | 'fr';
export const LANGS: Lang[] = ['en', 'fr'];

const KEY = 'daevanion-optimizer:lang';

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'fr') return saved;
  } catch {
    // Storage blocked: fall back to the browser's language.
  }
  return navigator.languages?.some((l) => l.toLowerCase().startsWith('fr')) ? 'fr' : 'en';
}

export const LANG: Lang = detect();
export const LOCALE = LANG === 'fr' ? 'fr-FR' : 'en-GB';

export function setLang(lang: Lang): void {
  if (lang === LANG) return;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Not remembered: the page reloads in the browser's language.
  }
  location.reload();
}

const FR_NAMES = frJson as {
  classes: Record<string, string>;
  stats: Record<string, string>;
  skills: Record<string, Record<string, string>>;
};

// Shorter than the game's node titles, which crowd the radar; worded as the game's effects are.
const FR_STAT_OVERRIDES: Record<string, string> = {
  'Max HP Increase': 'Augmentation des PV',
  'Restoration Penetration': 'Perforation restauration',
};

/** A stat's name as shown, from its English name. */
export const statName = (stat: string): string =>
  LANG === 'fr' ? (FR_STAT_OVERRIDES[stat] ?? FR_NAMES.stats[stat] ?? stat) : stat;

/** A skill's name as shown, from the class id and its English name. */
export const skillName = (classId: string, skill: string): string =>
  LANG === 'fr' ? (FR_NAMES.skills[classId]?.[skill] ?? skill) : skill;

/** A class's name as shown, from its id ("cleric") or English name ("Cleric"). */
export const className = (cls: string): string => {
  if (LANG === 'fr') return FR_NAMES.classes[cls.toLowerCase()] ?? cls;
  return cls.charAt(0).toUpperCase() + cls.slice(1);
};

/** A number written the local way: 1.5 / 1,5. */
export const num = (n: number): string => n.toLocaleString(LOCALE, { maximumFractionDigits: 2 });

const s = (n: number, one: string, many: string): string => (n === 1 || (LANG === 'fr' && n === 0) ? one : many);

const en = {
  langName: { en: 'English', fr: 'Français' } as Record<Lang, string>,
  langLabel: 'Language',
  footer:
    'Board data from the official <a href="https://aion2.plaync.com/en-us/characters/index">AION 2 character pages</a>; skill icons via <a href="https://talentbuilds.com/aion2/daevanionplanner">TalentBuilds</a>. Aion 2 and its artwork are © NCSOFT; this fan site is not affiliated with it.',
  dataErrors: 'Problems in data/ CSV files',
  noData: 'No board data yet. Add CSV files under data/.',

  // Board
  grade: { common: 'Common', rare: 'Rare', legend: 'Legend', unique: 'Unique' },
  start: 'Start',
  points: (n: number) => `${n} ${s(n, 'pt', 'pts')}`,
  mode: { pve: 'PvE', pvp: 'PvP', both: 'PvE+PvP' },
  classLabel: 'Class',
  changesFrom: 'Changes from <strong data-compare-name></strong>’s boards:',
  keyOpen: 'open',
  keyReset: 'reset',
  backToGame: 'Back to in-game boards',
  stopCompare: 'Stop comparing',
  resetBoard: 'Reset this board',
  saveBuild: 'Save build',
  copyLink: 'Copy link to this build',
  linkCopied: 'Link copied',
  copyFailed: 'Copy the address bar instead',
  boardMeta: (size: number, level: number, cost: number) =>
    `${size}×${size} · unlocks at level ${level} · ${cost} points to complete`,
  toOpenReset: (open: number, reset: number) => `· ${open} to open, ${reset} to reset`,
  noChanges: '· no changes yet',

  // Summary
  pointsTitle: 'Points',
  optimize: 'Optimize',
  resetAll: 'Reset all boards',
  savedBuilds: 'Saved builds',
  savedBuildsHint: 'Saved in this browser. Open one, or reload a page with its id in the address bar (#b=…).',
  statsTitle: 'Stats (all boards)',
  skillsTitle: 'Skill levels (all boards)',
  noneYet: 'None yet',
  pool: { daevanion: 'Daevanion', conquest: 'Conquest', battle: 'Battle', marchutan: 'Marchutan' } as Record<string, string>,
  pointsOwned: (pool: string) => `${pool} points owned`,
  noLimit: 'No limit',
  usageNoLimit: (spent: number, full: number) => `${spent} spent · ${full} to complete every board`,
  usageOver: (spent: number, over: number) => `${spent} spent · ${over} more than you own`,
  usage: (spent: number, left: number, full: number) => `${spent} spent · ${left} left · ${full} to complete every board`,
  onlySpent: (name: string) =>
    `That's only what ${name} has spent in game. If you have unspent points, enter your total here.`,
  optimizeHintGame: (name: string) =>
    `Optimize plans the best boards for the points you own, starting over, and shows what to change on ${name}'s boards.`,
  optimizeHint: 'Optimize keeps the nodes you picked and spends the points you have left, following your priorities below.',

  // Builds
  yourCharacter: 'Your character',
  buildSaved: (id: string) => `Build ${id}, saved in this browser.`,
  buildChanged: (id: string) => `Changed since build ${id}; save it to keep these changes.`,
  deleteBuild: (id: string) => `Delete build ${id}`,
  noBuilds: 'None yet. Optimize saves its result here, or use Save build.',
  buildMissing: (id: string) => `Build ${id} isn't saved in this browser.`,
  savedAs: (id: string) => `Saved as build ${id}`,

  // Optimize results
  goldNodes: (pool: string, taken: number, total: number) => `${pool}: ${taken} of ${total} gold nodes`,
  next: (target: string, missing: number) => `. Next: ${target}, ${missing} more ${s(missing, 'point', 'points')} needed`,
  unused: (n: number) => `. ${n} ${s(n, 'point', 'points')} unused`,
  short: (list: string) => `Skills short of their goal: ${list}`,
  shortItem: (skill: string, level: number, goal: number) => `${skill} ${level} of ${goal}`,
  unreachable: (list: string) => `Goals the boards can't reach: ${list}`,
  unreachableItem: (skill: string, max: number) => `${skill} (max ${max})`,
  allGoals: 'Every skill goal is reached',

  // Loading a character
  notInData: (cls: string) => `${cls} isn't in the planner's data yet.`,
  boardMismatch: (name: string, board: string) =>
    `${name}'s ${board} board doesn't match the planner's data; it needs re-importing.`,
  loadTitle: 'Load a character',
  region: 'Region',
  regions: { eu: 'Europe', nae: 'North America East', naw: 'North America West', la: 'Latin America', as: 'Asia' } as Record<string, string>,
  server: 'Server',
  allServers: 'All servers',
  character: 'Character',
  namePlaceholder: 'Name',
  find: 'Find',
  loaderHint: "Loads the boards and skill levels from the character's page on the official AION 2 site.",
  loadingUnavailable: (error: string) => `${error} Character loading isn't available right now.`,
  searching: 'Searching…',
  noCharacter: (name: string, server: boolean) => `No character called "${name}" in this region${server ? ' and server' : ''}.`,
  found: (n: number) => `${n} characters found, pick one:`,
  hitLine: (cls: string, level: number, server: string) => `${cls} · level ${level} · ${server}`,
  loading: (name: string) => `Loading ${name}…`,
  loaded: (name: string, cls: string, level: number, server: string) =>
    `Loaded ${name}: ${cls}, level ${level}, ${server}. Points owned are set to the points spent on the boards; raise them if you have unspent points.`,
  unreachableSite: "Couldn't reach the official AION 2 site.",
  siteAnswered: (status: number) => `The official AION 2 site answered ${status}.`,

  // Priorities
  priorities: 'Priorities',
  preset: { balanced: 'Balanced', damage: 'Damage', tank: 'Tank', support: 'Support' },
  modeLabel: { pve: 'PvE boards', pvp: 'PvP board', both: 'PvE & PvP board' },
  skills: 'Skills',
  skillsHint:
    'Set the level you want for each skill. Base, gear and Arcana levels are taken as they are, and Optimize opens the Daevanion nodes still needed to reach each goal before anything else, then the gold nodes. Skills without a goal are only taken on the way.',
  base: 'Base',
  gear: 'Gear',
  arcana: 'Arcana',
  daevanion: 'Daevanion',
  notTaken: 'Daevanion not taken',
  goal: 'Goal',
  sourcesNote: '· Base, gear and Arcana come from the last loaded character.',
  stats: 'Stats',
  statsHint:
    "Drag a handle outwards for a stat you want more of; Optimize spends what's left after gold nodes and skills on these. Gold nodes are always taken: when points are short, the top ones come first.",
  goldTitle: 'Gold nodes, most wanted first',
  sortGold: 'Sort A–Z',
  sortGoldHint: 'Rank these gold nodes alphabetically; Optimize then takes them in that order',
  moveUp: (stat: string) => `Move ${stat} up`,
  moveDown: (stat: string) => `Move ${stat} down`,
  skillGroup: (active: boolean): string => (active ? 'Active skills' : 'Passive skills'),
  perLevel: (costs: string) => `· ${costs} pts per level`,
  goalFor: (skill: string) => `Goal level for ${skill}`,
  level: (n: number) => `Level ${n}`,
  square: { 'sq-base': 'base', 'sq-gear': 'gear', 'sq-arcana': 'Arcana', 'sq-daev': 'Daevanion', 'sq-avail': 'Daevanion node not taken' } as Record<string, string>,
  colon: ': ',
  goalMark: ' (goal)',
  mostReachable: (n: number) => `Most this skill can reach: ${n}`,
  goalReached: 'Goal reached',
  max: (n: number) => `max ${n}`,
  onlyReach: (n: number) => `Base, gear, Arcana and every Daevanion node only reach ${n}`,
  levelsShort: (n: number) => `${n} ${s(n, 'level', 'levels')} short of the goal`,
  goalsReached: (reached: number, total: number) => `${reached} of ${total} ${s(total, 'goal', 'goals')} reached`,

  // Radar
  offence: 'Offence',
  defence: 'Defence',
  statPriorities: 'Stat priorities',
  statPrioritiesCount: (n: number) => `Stat priorities, ${n} stats`,
};

const fr: typeof en = {
  langName: en.langName,
  langLabel: 'Langue',
  footer:
    'Données des plateaux issues des <a href="https://aion2.plaync.com/fr-fr/characters/index">pages de personnage officielles d’AION 2</a> ; icônes de compétences via <a href="https://talentbuilds.com/aion2/daevanionplanner">TalentBuilds</a>. Aion 2 et ses illustrations sont © NCSOFT ; ce site de fan n’y est pas affilié.',
  dataErrors: 'Problèmes dans les fichiers CSV de data/',
  noData: 'Pas encore de données de plateau. Ajoutez des fichiers CSV dans data/.',

  grade: { common: 'Commun', rare: 'Rare', legend: 'Légendaire', unique: 'Unique' },
  start: 'Départ',
  points: (n) => `${n} ${s(n, 'pt', 'pts')}`,
  mode: { pve: 'JcE', pvp: 'JcJ', both: 'JcE+JcJ' },
  classLabel: 'Classe',
  changesFrom: 'Changements par rapport aux plateaux de <strong data-compare-name></strong> :',
  keyOpen: 'à ouvrir',
  keyReset: 'à réinitialiser',
  backToGame: 'Revenir aux plateaux en jeu',
  stopCompare: 'Arrêter la comparaison',
  resetBoard: 'Réinitialiser ce plateau',
  saveBuild: 'Enregistrer le build',
  copyLink: 'Copier le lien du build',
  linkCopied: 'Lien copié',
  copyFailed: 'Copiez plutôt la barre d’adresse',
  boardMeta: (size, level, cost) => `${size}×${size} · débloqué au niveau ${level} · ${cost} points pour le compléter`,
  toOpenReset: (open, reset) => `· ${open} à ouvrir, ${reset} à réinitialiser`,
  noChanges: '· aucun changement pour l’instant',

  pointsTitle: 'Points',
  optimize: 'Optimiser',
  resetAll: 'Réinitialiser tous les plateaux',
  savedBuilds: 'Builds enregistrés',
  savedBuildsHint:
    'Enregistrés dans ce navigateur. Ouvrez-en un, ou rechargez une page avec son identifiant dans la barre d’adresse (#b=…).',
  statsTitle: 'Stats (tous les plateaux)',
  skillsTitle: 'Niveaux de compétence (tous les plateaux)',
  noneYet: 'Aucun pour l’instant',
  pool: { daevanion: 'Daevanion', conquest: 'Conquête', battle: 'Combat', marchutan: 'Marchutan' },
  pointsOwned: (pool) => `Points ${pool} possédés`,
  noLimit: 'Sans limite',
  usageNoLimit: (spent, full) => `${spent} dépensés · ${full} pour compléter tous les plateaux`,
  usageOver: (spent, over) => `${spent} dépensés · ${over} de plus que vous n’en possédez`,
  usage: (spent, left, full) => `${spent} dépensés · ${left} restants · ${full} pour compléter tous les plateaux`,
  onlySpent: (name) =>
    `C’est seulement ce que ${name} a dépensé en jeu. Si vous avez des points non dépensés, entrez votre total ici.`,
  optimizeHintGame: (name) =>
    `Optimiser repart de zéro, prévoit les meilleurs plateaux pour vos points et montre ce qu’il faut changer sur les plateaux de ${name}.`,
  optimizeHint: 'Optimiser garde les nœuds choisis et dépense les points restants selon vos priorités ci-dessous.',

  yourCharacter: 'Votre personnage',
  buildSaved: (id) => `Build ${id}, enregistré dans ce navigateur.`,
  buildChanged: (id) => `Modifié depuis le build ${id} ; enregistrez-le pour garder ces changements.`,
  deleteBuild: (id) => `Supprimer le build ${id}`,
  noBuilds: 'Aucun pour l’instant. Optimiser enregistre son résultat ici, ou utilisez Enregistrer le build.',
  buildMissing: (id) => `Le build ${id} n’est pas enregistré dans ce navigateur.`,
  savedAs: (id) => `Enregistré comme build ${id}`,

  goldNodes: (pool, taken, total) => `${pool} : ${taken} nœuds dorés sur ${total}`,
  next: (target, missing) => `. Ensuite : ${target}, ${missing} ${s(missing, 'point', 'points')} de plus nécessaire${missing > 1 ? 's' : ''}`,
  unused: (n) => `. ${n} ${s(n, 'point inutilisé', 'points inutilisés')}`,
  short: (list) => `Compétences sous leur objectif : ${list}`,
  shortItem: (skill, level, goal) => `${skill} ${level} sur ${goal}`,
  unreachable: (list) => `Objectifs hors de portée des plateaux : ${list}`,
  unreachableItem: (skill, max) => `${skill} (max ${max})`,
  allGoals: 'Tous les objectifs de compétence sont atteints',

  notInData: (cls) => `${cls} n’est pas encore dans les données du planificateur.`,
  boardMismatch: (name, board) =>
    `Le plateau ${board} de ${name} ne correspond pas aux données du planificateur ; il faut le réimporter.`,
  loadTitle: 'Charger un personnage',
  region: 'Région',
  regions: { eu: 'Europe', nae: 'Amérique du Nord Est', naw: 'Amérique du Nord Ouest', la: 'Amérique latine', as: 'Asie' },
  server: 'Serveur',
  allServers: 'Tous les serveurs',
  character: 'Personnage',
  namePlaceholder: 'Nom',
  find: 'Rechercher',
  loaderHint: 'Charge les plateaux et les niveaux de compétence depuis la page du personnage sur le site officiel d’AION 2.',
  loadingUnavailable: (error) => `${error} Le chargement de personnage n’est pas disponible pour l’instant.`,
  searching: 'Recherche…',
  noCharacter: (name, server) => `Aucun personnage nommé « ${name} » dans cette région${server ? ' et sur ce serveur' : ''}.`,
  found: (n) => `${n} personnages trouvés, choisissez-en un :`,
  hitLine: (cls, level, server) => `${cls} · niveau ${level} · ${server}`,
  loading: (name) => `Chargement de ${name}…`,
  loaded: (name, cls, level, server) =>
    `${name} chargé : ${cls}, niveau ${level}, ${server}. Les points possédés sont réglés sur les points dépensés sur les plateaux ; augmentez-les si vous avez des points non dépensés.`,
  unreachableSite: 'Impossible de joindre le site officiel d’AION 2.',
  siteAnswered: (status) => `Le site officiel d’AION 2 a répondu ${status}.`,

  priorities: 'Priorités',
  preset: { balanced: 'Équilibré', damage: 'Dégâts', tank: 'Tank', support: 'Soutien' },
  modeLabel: { pve: 'Plateaux JcE', pvp: 'Plateau JcJ', both: 'Plateau JcE et JcJ' },
  skills: 'Compétences',
  skillsHint:
    'Indiquez le niveau voulu pour chaque compétence. Les niveaux de base, d’équipement et d’Arcana sont pris tels quels ; Optimiser ouvre d’abord les nœuds Daevanion encore nécessaires pour atteindre chaque objectif, puis les nœuds dorés. Les compétences sans objectif ne sont prises qu’en chemin.',
  base: 'Base',
  gear: 'Équipement',
  arcana: 'Arcana',
  daevanion: 'Daevanion',
  notTaken: 'Daevanion non pris',
  goal: 'Objectif',
  sourcesNote: '· Base, équipement et Arcana viennent du dernier personnage chargé.',
  stats: 'Stats',
  statsHint:
    'Tirez une poignée vers l’extérieur pour une stat que vous voulez davantage ; Optimiser y dépense ce qui reste après les nœuds dorés et les compétences. Les nœuds dorés sont toujours pris : quand les points manquent, ceux du haut passent en premier.',
  goldTitle: 'Nœuds dorés, les plus voulus en premier',
  sortGold: 'Trier A–Z',
  sortGoldHint: 'Classer ces nœuds dorés par ordre alphabétique ; Optimiser les prendra ensuite dans cet ordre',
  moveUp: (stat) => `Monter ${stat}`,
  moveDown: (stat) => `Descendre ${stat}`,
  skillGroup: (active) => (active ? 'Compétences actives' : 'Compétences passives'),
  perLevel: (costs) => `· ${costs} pts par niveau`,
  goalFor: (skill) => `Niveau visé pour ${skill}`,
  level: (n) => `Niveau ${n}`,
  square: { 'sq-base': 'base', 'sq-gear': 'équipement', 'sq-arcana': 'Arcana', 'sq-daev': 'Daevanion', 'sq-avail': 'nœud Daevanion non pris' },
  colon: ' : ',
  goalMark: ' (objectif)',
  mostReachable: (n) => `Niveau maximum atteignable : ${n}`,
  goalReached: 'Objectif atteint',
  max: (n) => `max ${n}`,
  onlyReach: (n) => `Base, équipement, Arcana et tous les nœuds Daevanion n’atteignent que ${n}`,
  levelsShort: (n) => `${n} ${s(n, 'niveau', 'niveaux')} sous l’objectif`,
  goalsReached: (reached, total) => `${reached} ${s(reached, 'objectif atteint', 'objectifs atteints')} sur ${total}`,

  offence: 'Attaque',
  defence: 'Défense',
  statPriorities: 'Priorités de stats',
  statPrioritiesCount: (n) => `Priorités de stats, ${n} stats`,
};

/** The page's text in the chosen language. */
export const t = LANG === 'fr' ? fr : en;
