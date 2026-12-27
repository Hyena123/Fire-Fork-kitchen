const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// Run the shipped dashboard with a signed-out DOM and no network access.
function dashboard() {
  const elements = new Map();
  const classes = new Set();
  const document = {
    body: { classList: {
      toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); },
    } },
    addEventListener() {},
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, { classList: { toggle() {} }, replaceChildren() {} });
      return elements.get(id);
    },
  };
  const context = vm.createContext({ document, window: { addEventListener() {} } });
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = /\bsrc="([^"]+)"/.exec(attrs)?.[1];
    if (src && /^https?:/.test(src)) continue;
    const source = src ? fs.readFileSync(path.join(root, src.split('?')[0]), 'utf8') : body;
    vm.runInContext(source, context, { filename: src || 'index.html' });
  }
  return context;
}

function paragraph(content, style = 'NORMAL_TEXT', bullet) {
  const parts = typeof content === 'string' ? [[content]] : content;
  return { paragraph: {
    paragraphStyle: { namedStyleType: style },
    ...(bullet && { bullet: { listId: bullet } }),
    elements: parts.map(([text, bold]) => ({ textRun: { content: text, textStyle: { bold: !!bold } } })),
  } };
}

function tab(title, content, lists = {}) {
  return { tabProperties: { title, tabId: title }, documentTab: { body: { content }, lists } };
}

function syntheticRecipe() {
  return { tabs: [
    tab('Notes', [paragraph('Instructions'), paragraph('1. Obsolete action.')]),
    tab('Recipe', [
      paragraph('Who can eat it?', 'HEADING_2'),
      paragraph('Gluten-Free: verify broth label.'),
      paragraph('Ingredients', 'HEADING_2'),
      paragraph('Broth', 'HEADING_3'),
      { table: { tableRows: [{ tableCells: [
        { content: [paragraph('2 cups water')] }, { content: [paragraph('1 tsp dried mint')] },
      ] }] } },
      paragraph('Cooking steps', 'HEADING_2'),
      paragraph('Warm', 'HEADING_3'),
      paragraph([['Add '], ['1 tsp', true], [' mint & stir.']], 'NORMAL_TEXT', 'numbers'),
      paragraph('Keep the lid nearby.'),
      paragraph('Heat to 180°F for 3 minutes.', 'NORMAL_TEXT', 'numbers'),
      paragraph('Finish', 'HEADING_3'),
      paragraph('Serve <warm>.', 'NORMAL_TEXT', 'dots'),
    ], { numbers: { listProperties: { nestingLevels: [{ glyphType: 'DECIMAL' }] } } }),
  ] };
}

test('Recipe tab, nested table ingredients, dietary qualification and action sequence survive parsing', () => {
  const app = dashboard();
  const parsed = app.parseRecipeLines(app.getGoogleDocLines(syntheticRecipe()));
  assert.deepEqual(Array.from(parsed.ingredients), ['2 cups water', '1 tsp dried mint']);
  assert.deepEqual(Array.from(parsed.steps, s => [s.text, s.phase, s.number]), [
    ['Add 1 tsp mint & stir.', 'Warm', 1],
    ['Heat to 180°F for 3 minutes.', 'Warm', 2],
    ['Serve <warm>.', 'Finish', 1],
  ]);
  const source = parsed.fullLines.map(line => app.renderSourceLine(line)).join('');
  assert.match(source, /Gluten-Free: verify broth label/);
  assert.doesNotMatch(source, /Obsolete/);
  assert.match(app.renderIngredients(parsed), /<h3>Broth<\/h3>[\s\S]*2 cups water[\s\S]*1 tsp dried mint/);
});

test('method markup preserves phases, checkboxes, meaningful emphasis, notes and escaped text', () => {
  const app = dashboard();
  const parsed = app.parseRecipeLines(app.getGoogleDocLines(syntheticRecipe()));
  const markup = app.renderCookingSteps(parsed, { done: [1] });
  const inputs = [...markup.matchAll(/<input\b[^>]*>/g)].map(match => match[0]);
  assert.equal(inputs.length, 3);
  assert.deepEqual(inputs.map(input => /\bchecked\s+onchange/.test(input)), [false, true, false]);
  assert.match(markup, /<h3>Warm<\/h3>[\s\S]*<strong>1 tsp<\/strong> mint &amp; stir\./);
  assert.match(markup, /<\/label><p>Keep the lid nearby\.<\/p><label/);
  assert.match(markup, /<strong>180°F<\/strong> for <strong>3 minutes<\/strong>/);
  assert.match(markup, /<h3>Finish<\/h3>[\s\S]*Serve &lt;warm&gt;\./);
});

