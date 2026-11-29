'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const scaling=require('../recipe-scaling.js');

test('bird count and each-bird size update source quantities and steps',()=>{
 const source={
  name:'Big Joe Spatchcock Chicken — Two Birds',
  ingredients:['2 spatchcock chickens, 4–5 lb each','2 tsp Hungarian sweet paprika','Salt for dry brining (quantity not recorded)'],
  steps:[{text:'Salt both chickens. Roast at 375–400°F for 45–65 min. Verify 165°F.'}],
  cookingBlocks:[{kind:'step',index:0}],timing:{cook:[45,65]}
 };
 const original=JSON.stringify(source);
 const defaults=scaling.planningDefaults(source);
 assert.equal(scaling.modeFor(source),'birds');
 assert.equal(defaults.birds,2);
 assert.equal(defaults.sizeLb,4.5);
 const output=scaling.scalePlan(source,{mode:'birds',birds:3,sizeLb:5},{min:8,max:10});
 assert.equal(output.error,undefined);
 assert.match(output.recipe.ingredients[0],/^3 spatchcock chickens, 5 lb each$/);
 assert.match(output.recipe.steps[0].text,/Salt all 3 birds/);
 assert.match(output.recipe.steps[0].text,/375–400°F for 45–65 min. Verify 165°F/);
 assert.deepEqual(output.recipe.timing,source.timing);
 assert.deepEqual(output.recipe.cookingBlocks,source.cookingBlocks);
 assert.match(output.warnings.join(' '),/cooker\/grate capacity/);
 assert.match(output.warnings.join(' '),/dry-brine salt amount is not recorded/i);
 assert.equal(JSON.stringify(source),original);
});

test('whole turkey uses individual bird size, never total weight as per-bird weight',()=>{
 const source={name:'Thanksgiving Turkey — Big Joe III SlōRoller',
  ingredients:['1 fully thawed whole turkey, approximately 19.78 lb','4 Tbls Diamond Crystal kosher salt'],
  steps:[{text:'Pat the turkey dry. Place the bird breast-up. Verify 165°F in all thick sections.'}]};
 const plan={mode:'birds',birds:2,sizeLb:14};
 const output=scaling.scalePlan(source,plan,{min:19.78,max:19.78});
 assert.match(output.recipe.ingredients[0],/^2 fully thawed whole turkeys, approximately 14 lb each$/);
 assert.match(output.recipe.steps[0].text,/Pat each turkey dry/);
 assert.match(output.recipe.steps[0].text,/165°F/);
 assert.ok(output.recipe.ingredients[1].includes('Diamond Crystal kosher salt'));
});

test('potato or person count drives all measurable brisket and topping amounts',()=>{
 const source={name:'Loaded Brisket Baked Potatoes',serve:'3',timing:{cook:75},
  ingredients:['3 large russet potatoes','1 Tbls olive oil','¾ tsp Diamond Crystal kosher salt','¾–1 lb cooked smoked brisket','½ cup beef stock','¾ cup cheddar'],
  steps:[{text:'Scrub 3 large russet potatoes. Coat with 1 Tbls olive oil. Bake at 350°F for 75 minutes.'},{text:'Warm ¾–1 lb smoked brisket with ½ cup stock until 165°F.'}]};
 assert.equal(scaling.modeFor(source),'potatoes');
 const output=scaling.scalePlan(source,{mode:'potatoes',potatoes:6},{min:.75,max:1});
 assert.equal(output.recipe.ingredients[0],'6 large russet potatoes');
 assert.equal(output.recipe.ingredients[3],'1.5–2 lb cooked smoked brisket');
 assert.equal(output.recipe.ingredients[4],'1 cup beef stock');
 assert.equal(output.recipe.serve,'6');
 assert.match(output.recipe.steps[0].text,/Scrub 6 large russet potatoes/);
 assert.match(output.recipe.steps[0].text,/350°F for 75 minutes/);
 assert.match(output.recipe.steps[1].text,/165°F/);
 assert.equal(output.recipe.timing.cook,75);
 assert.equal(output.recipe.scaleInfo.kind,'batch');
});

test('medium shrimp per person adjusts whole recipe and per-batch cooking instructions',()=>{
 const source={name:'Lime & Ember Shrimp',serve:'3',timing:{cook:4},
  ingredients:['18–24 medium or large shrimp, peeled and deveined','1 Tbls garlic-infused olive oil','1 Tbls butter (or vegan butter)','½ lime, for juice','½ tsp Hungarian sweet paprika','½ tsp Diamond Crystal kosher salt'],
  steps:[{text:'Pat the 18–24 shrimp dry.'},{text:'Add 1 Tbls garlic-infused olive oil and 1 Tbls butter (or vegan butter).'},{text:'Sear for 1½–2 minutes and verify 145°F.'},{text:'Add juice from ½ lime.'}]};
 const defaults=scaling.planningDefaults(source);
 assert.deepEqual({people:defaults.people,each:defaults.shrimpEach,size:defaults.size},{people:3,each:7,size:'medium'});
 const output=scaling.scalePlan(source,{mode:'shrimp',people:4,shrimpEach:8,size:'medium'},null);
 assert.equal(output.error,undefined);
 assert.equal(output.recipe.ingredients[0],'32 medium shrimp, peeled and deveined');
 assert.match(output.recipe.ingredients[3],/about ¾ lime/);
 assert.match(output.recipe.steps[1].text,/1.52 Tbls garlic-infused olive oil and 1.52 Tbls butter/);
 assert.match(output.recipe.steps[0].text,/Pat the 32 medium shrimp dry/);
 assert.match(output.recipe.steps[2].text,/1½–2 minutes and verify 145°F/);
 assert.match(output.recipe.steps[3].text,/about ¾ lime/);
 assert.equal(output.recipe.timing.cook,4);
 assert.equal(output.recipe.serve,'4');
 assert.equal(output.recipe.scaleInfo.kind,'batch');
});

