// Offline check for the current native-list Kitchen template. Keep all inputs outside the repo.
// node tests/private-corpus.cjs /private/index-values.json /private/docs-directory
// Index JSON is a Sheets values response. Save each full Docs response as <documentId>.json.
// Reports only row numbers, counts and checks. New or ambiguous structures require review.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function sourceParagraphs(content, rows = []) {
  for (const item of content || []) {
    if (item.paragraph) {
      const p = item.paragraph;
      const runs = (p.elements || []).flatMap(e => e.textRun ? [e.textRun] : []);
      const raw = runs.map(run => run.content).join('');
      const text = raw.trim();
      if (text) {
        const bold = runs.flatMap(run => Array(run.content.length).fill(!!run.textStyle?.bold));
        const start = raw.length - raw.trimStart().length;
        rows.push({ text, bold: bold.slice(start, start + text.length), listed: !!p.bullet,
          style: p.paragraphStyle?.namedStyleType, bullet: p.bullet });
      }
    }
    for (const row of item.table?.tableRows || [])
      for (const cell of row.tableCells || []) sourceParagraphs(cell.content, rows);
  }
  return rows;
}

function decode(text) {
  return text.replace(/&(amp|lt|gt|quot|#39);/g, (_, key) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[key]);
}

function visible(markup) {
  return decode(markup.replace(/<[^>]+>/g, ''));
}

function markupRuns(markup) {
  let strong = false;
  const text = [], bold = [];
  for (const token of markup.split(/(<[^>]+>)/)) {
    if (token === '<strong>') strong = true;
    else if (token === '</strong>') strong = false;
    else if (!token.startsWith('<')) {
      const value = decode(token);
      text.push(value);
      bold.push(...Array(value.length).fill(strong));
    }
  }
  return { text: text.join(''), bold };
}

function auditDoc(app, doc) {
  const tabs = [];
  function visit(tab) { tabs.push(tab); (tab.childTabs || []).forEach(visit); }
  (doc.tabs || []).forEach(visit);
  const matches = tabs.filter(t => (t.title || t.tabProperties?.title) === 'Recipe');
  if (matches.length !== 1) throw Error('Recipe tab selection');
  const native = matches[0].documentTab || matches[0];
  const rows = sourceParagraphs(native.body.content);
  const ingredientStart = rows.findIndex(r => /^Ingredients(?:\s*\(\d+\))?$/.test(r.text));
  const methodStart = rows.findIndex(r => r.text === 'Cooking steps');
  if (ingredientStart < 0 || methodStart <= ingredientStart) throw Error('review template headings');
  const ingredients = rows.slice(ingredientStart+1, methodStart).filter(r => r.listed);
  const method = rows.slice(methodStart+1);
  const actions = method.filter(r => r.listed);
  if (!ingredients.length || !actions.length) throw Error('review native lists');
  const parsed = app.parseRecipeLines(app.getGoogleDocLines(doc));
  const failures = new Set();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(rows.map(r=>r.text), Array.from(parsed.fullLines, r=>r.text))) failures.add('Recipe tab text/order');
  if (!same(ingredients.map(r=>r.text), Array.from(parsed.ingredients))) failures.add('ingredient text/order');
  if (!same(actions.map(r=>r.text), Array.from(parsed.steps, r=>r.text))) failures.add('action text/order');
  const ingredientHtml = app.renderIngredients(parsed);
  const methodHtml = app.renderCookingSteps(parsed, {done:[]});
  const renderedIngredients = [...ingredientHtml.matchAll(/<div class="step">([\s\S]*?)<\/div>/g)].map(m=>m[1]);
  const renderedActions = [...methodHtml.matchAll(/<label\b[^>]*>[\s\S]*?<span>([\s\S]*?)<\/span><\/label>/g)].map(m=>m[1]);
  if ((methodHtml.match(/type="checkbox"/g)||[]).length !== actions.length) failures.add('checkbox count');
  const phases = method.filter(r=>r.style === 'HEADING_3');
  if (!same(phases.map(r=>r.text), [...methodHtml.matchAll(/<h3>([\s\S]*?)<\/h3>/g)].map(m=>visible(m[1])))) failures.add('method headings');
  function compareRuns(expected, rendered, field) {
    if (expected.length !== rendered.length) { failures.add(field+' count'); return; }
    expected.forEach((row,i) => {
      const out = markupRuns(rendered[i]);
      if (out.text !== row.text) failures.add(field+' display text');
      if (row.bold.some((set,j)=>set && !out.bold[j])) failures.add(field+' source emphasis');
    });
  }
  compareRuns(ingredients, renderedIngredients, 'ingredient');
  compareRuns(actions, renderedActions, 'action');
  rows.forEach((row,i) => {
    const out = markupRuns(app.renderSourceLine(parsed.fullLines[i]));
    const prefix = out.text.endsWith(row.text) ? out.text.length-row.text.length : -1;
    if (prefix < 0 || row.bold.some((set,j)=>set && !out.bold[j+prefix])) failures.add('original recipe text/emphasis');
  });
  return {ingredients: ingredients.length, actions: actions.length, headings: phases.length, failures: [...failures]};
}

function auditIndex(app, values, getDoc) {
  const [header,...rows] = values;
  const name = header.indexOf('Recipe'), link = header.indexOf('Google Doc');
  if (name < 0 || link < 0) throw Error('index headers');
  const results = [], seen = new Set();
  rows.forEach((row,i) => {
    if (!row[name]) return;
    const id = /^https:\/\/docs\.google\.com\/document\/d\/([\w-]+)(?:\/|$)/.exec(row[link] || '')?.[1];
    if (!id || seen.has(id)) {results.push({row:i+2,failures:['missing or duplicate Doc ID']});return;}
    seen.add(id);
    try {
      const doc = getDoc(id);
      if (doc.documentId !== id) throw Error('document ID mismatch');
      results.push({row:i+2,...auditDoc(app,doc)});
    } catch {results.push({row:i+2,failures:['unavailable document or unsupported template']});}
  });
  if (!results.length) throw Error('empty index');
  return results;
}

if (require.main === module) {
  const [indexPath, docsPath] = process.argv.slice(2);
  if (!indexPath || !docsPath) throw Error('Supply private Sheets values JSON and private Docs JSON directory.');
  const html = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  const element = { classList:{ toggle(){} }, replaceChildren(){} };
  const document = {
    body: { classList: { toggle(){} } },
    addEventListener(){},
    getElementById(){return element;}
  };
  const app = vm.createContext({document,window:{addEventListener(){}}});
  for(const [,attrs,body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = /\bsrc="([^"]+)"/.exec(attrs)?.[1];
    if(src && /^https?:/.test(src)) continue;
    vm.runInContext(src ? fs.readFileSync(path.join(__dirname,'..',src.split('?')[0]),'utf8') : body, app);
  }
  const {values} = JSON.parse(fs.readFileSync(indexPath,'utf8'));
  const results = auditIndex(app,values,id=>JSON.parse(fs.readFileSync(path.join(docsPath,id+'.json'),'utf8')));
  console.log(JSON.stringify(results));
  process.exitCode = results.some(r=>r.failures.length) ? 1 : 0;
}
module.exports = { auditIndex, auditDoc };