test('legacy flattened tabs and manual list markers keep exact action text and sequence', () => {
  const app = dashboard();
  const doc = { body: { content: [
    'Tab: Recipe', 'Ingredients', '1 cup water', 'Instructions',
    '1. Fill the cup.', '2) Set it down.', '• Cover the cup.',
    'Tab: Notes', 'Instructions', '1. Superseded direction.',
  ].map(text => paragraph(text)) } };
  const parsed = app.parseRecipeLines(app.getGoogleDocLines(doc));
  assert.deepEqual(Array.from(parsed.steps, step => app.stepLabel(step)), [
    'Fill the cup.', 'Set it down.', 'Cover the cup.',
  ]);
});

test('ambiguous tabs and a missing method are surfaced to the cook', async () => {
  const app = dashboard();
  assert.throws(() => app.getGoogleDocLines({ tabs: [tab('Old', []), tab('New', [])] }), /Recipe tab/);
  app.apiRead = async () => ({ body: { content: [paragraph('Ingredients'), paragraph('1 cup water')] } });
  await assert.rejects(app.loadGoogleDocument({ docId: 'synthetic-id' }), /No cooking steps/);
});

test('timing displays stated total, components and basis, including unknown durations', () => {
  const app = dashboard();
  const markup = app.renderRecipeTiming({ timing: { prep: 10, cook: 20, rest: 5, total: 35, basis: 'Synthetic estimate' } });
  assert.match(markup, /Total Time[\s\S]*35 min[\s\S]*Synthetic estimate/);
  assert.match(markup, /Prep[\s\S]*10 min[\s\S]*Cook[\s\S]*20 min[\s\S]*Rest \/ Wait[\s\S]*5 min/);
  assert.match(app.renderRecipeTiming({}), /Not specified/);
});

test('only cooking steps automatically emphasize unit quantities across text runs', () => {
  const app = dashboard();
  for (const quantity of ['1 1/2 cups', '½ tsp', '2–3 Tbls', '3/4 fl oz', '1.5 lb']) {
    const step = {
      text: 'Add ' + quantity + ' now.',
      runs: [{ text: 'Add ' + quantity.slice(0, 1) }, { text: quantity.slice(1) + ' now.' }],
    };
    const rendered = app.renderRecipeStep(step).replace(/<\/strong><strong>/g, '');
    assert.equal(rendered, 'Add <strong>' + quantity + '</strong> now.');
    const ingredient = app.renderIngredients({ ingredients: [quantity + ' water'] });
    assert.doesNotMatch(ingredient, /<strong>/);
  }
});

test('an explicitly archival tab cannot supply cooking instructions, including flattened legacy docs', async () => {
  const app = dashboard();
  const method = [paragraph('Instructions'), paragraph('1. An archived action.')];
  for (const title of ['Notes', 'Recipe Notes', 'Version History', 'Historical Research', 'Archive']) {
    for (const doc of [
      { tabs: [tab(title, method)] },
      { body: { content: [paragraph('Tab: ' + title), ...method] } },
    ]) {
      app.apiRead = async () => doc;
      await assert.rejects(app.loadGoogleDocument({ docId: 'synthetic-id' }), /Recipe tab|No cooking steps/);
    }
  }
  for (const title of ['', 'Tab 1', 'Sample dish']) {
    const parsed = app.parseRecipeLines(app.getGoogleDocLines({ tabs: [tab(title, method)] }));
    assert.equal(parsed.steps.length, 1);
  }
});

