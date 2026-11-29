'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {scale,guide,parseMeasurements}=require('../recipe-scaling.js');
const wings={name:'Chicken wings',url:'https://docs.google.com/document/d/SYNTHETIC/edit',ingredients:['About 2.16 lb chicken wings','2¼ tsp kosher salt','½ tsp paprika','½–¾ tsp black pepper'],ingredientBlocks:[{kind:'heading',text:'Dry rub'},{kind:'ingredient',text:'About 2.16 lb chicken wings'},{kind:'ingredient',text:'2¼ tsp kosher salt'},{kind:'ingredient',text:'½ tsp paprika'},{kind:'ingredient',text:'½–¾ tsp black pepper'}],steps:[{text:'Mix 2¼ tsp kosher salt and ½ tsp paprika. Bake at 400°F for 45 minutes. Verify 165°F.',runs:[{text:'Mix ',bold:false},{text:'2¼ tsp kosher salt',bold:true},{text:' and ½ tsp paprika. Bake at 400°F for 45 minutes. Verify 165°F.',bold:false}]}],cookingBlocks:[{kind:'heading',text:'Oven cook'},{kind:'step',index:0}],timing:{prep:15,cook:45,total:60}};
test('updates ingredient quantities and matching step text, never original snapshot',()=>{
 const before=JSON.stringify(wings);
 const out=scale(wings,{min:2.16,max:2.16},8);
 assert.equal(out.error,undefined);
 assert.equal(out.changedIngredients,4);
 assert.equal(out.changedSteps,1);
 assert.match(out.recipe.ingredients[0],/8 lb chicken/);
 assert.match(out.recipe.ingredients[1],/8.33 tsp kosher salt/);
 assert.match(out.recipe.steps[0].text,/8.33 tsp kosher salt/);
 assert.match(out.recipe.steps[0].text,/1.85 tsp paprika/);
 assert.match(out.recipe.steps[0].text,/400°F for 45 minutes/);
 assert.match(out.recipe.steps[0].text,/165°F/);
 assert.ok(out.recipe.steps[0].runs.some(x=>x.bold&&x.text.includes('8.33 tsp')));
 assert.deepEqual(out.recipe.timing,wings.timing);
 assert.equal(JSON.stringify(wings),before);
 assert.equal(out.recipe.cookingBlocks[1].index,0);
});
test('more burgers require batches, not multiplied time or temperature',()=>{
 const r={name:'Hamburgers',ingredients:['2 lb ground beef','1 tsp kosher salt'],steps:[{text:'Cook burgers for 4 minutes per side to required doneness; use medium-high heat.'}],timing:{cook:8,total:20}};
 const out=scale(r,{min:2,max:2},6).recipe;
 assert.equal(out.scaleInfo.kind,'batch');
 assert.match(out.scaleInfo.message,/additional batches/);
 assert.equal(out.timing.cook,8);
 assert.match(out.steps[0].text,/4 minutes per side/);
});
test('brisket time can change but is never multiplied or invented',()=>{
 const r={name:'Whole brisket',ingredients:['8 lb whole brisket','2 Tbls kosher salt'],steps:[{text:'Smoke at 225°F until probe tender, allow 8–12 hours as a planning reference.'}],timing:{cook:[480,720]}};
 const out=scale(r,{min:8,max:8},13).recipe;
 assert.equal(out.scaleInfo.kind,'variable');
 assert.match(out.scaleInfo.message,/longer cook/);
 assert.deepEqual(out.timing.cook,[480,720]);
 assert.match(out.steps[0].text,/225°F/);
 assert.match(out.steps[0].text,/8–12 hours/);
});
test('wet-brine and curing quantities are not changed',()=>{
 const r={name:'Pork steaks',ingredientBlocks:[{kind:'ingredient',text:'2 lb pork steaks'},{kind:'heading',text:'Wet brine'},{kind:'ingredient',text:'2 Tbls kosher salt'},{kind:'heading',text:'Dry rub'},{kind:'ingredient',text:'½ tsp black pepper'},{kind:'ingredient',text:'¼ tsp curing salt'}],ingredients:['2 lb pork steaks','2 Tbls kosher salt','½ tsp black pepper','¼ tsp curing salt'],steps:[{text:'Check temperature 145°F.'}]};
 const out=scale(r,{min:2,max:2},4).recipe;
 assert.equal(out.ingredients[1],'2 Tbls kosher salt');
 assert.equal(out.ingredients[2],'1 tsp black pepper');
 assert.equal(out.ingredients[3],'¼ tsp curing salt');
 assert.ok(out.scaleWarnings.some(x=>/Wet-brine/.test(x)));
});
test('preserves steps, headings, indices, and source view with new quantities',()=>{
 const r={...wings,fullLines:[{text:'Master recipe original'}]};
 const out=scale(r,{min:2.16,max:2.16},8).recipe;
 assert.equal(out.steps.length,r.steps.length);
 assert.equal(out.cookingBlocks.length,r.cookingBlocks.length);
 assert.equal(out.fullLines,r.fullLines);
 assert.equal(out.steps[0].number,r.steps[0].number);
});
test('invalid scaling input does not fabricate a result',()=>{
 for(const weight of [0,NaN,Infinity,-2,201])assert.match(scale(wings,{min:2.16,max:2.16},weight).error,/invalid/);
 assert.match(scale(wings,null,8).error,/invalid/);
});
test('range scaling displays honest ranges rather than an arbitrary baseline',()=>{
 const r={name:'Pork shoulder steaks',ingredients:['3–4 lb pork steaks','2 Tbls paprika'],steps:[{text:'Season with 2 Tbls paprika.'}]};
 const out=scale(r,{min:3,max:4},8).recipe;
 assert.equal(out.ingredients[1],'4–5.33 Tbls paprika');
 assert.match(out.steps[0].text,/4–5.33 Tbls paprika/);
});

