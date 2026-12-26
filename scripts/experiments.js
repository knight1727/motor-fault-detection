// Simulates the motors, trains on motor A, then tests on unseen A motors and on motor B, which is never used in training.
// Writes src/model.json and report/results.json. "--reuse" skips the simulation and uses data/features.json.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { scenario, simulate, rng, FAULTS } from '../src/motor.js';
import { features } from '../src/analysis.js';
import { train, decide, suspicion, quantile95, fitRule, margins, rule } from '../src/classifier.js';

if (!isMainThread) {
  parentPort.postMessage(workerData.map((j) => { const c = scenario(rng(j.seed), j), s = simulate(c); return { ...j, severity: c.severity, load: c.load, rpm: s.rpm, x: features(s.current, s.rpm).x }; }));
  process.exit();
}
const runAll = async (jobs) => { const n = Math.max(1, Math.min(8, availableParallelism() - 2)); return (await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, bad) => new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % n === k) }).once('message', ok).once('error', bad))))).flat(); };
const each = (count, base, extra) => FAULTS.flatMap((fault, f) => Array.from({ length: count }, (_, i) => ({ fault, seed: base + f * 10000 + i, ...extra })));
let data;
if (process.argv.includes('--reuse') && existsSync('data/features.json')) data = JSON.parse(readFileSync('data/features.json', 'utf8'));
else {
  data = await runAll([...each(250, 1e6, { set: 'train', motor: 'A' }), ...Array.from({ length: 300 }, (_, i) => ({ fault: 'healthy', seed: 9e6 + i, set: 'limit', motor: 'A' })), ...each(125, 2e6, { set: 'testA', motor: 'A' }), ...each(125, 3e6, { set: 'testB', motor: 'B' })]);
  mkdirSync('data', { recursive: true }); writeFileSync('data/features.json', JSON.stringify(data));
}
const of = (s) => data.filter((d) => d.set === s), label = (d) => FAULTS.indexOf(d.fault), tr = of('train');
const net = train(tr.map((d) => d.x), tr.map(label), { epochs: 120 }), fit = fitRule(tr.filter((d) => d.fault === 'healthy').map((d) => d.x));
net.limit = quantile95(of('limit').map((d) => suspicion(net, d.x)));
const ruleLimit = quantile95(of('limit').map((d) => Math.max(...margins(fit, d.x))));
const byNet = (d) => decide(net, d.x), byRule = (d) => rule(fit, ruleLimit, d.x), sum = (a) => a.reduce((x, y) => x + y, 0);
const score = (rows, how) => {
  const c = FAULTS.map(() => FAULTS.map(() => 0));
  for (const d of rows) c[label(d)][how(d)]++;
  const faulty = c.slice(1);
  return { falseAlarm: 1 - c[0][0] / sum(c[0]), named: sum(faulty.map((r, k) => r[k + 1])) / sum(faulty.map(sum)), confusion: c };
};
const both = [...of('testA'), ...of('testB')];
const bins = (key, edges) => Object.fromEntries(FAULTS.slice(1).map((fault) => [fault, edges.slice(1).map((to, i) => {
  const rows = both.filter((d) => d.fault === fault && d[key] >= edges[i] && d[key] < to + 1e-9), rate = (how) => rows.filter((d) => how(d) === label(d)).length / rows.length;
  return { from: edges[i], to, n: rows.length, net: rate(byNet), rule: rate(byRule) };
})]));
const result = { counts: Object.fromEntries(['train', 'limit', 'testA', 'testB'].map((s) => [s, of(s).length])), net: { A: score(of('testA'), byNet), B: score(of('testB'), byNet) }, rule: { A: score(of('testA'), byRule), B: score(of('testB'), byRule) },
  severity: bins('severity', [0, 0.2, 0.4, 0.6, 0.8, 1]), load: bins('load', [0.15, 0.32, 0.49, 0.66, 0.83, 1]) };
writeFileSync('src/model.json', JSON.stringify(net)); writeFileSync('report/results.json', JSON.stringify(result));
for (const how of ['net', 'rule']) for (const m of ['A', 'B']) { const s = result[how][m]; console.log(how, m, 'false alarms', s.falseAlarm.toFixed(3), 'faults named', s.named.toFixed(3), JSON.stringify(s.confusion)); }
for (const k of ['severity', 'load']) for (const f in result[k]) console.log(k, f, result[k][f].map((b) => `${b.net.toFixed(2)}/${b.rule.toFixed(2)}`).join('  '));
