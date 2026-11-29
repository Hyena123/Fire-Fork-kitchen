'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const core=require('../meat-calculator-core.js');
const scripts=[...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)].map(x=>x[1]).filter(x=>x.trim());
test('inline dashboard scripts remain valid JavaScript',()=>scripts.forEach(s=>assert.doesNotThrow(()=>new vm.Script(s))));
test('calculator is wired into cook dashboard without changing saved data schema',()=>{
 assert.match(html,/meat-calculator-core\\.js/);
 assert.match(html,/onclick="openMeatCalculator\\(\\)"/);
 assert.match(html,/id="meatCalc"/);
 assert.match(html,/function updateMeatCalculator\\(/);
 assert.match(html,/function repairCookSnapshot\\(/);
 assert.match(html,/function recoverCooks\\(/);
 assert.match(html,/function renderCookingSteps\\(/);
 assert.match(html,/function renderRecipeTiming\\(/);
 assert.match(html,/spreadsheets\\.readonly/);
 assert.match(html,/documents\\.readonly/);
});
const script=scripts[scripts.length-1];
const start=script.indexOf('const meatCalcFractions='),end=script.indexOf('function openMeatCalculator(',start);
assert.ok(start>=0 && end>start,'Calculator helpers must exist');
const sandbox={};
vm.runInNewContext(script.slice(start,end)+';this.helpers={meatCalcAmount,meatCalcSeasonings};',sandbox);
const {meatCalcAmount,meatCalcSeasonings}=sandbox.helpers;
test('parses explicit whole and fraction amounts, skips ambiguous fractions',()=>{
 assert.equal(meatCalcAmount('1½'),1.5);
 assert.equal(meatCalcAmount('¼'),0.25);
 assert.equal(meatCalcAmount('1 ½'),1.5);
 assert.equal(meatCalcAmount('2.5'),2.5);
 assert.equal(meatCalcAmount('1/2'),null);
});
test('scales only explicit spice measures, never salt or oil',()=>{
 const ingredients=['½ tsp Hungarian sweet paprika','1 tsp cumin','4 Tbls Diamond Crystal kosher salt','2 Tbls garlic-infused olive oil','⅛ tsp pepper'];
 const items=meatCalcSeasonings({ingredients});
 assert.equal(items.length,3);
 assert.deepEqual(items.map(x=>x.name),['Hungarian sweet paprika','cumin','pepper']);
 const r=core.scaleSeasonings(items,2,4);
 assert.equal(r.error,null);
 assert.deepEqual(r.items.map(x=>x.amount),[1,2,0.25]);
});
test('HTML injection payload in spice labels cannot reach unescaped HTML construction',()=>{
 assert.match(script,/esc\\(x\\.name\\)/);
 assert.match(script,/esc\\(x\\.unit\\)/);
 assert.match(script,/esc\\(guide\\.error\\|\\|guide\\.message\\)/);
});
test('meat guidance never automatically scales cooking duration',()=>{
 assert.match(core.cookingGuidance('brisket',1).message,/not to a formula/);
 assert.match(html,/Cooking duration is not scaled by weight/);
});
