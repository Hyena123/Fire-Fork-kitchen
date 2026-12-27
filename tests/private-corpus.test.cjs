'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('offline corpus CLI boots the signed-out dashboard and checks a synthetic Doc', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'corpus-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const id = 'synthetic-doc';
  const index = path.join(dir, 'index.json');
  fs.writeFileSync(index, JSON.stringify({ values: [
    ['Recipe', 'Google Doc'],
    ['Synthetic', 'https://docs.google.com/document/d/' + id + '/edit']
  ] }));
  function paragraph(content, style = 'NORMAL_TEXT', listId) {
    return { paragraph: {
      paragraphStyle: { namedStyleType: style },
      ...(listId && { bullet: { listId } }),
      elements: [{ textRun: { content, textStyle: { bold: !!listId } } }]
    } };
  }
  const content = [
    paragraph('Ingredients', 'HEADING_2'),
    paragraph('1 cup water', 'NORMAL_TEXT', 'items'),
    paragraph('Cooking steps', 'HEADING_2'),
    paragraph('Prepare', 'HEADING_3'),
    paragraph('Stir for 1 minute.', 'NORMAL_TEXT', 'actions')
  ];
  const doc = { documentId: id, tabs: [
    { title: 'Notes', documentTab: { body: { content: [paragraph('Old note')] } } },
    { title: 'Recipe', documentTab: { body: { content } } }
  ] };
  const run = () => {
    fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(doc));
    return spawnSync(process.execPath, [path.join(__dirname, 'private-corpus.cjs'), index, dir],
      { encoding: 'utf8' });
  };
  const good = run();
  assert.equal(good.status, 0, good.stderr);
  assert.deepEqual(JSON.parse(good.stdout), [
    { row: 2, ingredients: 1, actions: 1, headings: 1, failures: [] }
  ]);
  // Never make a malformed template pass by ignoring unlisted ingredients.
  content.splice(2,0,paragraph('1 tsp syrup and 1 lime'));
  const unlisted = run();
  assert.equal(unlisted.status,1);
  assert.ok(JSON.parse(unlisted.stdout)[0].failures.includes('ingredient count'));
  content.splice(2,1,paragraph('1 tsp syrup','NORMAL_TEXT','items'),paragraph('1 lime','NORMAL_TEXT','items'));
  const repaired = run();
  assert.equal(repaired.status,0);
  assert.equal(JSON.parse(repaired.stdout)[0].ingredients,3);
  content.pop();
  const bad = run();
  assert.equal(bad.status, 1, bad.stderr);
  assert.ok(JSON.parse(bad.stdout)[0].failures.length);
  assert.doesNotMatch(bad.stdout, /Synthetic|synthetic-doc|1 cup water|Old note/);
});
