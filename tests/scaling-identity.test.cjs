'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {createEngine, profileKey} = require('../recipe-scaling.js');

const profiles = ['chicken', 'turkey', 'potatoes', 'shrimp', 'tilapia', 'chili'];
const scaling = createEngine(Object.fromEntries(
  profiles.map(profile => [profileKey('example-' + profile), profile])
));

const scenarios = [
  ['chicken', 'birds', ['2 whole chickens, 3–5 lb each', '2 tsp cumin'], {birds: 3, sizeLb: 4}, {min: 6, max: 10}, '3 whole chickens, 4 lb each'],
  ['turkey', 'birds', ['1 whole turkey, 10 lb', '2 tsp cumin'], {birds: 2, sizeLb: 12}, {min: 10, max: 10}, '2 whole turkeys, 12 lb each'],
  ['potatoes', 'potatoes', ['4 large russet potatoes', '2 lb brisket', '2 tsp cumin'], {potatoes: 6}, {min: 2, max: 2}, '6 large russet potatoes'],
  ['tilapia', 'tilapia', ['2 tilapia fillets (4–6 oz each)', '2 tsp cumin'], {fillets: 4, sizeOz: 5}, null, '4 tilapia fillets (5 oz each)'],
  ['shrimp', 'shrimp', ['16–24 medium or large shrimp', '2 tsp cumin'], {people: 4, shrimpEach: 7, size: 'medium'}, null, '28 medium shrimp'],
  ['chili', 'weight', ['2 lb brisket', '2 standard 15 oz cans black beans', '3 cups beef stock (start with 2 cups)'], {weight: 3}, {min: 2, max: 2}, '3 lb brisket'],
  ['unregistered', 'weight', ['2 lb beef', '2 tsp cumin'], {weight: 4}, {min: 2, max: 2}, '4 lb beef']
];

for (const [profile, mode, ingredients, inputs, reference, expected] of scenarios) {
  test(profile + ' scales identically after a rename or reopening an older snapshot', () => {
    const docId = 'example-' + profile;
    const original = {
      docId, name: 'Fixture', ingredients, serve: '4',
      steps: [{text: 'Follow the recorded method.'}], cookingBlocks: [{kind: 'step', index: 0}],
      timing: {cook: 41}
    };
    const plan = {mode, ...inputs};
    const snapshot = JSON.stringify(original);
    for (const source of [
      original,
      {...original, name: 'An unrelated title'},
      {...original, name: 'Saved title', docId: undefined, id: 'g-' + docId},
      {...original, docId: undefined, url: 'https://docs.google.com/document/d/' + docId + '/edit'}
    ]) {
      assert.equal(scaling.modeFor(source), mode);
      const out = scaling.scalePlan(source, plan, reference);
      assert.equal(out.error, undefined);
      assert.equal(out.recipe.ingredients[0], expected);
      assert.deepEqual(out.recipe.cookingBlocks, original.cookingBlocks);
      assert.deepEqual(out.recipe.timing, original.timing);
      if (profile === 'chili') assert.equal(out.recipe.ingredients[1], '3 standard 15 oz cans black beans');
      if (profile === 'turkey') assert.equal(out.recipe.serve, '2 turkeys');
    }
    assert.equal(JSON.stringify(original), snapshot);
  });
}

test('a matching display title cannot activate a profile belonging to a different document', () => {
  const source = {docId: 'different', name: 'Loaded Brisket Baked Potatoes', ingredients: ['2 lb brisket']};
  assert.equal(scaling.modeFor(source), 'weight');
  assert.match(scaling.scalePlan(source, {mode: 'potatoes', potatoes: 2}, null).error, /different scaling input/);
});

test('invalid plans and zero denominators have explicit failures', () => {
  assert.equal(scaling.validPlan({mode: 'birds', birds: 0, sizeLb: 2}), false);
  assert.equal(scaling.number('12/0'), null);
});

