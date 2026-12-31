// This is an experiment contract, never a source of game rules.
const freeze = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
};

export const RULES = freeze({
  version: 9,
  budgetHours: 8,
  maximumCandidatesPerRound: 8,
  consecutiveRejectionsBeforeStop: 3,
  promotion: 'automatic-local-only',
  domain: 'strategy',
  objectiveMetrics: ['historicalIntent'],
  // References belong to the observer only. A front ceases to apply on
  // succession or loss of the foothold. No deadline, conquest or winner.
  history: {
    actions: ['scout', 'plan'],
    minimumDistinctGains: 2,
    fronts: {
      'guandu-200': [
        { lord: 'cao', bases: ['chenliu', 'xuchang'], rivals: ['shao'] },
        { lord: 'shao', bases: ['ye', 'town-4'], rivals: ['cao'] },
      ],
      'red-cliffs-208': [
        { lord: 'cao', bases: ['chenliu', 'xuchang'], rivals: ['person-637', 'person-636', 'person-368'] },
        { lord: 'person-637', bases: ['town-30', 'town-31'], rivals: ['cao'] },
        { lord: 'person-636', bases: ['town-29'], rivals: ['cao'] },
        { lord: 'person-368', bases: ['town-23', 'town-24', 'town-25'], rivals: ['cao'] },
      ],
    },
  },
  requireUnificationForPlayability: false,
  scenarios: ['guandu-200', 'red-cliffs-208'],
  developmentSeeds: [417, 643],
  independentSeeds: 8,
  validationTurns: 100,
  chunkTurns: 10,
  confidence: { familyError: 0.05, comparisons: 8 },
  metrics: {
    historicalIntent: { direction: 1, improvement: 0.5, family: 'paired-decisions' },
    middleQuietTurns: { direction: -1, tolerance: 1, family: 'campaign' },
    hungerExposure: { direction: -1, tolerance: 0.002, family: 'campaign' },
    planCompletion: { direction: 1, tolerance: 0.03, family: 'campaign' },
    hostileCitiesRetained: { direction: 1, tolerance: 1, family: 'campaign' },
    fieldTimeoutRate: { direction: -1, improvement: 0.05, tolerance: 0.05, family: 'battle' },
    inactiveUnitTicks: { direction: -1, improvement: 4, tolerance: 4, family: 'battle' },
  },
  // Guardrails apply to each comparable case, not just to the grand average.
  guardrails: ['middleQuietTurns', 'hungerExposure', 'planCompletion', 'hostileCitiesRetained'],
  acceptance: { maximumMiddleQuietTurns: 12, minimumLateTurns: 40 },
  costGuards: { minimumTroopExposureRatio: 0.9, maximumDayP95Ms: 8000 },
  // Controlled probes never count as events in a natural campaign.
  daily: {
    origin: { scenario: 'guandu-200', seed: 417, turns: 1 },
    probes: [
      { id: 'daily-priorities', label: '保境、粮荒与战机取舍', test: 'daily-priorities', signal: 'departure' },
      { id: 'same-turn-coherence', label: '任职与缺粮救急', test: 'same-turn-coherence', signal: 'hunger' },
      { id: 'convoy-balance', label: '押运口粮与补仓', test: 'convoy-balance', signal: 'transport' },
      { id: 'macro-defense', label: '守城与护路', test: 'macro-defense', signal: 'battle' },
      { id: 'assembly-transport', label: '前线集结与调运', test: 'assembly-transport', signal: 'transport' },
      { id: 'faction-authorization', label: '军令授权与出发', test: 'faction-authorization', signal: 'departure' },
      { id: 'captured-city-defense', label: '占后接防与留粮', test: 'captured-city-defense', signal: 'capture' },
    ],
  },
  repair: { minimumWindows: 2, minimumDays: 20, maximumAddedHungerDays: 1, minimumRemainingTroopsRatio: 0.9,
    requiredTests: ['tests/ai-bond-blind.test.mjs', 'tests/talent-intelligence.test.mjs', 'tests/geographic-roads.test.mjs',
      'tests/ai-turn-decisions.test.mjs', 'tests/daily-priorities.test.mjs', 'tests/ai-city-budget.test.mjs'] },
  // Curated starting search surface. New policy modules can be added freely.
  // Common rules, tests, datasets, evaluator and manifests remain protected.
  editableFiles: [
    'strategic-ai.mjs', 'strategic-planner.mjs', 'strategic-policy.mjs', 'strategic-opposition.mjs',
    'strategic-algorithm-defaults.mjs', 'strategic-algorithms.mjs',
    'strategic-scouting-ai.mjs', 'strategic-support-ai.mjs',
    'strategic-management-ai.mjs', 'strategic-staffing.mjs',
    'strategic-concentration.mjs', 'strategic-temperament.mjs',
    // Protocol 3: coordination adapters only; common action admission,
    // resolution and game rules remain fixed by the nonNegotiable contract.
    'strategic-intent.mjs', 'strategic-orders.mjs',
    'docs/势力AI统一规划与执行架构实现-20261105.md',
    'docs/AI架构与决策评价方法.md', 'docs/势力AI与跨旬作战计划.md', 'docs/AI互战行为与决策审计.md',
  ],
  editableNewDirectory: 'ai-policy/',
  nonNegotiable: [
    'shared-actions-resources-and-resolution', 'legal-observation-only',
    'no-bond-optimization', 'fixed-command-trigger-boundary', 'no-unit-micromanagement',
    'no-free-resources-or-forced-war', 'current-save-determinism',
    'no-evaluator-test-or-game-rule-edits',
    'frozen-battle-dependencies', 'strategic-review-every-ten-days',
    'no-tactical-rollout-inside-strategic-decisions',
    'no-scripted-historical-orders-or-judge-labels',
  ],
});

export const BATTLE_CASES = freeze([
  { id: 'mixed-field', mapId: 'plain-open', terrain: 'land', category: 'field', profile: 'mixed' },
  { id: 'ranged-pressure', mapId: 'forest-belt', terrain: 'forest', category: 'field', profile: 'ranged' },
  { id: 'cavalry-pressure', mapId: 'plain-crossroads', terrain: 'land', category: 'field', profile: 'cavalry' },
  { id: 'reserves', mapId: 'plain-ridges', terrain: 'land', category: 'field', profile: 'reserves' },
  { id: 'siege', mapId: 'xiapi', terrain: 'marsh', category: 'siege', profile: 'mixed' },
  { id: 'gate', mapId: 'hill-pass', terrain: 'hill', category: 'gate', profile: 'mixed' },
  { id: 'port', mapId: 'river-harbor', terrain: 'river', category: 'port', profile: 'mixed' },
  { id: 'naval', mapId: 'river-crossing', terrain: 'river', category: 'naval', profile: 'mixed' },
]);

export function editable(path) {
  return RULES.editableFiles.includes(path) || /^ai-policy\/[a-z0-9][a-z0-9/_-]*\.mjs$/.test(path);
}
