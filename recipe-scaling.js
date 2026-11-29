/* Fire-Fork Kitchen: derived per-cook recipe view. Authoritative snapshots are never modified. */
(function(root){
'use strict';
const fractions={'¼':.25,'½':.5,'¾':.75,'⅛':.125,'⅜':.375,'⅝':.625,'⅞':.875,'⅓':1/3,'⅔':2/3};
const quantity=String.raw`(?:\d+(?:\s+\d+)?\/\d+|\d+(?:\.\d+)?(?:\s*[¼½¾⅛⅜⅝⅞⅓⅔])?|[¼½¾⅛⅜⅝⅞⅓⅔])`;
const units=String.raw`(?:Tbls|tbsp|tablespoons?|tsp|teaspoons?|cups?|ounces?|oz|lbs?|pounds?|grams?|g|ml|liters?|quarts?|pints?|cloves?|cans?)`;
const measureRx=new RegExp('('+quantity+')(?:\\s*[-–—]\\s*('+quantity+'))?\\s*('+units+')\\b','gi');
const meatRx=/\b(?:meat|turkeys?|chickens?|wings?|drums?|brisket|pork|beef|steaks?|burgers?|patties|ribs?|shrimp|fish|salmon|tilapia|lamb)\b/i;
const saltRx=/\bsalt\b/i;
const unsafeRx=/\b(?:cure|curing|nitrite|nitrate|pink salt|prague powder)\b/i;
const wetRx=/\b(?:wet[\s-]*brine|brine liquid|soaking brine|brine solution)\b/i;
function number(s){
 const t=String(s).trim().replace(/(\d)\s+([¼½¾⅛⅜⅝⅞⅓⅔])/g,'$1$2');
 const m=/^(\d+(?:\.\d+)?)?([¼½¾⅛⅜⅝⅞⅓⅔])?$/.exec(t);
 if(m)return Number(m[1]||0)+(fractions[m[2]]||0)||null;
 const f=/^(\d+)?\s*(\d+)\/(\d+)$/.exec(t);
 if(f&&Number(f[3])>0)return Number(f[1]||0)+Number(f[2])/Number(f[3]);
 return null;
}
function fmt(n){return String(Number(n.toFixed(2)))}
function range(min,max){return fmt(min)+(max-min>.009?'–'+fmt(max):'')}
function normalizeUnit(u){
 const t=u.toLowerCase();
 if(/^(tbls|tbsp|tablespoon)/.test(t))return 'Tbls';
 if(/^(tsp|teaspoon)/.test(t))return 'tsp';
 if(/^cups?/.test(t))return 'cup';
 if(/^(lbs?|pounds?)/.test(t))return 'lb';
 if(/^(oz|ounce)/.test(t))return 'oz';
 if(/^(grams?|g)$/.test(t))return 'g';
 return t.replace(/s$/,'');
}
function parseMeasurements(text){
 const out=[];
 for(const m of String(text).matchAll(measureRx)){
  const lo=number(m[1]),hi=m[2]?number(m[2]):lo;
  if(lo!==null&&hi!==null&&lo>0&&hi>=lo)
   out.push({start:m.index,end:m.index+m[0].length,low:lo,high:hi,unit:normalizeUnit(m[3]),original:m[0],suffix:String(text).slice(m.index+m[0].length).trim()});
 }
 return out;
}
function richReplace(source,edits){
 const original=String(source.text??source),runs=Array.isArray(source.runs)&&source.runs.length?source.runs:[{text:original,bold:false}];
 const all=runs.map(r=>String(r.text||'')).join('');
 const base=all===original?all:original;
 const segments=[];let at=0;
 for(const r of (all===original?runs:[{text:original,bold:false}])){
  const end=at+String(r.text||'').length;segments.push({start:at,end,bold:!!r.bold});at=end;
 }
 const parts=[];const emit=(text,bold)=>{if(!text)return;if(parts.length&&parts.at(-1).bold===bold)parts.at(-1).text+=text;else parts.push({text,bold})};
 function copy(a,b){for(const r of segments){const from=Math.max(a,r.start),to=Math.min(b,r.end);if(to>from)emit(base.slice(from,to),r.bold)}}
 let pos=0;
 for(const e of edits.sort((a,b)=>a.start-b.start)){
  if(e.start<pos||e.end>original.length)continue;
  copy(pos,e.start);
  const bold=segments.find(r=>r.start<=e.start&&r.end>e.start)?.bold||false;
  emit(e.value,bold);pos=e.end;
 }
 copy(pos,original.length);
 return {text:parts.map(p=>p.text).join(''),runs:parts};
}
function guide(recipe,actual,ref){
 const n=String(recipe?.name||'').toLowerCase();
 let kind='unknown',message='Cooking time cannot be reliably recalculated from weight alone. Follow the original method and temperature checks.';
 if(/\b(brisket|whole turkey|pork shoulder|pork butt|pulled pork)\b/.test(n)){
  kind='variable';message='Larger or thicker cuts may need a longer cook, but time does not increase proportionally with weight. The original time is a reference only; use the specified internal-temperature and tenderness checks, and allow a scheduling buffer.';
 }else if(/\b(hamburgers?|burgers?|patty|patties|steaks?|chops?|wings?|drums?|shrimp)\b/.test(n)){
  kind='batch';message='With the same thickness and equipment temperature, cook each batch for the original time range. More meat may require additional batches, not longer time per piece. Check doneness for each batch.';
 }
 return {kind,message,originalTime:true,actualLb:actual,referenceLb:[ref.min,ref.max]};
}

function rateEdits(text,actual){
 if(!/\bper\s*(?:lb|pound)\b/i.test(text)||!saltRx.test(text)||unsafeRx.test(text))return [];
 const measurements=parseMeasurements(text).filter(x=>['tsp','Tbls'].includes(x.unit));
 if(!measurements.length)return [];
 const edits=measurements.map(m=>({start:m.start,end:m.end,value:range(m.low*actual,m.high*actual)+' '+m.unit}));
 const intro=/\bper\s*(?:lb|pound)\s*[:,]?\s*(?:use\s*)?/i.exec(text);
 if(intro)edits.push({start:intro.index,end:intro.index+intro[0].length,value:'For '+fmt(actual)+' lb, use '});
 return edits;
}
function scale(recipe,ref,actual){
 if(!recipe||!ref||!Number.isFinite(Number(actual))||Number(actual)<.1||Number(actual)>200||!(ref.min>0&&ref.max>=ref.min))return {error:'Recipe meat weight or chosen weight is invalid.'};
 const result={...recipe,ingredients:[],steps:[],ingredientBlocks:[],originalRecipe:recipe,scaleWarnings:[],scaleInfo:guide(recipe,Number(actual),ref)};
 const ingredientEntries=Array.isArray(recipe.ingredientBlocks)&&recipe.ingredientBlocks.some(x=>x?.kind==='ingredient')?recipe.ingredientBlocks:(recipe.ingredients||[]).map(text=>({kind:'ingredient',text}));
 const measureMappings=[];let wet=false;
 for(const entry of ingredientEntries){
  if(entry.kind==='heading'){wet=wetRx.test(entry.text||'');result.ingredientBlocks.push({...entry});continue}
  if(entry.kind!=='ingredient')continue;
  const text=String(entry.text||'');const measures=parseMeasurements(text),isWet=wet||wetRx.test(text);
  const edits=[];
  if(!isWet&&!unsafeRx.test(text)&&/^\s*per\s*(?:lb|pound)\s*:/i.test(text)&&saltRx.test(text)){
   edits.push(...rateEdits(text,Number(actual)));
   if(!edits.length)result.scaleWarnings.push('Per-pound salt could not be calculated safely: '+text);
  }else if(!isWet&&!unsafeRx.test(text)&&!/^\s*per\s*(?:lb|pound)\s*:/i.test(text)){
   for(const m of measures){
    const individualMeatWeight=meatRx.test(text)&&m.unit==='lb'&&/\beach\b/i.test(text);
    if(individualMeatWeight){result.scaleWarnings.push('Individual meat weights and piece counts require review for '+fmt(actual)+' lb total: '+text);continue}
    const isMeat=meatRx.test(text)&&m.unit==='lb'&&Math.abs(m.low-ref.min)<.001&&Math.abs(m.high-ref.max)<.001;
    const isSalt=saltRx.test(text);
    if(isMeat&&ref.min===ref.max){
      edits.push({start:m.start,end:m.end,value:fmt(actual)+' lb'});
      measureMappings.push({...m,scaled:fmt(actual)+' lb',source:text});
      continue;
    }
    if(isMeat&&m.unit==='lb'&&ref.min!==ref.max){
      if(/\beach\b/i.test(text)){result.scaleWarnings.push('Meat portions are specified per bird or piece. Review the number of pieces for your new total weight.');continue}
      edits.push({start:m.start,end:m.end,value:fmt(actual)+' lb'});
      measureMappings.push({...m,scaled:fmt(actual)+' lb',source:text});continue;
    }
    const lower=m.low*Number(actual)/ref.max,upper=m.high*Number(actual)/ref.min;
    const out=range(lower,upper)+' '+(m.unit==='cup'?'cup'+(upper>1.005?'s':''):m.unit);
    edits.push({start:m.start,end:m.end,value:out});
    measureMappings.push({...m,scaled:out,source:text});
   }
  }else if(isWet)result.scaleWarnings.push('Wet-brine quantities kept at the original recipe amounts.');
  else if(unsafeRx.test(text))result.scaleWarnings.push('Curing quantities were not automatically adjusted.');
  else result.scaleWarnings.push('Per-pound ingredient instructions remain rates; calculate from your actual meat weight.');
  if(!edits.length&&!isWet&&!unsafeRx.test(text)&&!/^\s*per\s*(?:lb|pound)\s*:/i.test(text)&&/^\s*(?:about\s+|approximately\s+)?\d/.test(text))result.scaleWarnings.push('Ingredient quantity needs manual review: '+text);
  const view=richReplace(entry,edits);result.ingredientBlocks.push({...entry,...view});result.ingredients.push(view.text);
 }
 if(!result.ingredientBlocks.length)result.ingredients=[...(recipe.ingredients||[])];
 for(const step of recipe.steps||[]){
  const text=String(typeof step==='string'?step:step.text||'');
  const edits=rateEdits(text,Number(actual));
  for(const m of edits.length?[]:parseMeasurements(text)){
   const nearby=text.slice(m.end,m.end+75).toLowerCase();
   const options=measureMappings.filter(x=>x.unit===m.unit&&Math.abs(x.low-m.low)<.001&&Math.abs(x.high-m.high)<.001);
   const scored=options.map(x=>{
    const words=x.source.slice(x.end).toLowerCase().match(/[a-z]{4,}/g)||[];
    const informative=words.filter(w=>!['about','approximately','optional','ground','fresh','dried','whole','large','small','medium','with','from','into'].includes(w));
    return {x,score:informative.filter(w=>nearby.includes(w)).length};
   }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
   if(scored.length&&(!scored[1]||scored[0].score>scored[1].score))edits.push({start:m.start,end:m.end,value:scored[0].x.scaled});
  }
  const view=richReplace(typeof step==='string'?{text:step}:step,edits);
  result.steps.push(typeof step==='string'?view.text:{...step,...view});
 }
 result.cookingBlocks=Array.isArray(recipe.cookingBlocks)?recipe.cookingBlocks.map(x=>({...x})):[];
 result.scaleWarnings=[...new Set(result.scaleWarnings)];
 if(measureMappings.length===0)result.scaleWarnings.push('No reliably measurable ingredients could be adjusted; review the original recipe.');
 return {recipe:result,warnings:result.scaleWarnings,changedIngredients:measureMappings.length,changedSteps:result.steps.filter((s,i)=>String(typeof s==='string'?s:s.text)!==String(typeof recipe.steps[i]==='string'?recipe.steps[i]:recipe.steps[i]?.text)).length};
}
const api={scale,guide,number,parseMeasurements};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.FireForkRecipeScaling=api;
})(typeof window!=='undefined'?window:globalThis);
