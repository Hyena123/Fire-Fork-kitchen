'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const core=require('../meat-calculator-core.js');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(x=>x[1]).filter(x=>x.trim());
test('inline dashboard scripts remain valid JavaScript',()=>scripts.forEach(s=>assert.doesNotThrow(()=>new vm.Script(s))));
test('calculator is wired into cook dashboard without changing saved data schema',()=>{
 assert.match(html,/meat-calculator-core\.js/);
 assert.match(html,/onclick="applyRecipeScale\(\)"/);
 assert.match(html,/id="recipeScaleWeight"/);
 assert.match(html,/function effectiveRecipe\(/);
 assert.match(html,/function repairCookSnapshot\(/);
 assert.match(html,/function recoverCooks\(/);
 assert.match(html,/function renderCookingSteps\(/);
 assert.match(html,/function renderRecipeTiming\(/);
 assert.match(html,/recipe-scaling\.js/);
 assert.match(html,/spreadsheets\.readonly/);
 assert.match(html,/documents\.readonly/);
});
const script=scripts[scripts.length-1];
const start=script.indexOf('const meatCalcFractions='),end=script.indexOf("document.addEventListener('visibilitychange'",start);
assert.ok(start>=0 && end>start,'Calculator helpers must exist');
const sandbox={};
sandbox.FireForkMeatCalculator=core;
vm.runInNewContext(script.slice(start,end)+';this.helpers={meatCalcAmount,meatCalcRange,meatCalcReference,meatCalcSeasonings,meatCalcScale};',sandbox);
const {meatCalcAmount,meatCalcRange,meatCalcReference,meatCalcSeasonings,meatCalcScale}=sandbox.helpers;
test('parses explicit whole and fraction amounts, skips ambiguous fractions',()=>{
 assert.equal(meatCalcAmount('1½'),1.5);
 assert.equal(meatCalcAmount('¼'),0.25);
 assert.equal(meatCalcAmount('1 ½'),1.5);
 assert.equal(meatCalcAmount('2.5'),2.5);
 assert.equal(meatCalcAmount('1/2'),0.5);
});
test('reads recipe starting weight instead of asking the user',()=>{
 assert.equal(meatCalcReference({ingredients:['About 2.16 lb chicken wings']}).min,2.16);
 const pair=meatCalcReference({ingredients:['2 spatchcock chickens, 4–5 lb each']});
 assert.deepEqual(Array.from([pair.min,pair.max]),[8,10]);
 const turkey=meatCalcReference({ingredients:['1 fully thawed whole turkey, approximately 19.78 lb']});
 assert.equal(turkey.min,19.78);
 assert.equal(meatCalcReference({ingredients:['Brisket (weight not specified)']}),null);
});
test('scales measured dry rub salt, but excludes wet brine salt and oil',()=>{
 const r={ingredients:['About 2.16 lb chicken wings','2¼ tsp kosher salt','½ tsp paprika','½–¾ tsp black pepper','2 Tbls oil']};
 const items=meatCalcSeasonings(r),scaled=meatCalcScale(items,meatCalcReference(r),8);
 assert.equal(items.length,3);
 assert.deepEqual(Array.from(items,x=>x.name),['kosher salt','paprika','black pepper']);
 assert.equal(scaled.error,undefined);
 assert.equal(scaled.items[0].min,8.33);
 assert.equal(scaled.items[2].max,2.78);
 const wet={name:'Pork',ingredientBlocks:[{kind:'ingredient',text:'2 lb pork steaks'},{kind:'heading',text:'Wet brine'},{kind:'ingredient',text:'2 Tbls salt'},{kind:'heading',text:'Dry rub'},{kind:'ingredient',text:'½ tsp kosher salt'}]};
 assert.deepEqual(Array.from(meatCalcSeasonings(wet),x=>x.amount),[0.5]);
});
test('uses explicit per-pound dry-brine salt rates without double-scaling',()=>{
 const r={ingredients:['3–4 lb pork shoulder steaks','Per lb: ½ tsp Morton or ¾ tsp Diamond Crystal kosher salt','2 tablespoons sweet Hungarian paprika']};
 const items=meatCalcSeasonings(r),out=meatCalcScale(items,meatCalcReference(r),8);
 assert.equal(items.length,3);
 assert.match(items[0].name,/Morton kosher salt/);
 assert.match(items[1].name,/Diamond Crystal kosher salt/);
 assert.equal(out.items[0].min,4);
 assert.equal(out.items[1].min,6);
 assert.equal(out.items[2].min,4);
 assert.equal(out.items[2].max,5.33);
 assert.deepEqual(Array.from(meatCalcRange('1/2–3/4')),[0.5,0.75]);
});
test('UI escapes untrusted scaled instructions and warning strings',()=>{
 assert.match(script,/warnings\.map\(w=>'<p class="scale-warning">'\+esc\(w\)/);
 assert.match(script,/Original temperatures and doneness targets are unchanged/);
});
test('weight scaling preserves original cooking-time semantics',()=>{
 assert.match(core.cookingGuidance('brisket',1).message,/not to a formula/);
 assert.match(script,/Original cooking-time guidance remains in effect/);
});
test('scaling is inline and keeps the original recipe as the authoritative source',()=>{
 assert.match(html,/function renderScalingControl\(/);
 assert.match(html,/function applyRecipeScale\(/);
 assert.match(html,/function clearRecipeScale\(/);
 assert.match(html,/My meat weight \(lb\)/);
 assert.match(html,/Original meat:/);
 assert.doesNotMatch(html,/<dialog id="meatCalc"/);
 assert.doesNotMatch(html,/onclick="openMeatCalculator/);
 assert.match(html,/const c=active\(\),r=effectiveRecipe\(c\)/);
 assert.match(html,/const c=active\(\),r=effectiveRecipe\(c\),q=/);
 assert.match(html,/const r=effectiveRecipe\(c\), report=/);
});
