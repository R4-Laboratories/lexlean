// #603 DOD-8/10 portable economics replay (advisory, no workflow authority).
// Node 22+, from any directory: node .github/metrics/dod10/replay-portable-cost-20261128.mjs
// Date accessed 2026-11-28: https://docs.github.com/en/billing/reference/actions-runner-pricing
// https://docs.github.com/en/actions/reference/runners/github-hosted-runners
// Same-duration price sensitivities, NOT bills, saved dollars or performance forecasts.
// Nominal 4-core SKU mapping does not assert identical hardware/memory/runtime.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const names=["ci-b2-composite-607-609-20261126.json","ci-b2-composite-607-609-postmerge-20261126.json"];
const pins=["b5bf3aa36e40296ea6a1dd44ca4a17d33e620919","a0058c1f417a5d98a9e857ec03aab71c94628cfa"];
const inputs=names.map((n,i)=>{const b=readFileSync(new URL('../'+n,import.meta.url));const h=createHash('sha1').update('blob '+b.length).update(Uint8Array.of(0)).update(b).digest('hex');if(h!==pins[i])throw Error('input blob mismatch '+n);return JSON.parse(b.toString('utf8'));});
const standard={"ubuntu-24.04":0.006,"ubuntu-24.04-arm":0.005,"windows-2022":0.01,"macos-15":0.062,"macos-15-intel":0.062};
const nominal4Core={"ubuntu-24.04":0.012,"ubuntu-24.04-arm":0.008,"windows-2022":0.022,"macos-15":0.062,"macos-15-intel":0.062};
function replay(runs,standard,shape){
 const check=(v,m)=>{if(!v)throw Error(m)};const ids=new Set(),jobs=new Set(),byRunner={},byConclusion={};let total=0,allocated=0,unallocated=0,standardCost=0,shapeCost=0;
 for(const run of runs){check(run.status==="completed","nonterminal run");check(!ids.has(run.id),"duplicate run");ids.add(run.id);check(Array.isArray(run.raw)&&run.raw.length===run.metrics.count,"incomplete job roster");let seconds=0,count=0;
 for(const j of run.raw){check(!jobs.has(j.id),"duplicate job");jobs.add(j.id);if(j.runner==null){check(["skipped","cancelled"].includes(j.conclusion),"unallocated non-skip/cancel");unallocated++;continue}check(["success","failure","cancelled"].includes(j.conclusion),"unrecognized allocated verdict");const t=(Date.parse(j.completed)-Date.parse(j.started))/1000;check(Number.isFinite(t)&&t>=0,"invalid duration");const k=j.labels[0];check(Object.hasOwn(standard,k)&&Object.hasOwn(shape,k),"unknown runner SKU");const m=Math.ceil(t/60);const g=byRunner[k]??={jobs:0,seconds:0,roundedMinutes:0};g.jobs++;g.seconds+=t;g.roundedMinutes+=m;byConclusion[j.conclusion]=(byConclusion[j.conclusion]??0)+t;standardCost+=m*standard[k];shapeCost+=m*shape[k];count++;allocated++;seconds+=t;}
 check(seconds===run.metrics.allocated_seconds&&count===run.metrics.allocated,"allocation discrepancy "+run.id);total+=seconds;
 }return {total,allocated,unallocated,byRunner,byConclusion,standardCost:+standardCost.toFixed(3),shapeCost:+shapeCost.toFixed(3)};
}
function controls(runs,standard,shape){const out=[];for(const [name,mut] of [["duplicate run",x=>x.push(x[0])],["duplicate job",x=>{x[0].raw.push(x[0].raw[0]);x[0].metrics.count++;}],["negative duration",x=>x[0].raw[0].completed="2000-01-01T00:00:00Z"],["missing allocated",x=>x[0].raw.shift()],["missing skipped",x=>x[0].raw.splice(x[0].raw.findIndex(j=>j.conclusion==="skipped"),1)],["nonterminal",x=>x[0].status="in_progress"],["changed allocation",x=>x[0].metrics.allocated_seconds++],["unknown runner",x=>x[0].raw[0].labels=["unmapped"]]]){const x=JSON.parse(JSON.stringify(runs));mut(x);try{replay(x,standard,shape)}catch(e){out.push({name,refusal:e.message});continue}throw Error("accepted negative control "+name)}return out;}
function bound(groups,rates){let lower=0,roundingUpper=0;for(const [label,g] of Object.entries(groups)){if(!Object.hasOwn(rates,label))throw Error("unmapped aggregate group");lower+=g.seconds/60*rates[label];roundingUpper+=g.jobs*rates[label];}return {unrounded:lower,strictRoundedUpper:lower+roundingUpper};}
const cGroups={"ubuntu-24.04":{"jobs":76,"seconds":64839},"ubuntu-24.04-arm":{"jobs":5,"seconds":16648},"windows-2022":{"jobs":5,"seconds":28341},"macos-15":{"jobs":5,"seconds":17049}}; // #603 comment 7238845840: Claude-reported group allocations; no independent full roster pagination.
const intelSeconds=[862,12220,7580,4814,4622]; // construction and four macOS lanes only; plan, honesty, aggregate, independent repro and auxiliaries excluded.
const output={b2Pre:replay(inputs[0].runs,standard,nominal4Core),b2Post:replay(inputs[1].runs,standard,nominal4Core),controls:controls(inputs[0].runs,standard,nominal4Core),cReady:{standard:bound(cGroups,standard),nominal4Core:bound(cGroups,nominal4Core)},cIntelFiveMacOnly:{seconds:intelSeconds.reduce((s,x)=>s+x,0),roundedPrivateEquivalent:intelSeconds.reduce((s,x)=>s+Math.ceil(x/60)*standard["macos-15-intel"],0)}};
console.log(JSON.stringify(output,null,2));