test('bad inputs, count overflow, and wrong recipe modes are rejected',()=>{
 const shrimp={name:'Lime & Ember Shrimp',ingredients:['18–24 medium or large shrimp']};
 assert.equal(scaling.validPlan({mode:'shrimp',people:30,shrimpEach:30,size:'medium'}),false);
 assert.equal(scaling.validPlan({mode:'birds',birds:0,sizeLb:5}),false);
 assert.equal(scaling.validPlan({mode:'potatoes',potatoes:2.5}),false);
 assert.match(scaling.scalePlan(shrimp,{mode:'potatoes',potatoes:3},null).error,/different scaling input/);
 assert.match(scaling.scalePlan(shrimp,{mode:'shrimp',people:4,shrimpEach:8,size:'jumbo'},null).error,/valid counts/);
});


test('retail package size remains 15 oz instead of becoming a fictitious can size',()=>{
 const source={name:'Oven-Braised Brisket Chili',
  ingredients:['2–2½ lb cooked smoked brisket','2 standard 15 oz cans plain black beans','2 Tbls tomato paste'],
  steps:[{text:'Add 2 standard 15 oz cans plain black beans.'},{text:'Warm to 165°F.'}]};
 const out=scaling.scale(source,{min:2,max:2.5},5);
 assert.equal(out.recipe.ingredients[0],'5 lb cooked smoked brisket');
 assert.equal(out.recipe.ingredients[1],'2 standard 15 oz cans plain black beans');
 assert.match(out.warnings.join(' '),/Package count must be checked separately/);
 assert.match(out.recipe.steps[0].text,/15 oz cans/);
 assert.match(out.recipe.steps[1].text,/165°F/);
});


test('chili stock, tomatoes and standard can count stay consistent with steps',()=>{
 const source={name:'Oven-Braised Brisket Chili',serve:'7 bowls',
 ingredients:['2–2½ lb cooked smoked brisket','2½ cups homemade beef stock, divided (start with 2 cups; add remaining ½ cup as needed)','1½ cups crushed tomatoes (about 360 g)','2 standard 15 oz cans plain black beans','2 Tbls tomato paste'],
 steps:[{text:'Set out 2 Tbls tomato paste, 2 cups stock and 1½ cups crushed tomatoes (about 360 g).'},
 {text:'Drain and rinse 2 cans black beans (15 oz each).'},
 {text:'Add 2 cups stock and 1½ cups crushed tomatoes (about 360 g).'},
 {text:'Add up to ½ cup reserved stock as needed.'},
 {text:'Divide among 7 bowls. Check 165°F.'}]};
 const original=JSON.stringify(source);
 const out=scaling.scalePlan(source,{mode:'weight',weight:3.75},{min:2,max:2.5});
 assert.equal(out.error,undefined);
 assert.match(out.recipe.ingredients.join(' '),/3–4 standard 15 oz cans/);
 assert.match(out.recipe.steps[0].text,/3–3.75 cups stock/);
 assert.match(out.recipe.steps[0].text,/540–675 g/);
 assert.match(out.recipe.steps[1].text,/3–4 cans black beans \(15 oz each\)/);
 assert.match(out.recipe.steps[3].text,/0.75–0.94 cup reserved stock/);
 assert.doesNotMatch(out.recipe.steps[4].text,/divide among 7 bowls/i);
 assert.match(out.recipe.steps[4].text,/165°F/);
 assert.deepEqual(source,JSON.parse(original));
});

test('tilapia fillet count and size adjust coating without changing doneness',()=>{
 const source={name:'Lime & Ember Tilapia — Approved',serve:'3 servings',
 ingredients:['3 tilapia fillets (5–7 oz each)','3 Tbls mayonnaise','1½ tsp yellow mustard','1 lime, for finishing'],
 steps:[{text:'Pat tilapia fillets dry.'},{text:'Bake at 425°F for 10–12 minutes, until 145°F.'}]};
 assert.equal(scaling.modeFor(source),'tilapia');
 assert.deepEqual(scaling.planningDefaults(source).fillets,3);
 const out=scaling.scalePlan(source,{mode:'tilapia',fillets:5,sizeOz:7},{min:.938,max:1.313});
 assert.equal(out.error,undefined);
 assert.equal(out.recipe.ingredients[0],'5 tilapia fillets (7 oz each)');
 assert.match(out.recipe.ingredients[1],/5.83 Tbls mayonnaise/);
 assert.equal(out.recipe.ingredients[3],'1 lime, for finishing');
 assert.match(out.recipe.steps[1].text,/425°F for 10–12 minutes, until 145°F/);
 assert.equal(out.recipe.serve,'5');
 assert.equal(scaling.validPlan({mode:'tilapia',fillets:0,sizeOz:7}),false);
});