test('unsupported ingredient counts are flagged rather than silently misrepresented',()=>{
 const r={name:'Burger patties',ingredients:['2 lb ground beef','3 large eggs'],steps:[{text:'Shape patties and cook to the recommended temperature.'}]};
 const out=scale(r,{min:2,max:2},4);
 assert.equal(out.recipe.ingredients[1],'3 large eggs');
 assert.ok(out.warnings.some(w=>w.includes('3 large eggs')));
});

test('per-pound dry-brine salt is fully calculated in ingredients and cooking steps',()=>{
 const r={name:'Smoked pork shoulder steaks',ingredients:['3–4 lb pork shoulder steaks','Per lb: ½ tsp Morton or ¾ tsp Diamond Crystal kosher salt'],steps:[{text:'Per pound, use ½ tsp Morton or ¾ tsp Diamond Crystal kosher salt. Reduce for pre-salted pork.'}]};
 const out=scale(r,{min:3,max:4},8).recipe;
 assert.match(out.ingredients[1],/For 8 lb, use 4 tsp Morton or 6 tsp Diamond Crystal kosher salt/);
 assert.match(out.steps[0].text,/For 8 lb, use 4 tsp Morton or 6 tsp Diamond Crystal kosher salt/);
 assert.doesNotMatch(out.steps[0].text,/Per pound/);
 assert.match(out.steps[0].text,/Reduce for pre-salted pork/);
});

test('multi-bird weights are not distorted by total-weight scaling',()=>{
 const r={name:'Spatchcock Chicken',ingredients:['2 spatchcock chickens, 4–5 lb each','2 tsp paprika'],steps:[{text:'Season the two birds before roasting at 375°F.'}]};
 const out=scale(r,{min:8,max:10},15);
 assert.equal(out.recipe.ingredients[0],'2 spatchcock chickens, 4–5 lb each');
 assert.ok(out.warnings.some(w=>/Individual meat weights/.test(w)));
 assert.equal(out.recipe.steps[0].text,'Season the two birds before roasting at 375°F.');
});