test('optional cut guidance follows the measured ingredient through renames and unknown cuts', () => {
  const app = dashboard();
  app.window.FireForkMeatCalculator = true;
  app.active = () => ({});
  app.document.querySelector = () => ({});
  app.document.getElementById('meatCalc').showModal = () => {};
  app.document.getElementById('meatCalcActual').focus = () => {};
  for (const [ingredient, expected] of [
    ['2 lb pork shoulder steaks', 'pork-steak'], ['2 lb chicken wings', 'chicken-wings'],
    ['2 lb brisket', 'brisket'], ['2 lb salmon', 'other'], ['water', 'other'],
  ]) {
    for (const name of ['Old Title', 'Rename mentions brisket and pork steak']) {
      app.recipe = () => ({ name, ingredients: [ingredient] });
      app.openMeatCalculator();
      assert.equal(app.document.getElementById('meatCalcCut').value, expected);
    }
  }
});

test('saved plans that cannot be applied keep original quantities and offer explicit recovery', () => {
  const app = dashboard();
  const { createEngine, profileKey } = require('../recipe-scaling.js');
  const engine = createEngine({ [profileKey('sample-bird')]: 'chicken' });
  app.FireForkRecipeScaling = app.window.FireForkRecipeScaling = engine;
  const source = { docId: 'sample-bird', ingredients: ['2 tsp salt'], steps: [] };
  const weight = { docId: 'sample-weight', ingredients: ['2 lb beef', '2 tsp salt'], steps: [] };
  const birds = { mode: 'birds', birds: 2, sizeLb: 4 };
  for (const [snapshot, scale] of [
    [source, birds], [source, { mode: 'weight', weight: 4 }], [source, { weight: 4 }],
    [weight, birds], [weight, { mode: 'weight', weight: 250 }],
    [{ ...weight, ingredients: ['water'] }, { weight: '4' }],
  ]) {
    const cook = { snapshot, scale, done: [0], notes: 'sample' };
    const before = JSON.stringify(cook);
    assert.equal(app.effectiveRecipe(cook), snapshot);
    const markup = app.renderScalingControl(cook);
    assert.match(markup, /Showing original quantities/);
    assert.match(markup, /Clear saved scaling plan/);
    assert.doesNotMatch(markup, /scaled-banner|adjusted below/);
    assert.equal(JSON.stringify(cook), before);
  }
  const cook = { snapshot: weight, scale: { weight: '4' } };
  const before = JSON.stringify(cook);
  assert.equal(app.recipeScalingPlan(cook).mode, 'weight');
  assert.match(app.renderScalingControl(cook), /scaled-banner/);
  assert.equal(JSON.stringify(cook), before);
  assert.doesNotMatch(app.renderScalingControl({ snapshot: weight }), /Clear saved scaling plan/);
});

test('rapid queued checklist changes persist, update progress, and retain live draft nodes', async () => {
  const app = dashboard();
  const cook = { id: 'sample', done: [], snapshot: { steps: ['Mix', 'Serve'] } };
  const state = { active: cook.id, cooks: [cook] };
  let stored = JSON.stringify(state);
  app.localStorage = { getItem: () => stored, setItem: (_, value) => { stored = value; } };
  app.navigator = { locks: { request: (_, callback) => callback() } };
  app.fixture = state;
  vm.runInContext("KEY='sample-user'; state=fixture", app);
  const boxes = [0, 1].map(step => {
    const label = { classList: { toggle(_, done) { label.done = done; } } };
    return { dataset: { step }, closest: () => label };
  });
  app.document.getElementById('cookingChecklist').querySelectorAll = () => boxes;
  let redraws = 0;
  const draft = app.document.getElementById('m');
  draft.value = '172';
  app.render = () => { redraws++; draft.value = ''; };
  await Promise.all([app.toggle(0, true), app.toggle(1, true), app.toggle(0, false)]);
  assert.deepEqual(JSON.parse(stored).cooks[0].done, [1]);
  assert.deepEqual(boxes.map(input => input.checked), [false, true]);
  assert.deepEqual(boxes.map(input => input.closest().done), [false, true]);
  assert.equal(app.document.getElementById('cookingProgress').textContent, '1/2');
  assert.equal(app.document.getElementById('m'), draft);
  assert.equal(draft.value, '172');
  assert.equal(redraws, 0);

  // Changing selected cook after queuing must never paint its sibling's checkmarks.
  app.document.getElementById('cookingProgress').textContent = 'another cook';
  const pending = app.toggle(0, true);
  vm.runInContext("state.active='another-cook'", app);
  await pending;
  assert.equal(app.document.getElementById('cookingProgress').textContent, 'another cook');
  assert.deepEqual(JSON.parse(stored).cooks[0].done, [1, 0]);

  // Signing out before the lock is acquired must skip both storage and DOM changes.
  vm.runInContext("state.active='sample'", app);
  const prior = stored;
  const departing = app.toggle(0, false);
  vm.runInContext('KEY=null', app);
  assert.equal(await departing, false);
  assert.equal(stored, prior);
  assert.equal(app.document.getElementById('cookingProgress').textContent, 'another cook');
});