test('two-digit numerators work in simple and mixed fractions', () => {
  assert.equal(scaling.number('12/16'), 0.75);
  assert.equal(scaling.number('2 12/16'), 2.75);
  const [measure] = scaling.parseMeasurements('12/16 cup basil');
  assert.equal(measure.low, 0.75);
});

test('chili prevents duplicate ranges and retains the fixed retail size when scaling down', () => {
  const source = {
    docId: 'example-chili',
    ingredients: ['2–2½ lb brisket', '2 standard 15 oz cans black beans', '3 cups beef stock (start with 2 cups)', '1 cup tomatoes (360 g)'],
    steps: [{text: 'Add 2 cups stock and 360 g tomatoes.'}]
  };
  const out = scaling.scalePlan(source, {mode: 'weight', weight: 2}, {min: 2, max: 2.5}).recipe;
  assert.match(out.ingredients[3], /288–360 g/);
  assert.doesNotMatch(out.ingredients[3], /288–288/);
  assert.match(out.steps[0].text, /288–360 g/);
  assert.doesNotMatch(out.steps[0].text, /288–288/);
  assert.match(out.ingredients[1], /2 standard 15 oz cans/);
});

test('mixed count and measure cannot silently retain an unadjusted piece count', () => {
  const source = {ingredients: ['2 lb beef', '4 slices bacon (1 tsp reserved grease)', '3 eggs'], steps: []};
  const out = scaling.scalePlan(source, {mode: 'weight', weight: 4}, {min: 2, max: 2});
  assert.match(out.recipe.ingredients[1], /4 slices bacon \(2 tsp reserved grease\)/);
  assert.ok(out.warnings.some(w => w.includes('piece count') && w.includes('4 slices bacon')));
  assert.ok(out.warnings.some(w => w.includes('manual review') && w.includes('3 eggs')));
});

test('a malformed restored identity cannot crash rendering or pick a name-based profile', () => {
  assert.equal(scaling.modeFor({docId: {bad: true}, name: 'Whole Turkey'}), 'weight');
  assert.equal(scaling.modeFor({docId: 24, id: 'g-example-turkey'}), 'birds');
});

test('chili phase quantities follow ingredient measurements without stale warnings', () => {
  const source = {
    docId: 'example-chili', ingredients: [
      '2–2½ lb brisket', '2 Tbls tomato paste', '2 standard 15 oz cans black beans',
      '3 cups beef stock (start with 2 cups, reserve ½ cup)', '1½ cups crushed tomatoes (360 g)'
    ], steps: [
      {text: 'Set out 2 Tbls tomato paste, 2 cups stock and 1½ cups crushed tomatoes (about 360 g).'},
      {text: 'Stir for 10 seconds. Add 2 cups stock and ½ cup reserved stock as needed.'},
      {text: 'Add both drained and rinsed 15 oz cans of black beans. Simmer 30–40 minutes.'}
    ]
  };
  const scaled = scaling.scalePlan(source, {mode: 'weight', weight: 3.75}, {min: 2, max: 2.5});
  assert.equal(scaled.recipe.steps[0].text, 'Set out 3–3.75 Tbls tomato paste, 3–3.75 cups stock and 2.25–2.81 cups crushed tomatoes (about 540–675 g).');
  assert.equal(scaled.recipe.steps[1].text, 'Stir for 10 seconds. Add 3–3.75 cups stock and 0.75–0.94 cup reserved stock as needed.');
  assert.equal(scaled.recipe.steps[2].text, 'Add the 3–4 drained and rinsed 15 oz cans of black beans. Simmer 30–40 minutes.');
  assert.equal(scaled.warnings.length, 1);
  assert.match(scaled.warnings[0], /rounded up/);
  const ambiguous = {...source, steps: [{text: 'Add 4 cups stock. Simmer gently.'}]};
  const warnings = scaling.scalePlan(ambiguous, {mode: 'weight', weight: 3.75}, {min: 2, max: 2.5}).warnings;
  assert.ok(warnings.some(w => w.includes('Step 1, measurement 1 (4 cups)')));
  assert.ok(warnings.every(w => !w.includes('Simmer gently')));
});
