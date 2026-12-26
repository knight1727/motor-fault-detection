import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scenario, simulate, rng, MOTORS, FS, N } from '../src/motor.js';
import { fft, spectrum, features, markers } from '../src/analysis.js';
import { decide } from '../src/classifier.js';

const clean = { unbalance: 0, h5: 0, h7: 0, bar: 0, imbalance: 0, bearing: 0, wander: 0, noise: 0, pulse: 0, hz: 50, volts: 326.6 };
const plain = (motor, more = {}) => ({ ...scenario(rng(1), { motor, load: 1 }), ...MOTORS[motor], torque: MOTORS[motor].torque, j: MOTORS[motor].j * 3, ...clean, ...more });
const run = (c) => { const s = simulate(c); return features(s.current, s.rpm); };

test('FFT finds a known tone', () => {
  const re = Float64Array.from({ length: 64 }, (_, i) => Math.cos((2 * Math.PI * 5 * i) / 64)), im = new Float64Array(64);
  fft(re, im); assert.ok(Math.abs(re[5] - 32) < 1e-9 && Math.abs(re[6]) < 1e-9);
});
test('spectrum measures frequency and level', () => {
  const s = spectrum(Float32Array.from({ length: N }, (_, i) => Math.sin((2 * Math.PI * 50.03 * i) / FS) + 0.01 * Math.sin((2 * Math.PI * 80 * i) / FS)));
  assert.ok(Math.abs(s.hz - 50.03) < 0.01); assert.ok(Math.abs(s.db[Math.round(80 / s.df)] + 40) < 1.5);
});
test('full-load speed is close to the nameplate', () => {
  assert.ok(Math.abs(simulate(plain('A')).rpm - 1430) < 12); assert.ok(Math.abs(simulate(plain('B')).rpm - 1440) < 12);
});
test('each fault raises its own sidebands', () => {
  const ok = run(plain('A')).x;
  assert.ok(run(plain('A', { bar: 0.12 })).x[0] > ok[0] + 20);
  assert.ok(run(plain('A', { imbalance: 0.08 })).x[2] > ok[2] + 20);
  assert.ok(run(plain('A', { bearing: 0.1 })).x[4] > ok[4] + 15);
});
test('broken-bar sidebands sit at (1 ± 2s)f', () => {
  const m = markers(50, 1430); assert.ok(Math.abs(m.bar[0] - 45.333) < 0.01 && Math.abs(m.bar[1] - 54.667) < 0.01);
});
test('saved model names clear faults and passes healthy motors', () => {
  const net = JSON.parse(readFileSync('src/model.json', 'utf8'));
  ['healthy', 'bar', 'imbalance', 'bearing'].forEach((fault, k) => { const s = simulate(scenario(rng(77 + k), { fault, severity: 1, load: 0.8 })); assert.equal(decide(net, features(s.current, s.rpm).x), k, fault); });
});