test('PDF report survives native print return until the cook explicitly returns or confirms saving', async () => {
  const app = dashboard();
  const cook = { id: 'cook-sample', done: [], readings: [], notes: 'Draft <text>', started: 0,
    snapshot: { name: 'Test report', ingredients: ['1 tsp salt'], steps: ['Mix.'] } };
  app.fixture = { active: cook.id, cooks: [cook] };
  vm.runInContext("KEY='sample-owner'; state=fixture", app);
  const report = app.document.getElementById('printReport');
  report.replaceChildren = () => { report.innerHTML = ''; };
  const bodyClasses = new Set();
  app.document.body = { classList: { add: value => bodyClasses.add(value), remove: value => bodyClasses.delete(value) } };
  for (const id of ['printCookReport', 'openCookReport']) app.document.getElementById(id).focus = () => {};
  const finishButton = app.document.getElementById('confirmPrintedCook');
  let printCount = 0, finishCount = 0;
  app.window.print = () => { printCount++; };
  app.finish = async () => { finishCount++; return true; };
  app.confirm = () => false;

  await app.finishPDF();
  assert.equal(finishButton.hidden, true);
  await app.confirmPrintedCook();
  assert.equal(finishCount, 0);
  app.printCookReport();
  assert.equal(printCount, 1);
  assert.match(report.innerHTML, /Test report[\s\S]*1 tsp salt[\s\S]*Mix\.[\s\S]*Draft &lt;text&gt;/);
  assert.equal(bodyClasses.has('printingReport'), true);
  assert.equal(finishButton.hidden, false);
  assert.equal(finishCount, 0);
  app.returnToCook();
  assert.equal(bodyClasses.has('printingReport'), false);
  assert.equal(report.innerHTML, '');
  assert.equal(app.active().id, cook.id);

  await app.finishPDF();
  app.printCookReport();
  await app.confirmPrintedCook();
  assert.equal(finishCount, 0);
  assert.equal(report.innerHTML, '');

  await app.finishPDF();
  app.printCookReport();
  app.confirm = () => true;
  await app.confirmPrintedCook();
  assert.equal(finishCount, 1);
  assert.equal(report.innerHTML, '');

  await app.finishPDF();
  vm.runInContext("KEY='different-owner'", app);
  app.printCookReport();
  assert.equal(report.innerHTML, '');
  assert.equal(printCount, 3);
});

test('scaled shrimp cook renders fractions and keeps progress, source, report and handoff consistent', async () => {
  const app = dashboard();
  const {createEngine,profileKey} = require('../recipe-scaling.js');
  const engine=createEngine({[profileKey('synthetic-shrimp')]:'shrimp'});
  app.FireForkRecipeScaling=app.window.FireForkRecipeScaling=engine;
  const snapshot={docId:'synthetic-shrimp',name:'Synthetic shrimp',serve:'3',
    ingredients:['20–22 medium or large shrimp','½ tsp cumin','¼ tsp coriander','1 Tbls olive oil'],
    steps:[{text:'Pat the 20–22 medium or large shrimp dry.',number:1},{text:'Add ½ tsp cumin and ¼ tsp coriander.',number:2},{text:'Heat 1 Tbls olive oil. Cook for 2 minutes to 145°F.',number:1}],
    cookingBlocks:[{kind:'heading',text:'Prepare'},{kind:'step',index:0},{kind:'step',index:1},{kind:'heading',text:'Cook'},{kind:'step',index:2}],timing:{cook:2}};
  const cook={id:'synthetic-cook',snapshot,scale:{mode:'shrimp',people:2,shrimpEach:6,size:'medium'},done:[0],readings:[],notes:'saved draft',started:0};
  const before=JSON.stringify(cook);
  app.fixture={active:cook.id,cooks:[cook]};
  vm.runInContext("KEY='sample-owner'; state=fixture",app);
  const recipe=app.effectiveRecipe(cook);
  assert.deepEqual(Array.from(recipe.ingredients),['12 medium shrimp','¼ tsp cumin','⅛ tsp coriander','1¾ tsp olive oil']);
  const ingredients=app.renderIngredients(recipe), steps=app.renderCookingSteps(recipe,cook);
  assert.match(ingredients,/¼ tsp cumin/);assert.match(ingredients,/⅛ tsp coriander/);assert.match(ingredients,/1¾ tsp olive oil/);
  assert.match(steps,/<strong>¼ tsp<\/strong> cumin/);assert.match(steps,/<strong>⅛ tsp<\/strong> coriander/);assert.match(steps,/<strong>1¾ tsp<\/strong> olive oil/);
  assert.match(steps,/<strong>2 minutes<\/strong>/);assert.match(steps,/<strong>145°F<\/strong>/);
  assert.equal([...steps.matchAll(/type="checkbox"/g)].length,3);assert.equal(app.cookingProgress(recipe,cook),'1/3');
  assert.equal(JSON.stringify(cook),before);
  const report=app.document.getElementById('printReport');
  report.replaceChildren=()=>{report.innerHTML='';};
  app.document.body={classList:{add(){},remove(){}}};
  app.document.getElementById('printCookReport').focus=()=>{};
  app.document.getElementById('openCookReport').focus=()=>{};
  await app.finishPDF();
  assert.match(report.innerHTML,/¼ tsp cumin/);assert.match(report.innerHTML,/⅛ tsp coriander/);assert.match(report.innerHTML,/1¾ tsp olive oil/);
  app.returnToCook();
  let copied='',opened='';
  app.navigator={clipboard:{writeText:async text=>{copied=text;}}};
  app.alert=()=>{};app.window.open=url=>{opened=url;};
  app.document.getElementById('ask').value='next';
  await app.handoff();
  assert.match(copied,/¼ tsp cumin/);assert.match(copied,/⅛ tsp coriander/);assert.match(copied,/1¾ tsp olive oil/);
  assert.match(copied,/saved draft/);assert.equal(opened,'https://chatgpt.com/');
  assert.equal(JSON.stringify(cook),before);
});

test('signed-out homepage explains read access before sign-in and isolates its sample', () => {
  const app = dashboard();
  const el = id => app.document.getElementById(id);
  const page = el('main').innerHTML;
  assert.ok(app.document.body.classList.contains('welcome'));
  assert.match(page, /href="privacy.html"/);
  assert.match(page, /read-only access to all Google Sheets and Docs[\s\S]+Sign in with Google/);
  assert.match(page, /shared recipe index/);
  assert.match(page, /type="checkbox"/);
  assert.doesNotMatch(page, /data-step|toggle\(|localStorage/);
  assert.equal(el('newCook').hidden, true);
  app.connectGoogle();
  assert.match(el('welcomeFeedback').textContent, /loading or was blocked/);
  vm.runInContext("KEY = 'synthetic'; render()", app);
  assert.equal(app.document.body.classList.contains('welcome'), false);
  assert.match(el('main').innerHTML, /No active cooks/);
  assert.equal(el('newCook').hidden, false);
  vm.runInContext('KEY = null; render()', app);
  assert.equal(el('main').innerHTML, page);
  assert.match(html, /<meta name="google-site-verification"/);
});

test('qualified cook times retain their scope without making up a total', async () => {
  const app = dashboard();
  const inputs = [' 6–9 per batch ', '12 PER BATCH', '14', '4 - 6', '8-2 per batch', 'per batch', '3 per batch extra', '', '0'];
  app.apiRead = async () => ({ values: [
    ['Recipe','Google Doc','Cook Time (minutes)','Total Time (minutes)'],
    ...inputs.map((value,i)=>['Sample','https://docs.google.com/document/d/test-'+i+'/edit',value,''])
  ] });
  await app.loadGoogleIndex();
  const rows = vm.runInContext('remoteRecipes',app);
  const expected = ['6–9 min per batch','12 min per batch','14 min','4–6 min','Not specified','Not specified','Not specified','Not specified','0 min'];
  assert.equal(rows.length, expected.length);
  rows.forEach((row,i)=>{
    const html = app.renderRecipeTiming(JSON.parse(JSON.stringify(row)));
    assert.ok(html.includes('<span>Cook</span><span>'+expected[i]+'</span>'), 'cook case '+i);
    assert.match(html, /class="timing-total">Not specified</);
  });
  assert.equal(app.parseRecipeTime('6–9 per batch'),null);
  assert.match(app.renderRecipeTiming({...rows[0],scaleInfo:{}}),/Original recipe time.*6–9 min per batch/);
});

test('a planning subheading retains its prose separately from ingredients and cooking actions', async () => {
  const app = dashboard();
  const doc = {tabs:[tab('Recipe',[
    paragraph('Ingredients','HEADING_2'),
    paragraph('2 cups rice','NORMAL_TEXT','a'),
    paragraph('Batch planning','HEADING_3'),
    paragraph([['Use '],['3 trays',true],[' <max>.']]),
    paragraph('Leave space.'),
    paragraph('Finish','HEADING_3'),
    paragraph('1 lime','NORMAL_TEXT','b'),
    paragraph('Equipment','HEADING_3'),paragraph('Pan'),
    paragraph('Cooking steps','HEADING_2'),
    paragraph('Stir.','NORMAL_TEXT','c'),paragraph('Stir.','NORMAL_TEXT','c')
  ])]};
  const lines=app.getGoogleDocLines(doc), parsed=app.parseRecipeLines(lines);
  assert.deepEqual(Array.from(parsed.ingredients),['2 cups rice','1 lime']);
  const html=app.renderIngredients(parsed);
  assert.doesNotMatch(html, /Batch planning|3 trays/);
  assert.match(app.renderPlanningNotes(parsed), /<h2>Batch planning<\/h2>.*Use <strong>3 trays<\/strong> &lt;max&gt;.*Leave space\./s);
  assert.doesNotMatch(html, /<max>|Pan/);
  assert.equal((html.match(/class="step"/g)||[]).length,2);
  assert.equal(parsed.steps.length,2);
  const old={...parsed,readerVersion:'2026-11-23-step-fix',ingredients:['2 cups rice','Use 3 trays <max>.','Leave space.','1 lime']};
  delete old.batchNotes;
  const cook={id:'cook-test',snapshot:old,done:[1],readings:[],started:1,notes:'draft'};
  app.repairCookSnapshot(cook);
  assert.deepEqual(Array.from(old.ingredients),['2 cups rice','1 lime']);
  assert.deepEqual(Array.from(cook.done),[1]);
  assert.equal(cook.notes,'draft');
  old.timing={cook:[6,9],cookPerBatch:true};
  app.fixture={active:cook.id,cooks:[cook]};
  vm.runInContext("KEY='test';state=fixture",app);
  app.document.body={classList:{add(){},remove(){}}};
  app.document.getElementById('printCookReport').focus=()=>{};
  await app.finishPDF();
  const report=app.document.getElementById('printReport').innerHTML;
  assert.match(report,/Batch planning.*3 trays.*Leave space\./s);
  assert.match(report,/6–9 min per batch/);
  let copied;
  app.navigator={clipboard:{writeText:async s=>{copied=s;}}};
  app.alert=()=>{};app.window.open=()=>{};
  await app.handoff();
  assert.match(copied,/Recipe ingredients: 2 cups rice; 1 lime\n/);
  assert.match(copied,/Batch planning: Use 3 trays <max>\. Leave space\./);
  assert.match(copied,/6–9 min per batch/);
});

test('a non-list ingredient remains visible, and a listed group is never treated as planning prose', () => {
  const app=dashboard();
  const parsed=app.parseRecipeLines(app.getGoogleDocLines({tabs:[tab('Recipe',[
    paragraph('Ingredients','HEADING_2'),paragraph('Glaze','HEADING_3'),
    paragraph('1 tsp syrup and 1 cup water'),paragraph('Batch planning','HEADING_3'),
    paragraph('3 pears','NORMAL_TEXT','list'),paragraph('Cooking steps','HEADING_2'),
    paragraph('Mix.','NORMAL_TEXT','actions')
  ])]}));
  assert.deepEqual(Array.from(parsed.ingredients),['1 tsp syrup and 1 cup water','3 pears']);
  assert.match(app.renderIngredients(parsed),/1 tsp syrup and 1 cup water/);
});
