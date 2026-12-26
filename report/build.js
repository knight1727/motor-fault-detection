// Builds report/report.pdf. All results come from report/results.json (npm run experiments).
import { readFileSync } from 'node:fs';
import { build, plot, box, arrow, defs, fig, table, eq, i, sub, o, n, frac } from './kit.js';
import { scenario, simulate, rng, FAULT_NAMES } from '../src/motor.js';
import { features } from '../src/analysis.js';
const R = JSON.parse(readFileSync('report/results.json', 'utf8')), pc = (v) => `${Math.round(v * 100)}%`, sum = (a) => a.reduce((x, y) => x + y, 0);
const kinds = ['bar', 'imbalance', 'bearing'];

const chain = `<svg viewBox="0 0 700 78">${defs}
${box(5, 14, 118, 50, 'Phase current', '10.24 s at 1600 Hz')}${box(148, 14, 118, 50, 'Spectrum', 'Hann window, FFT')}${box(291, 14, 118, 50, 'Fault frequencies', 'from speed and supply')}${box(434, 14, 118, 50, 'Seven features', 'six levels and slip')}${box(577, 14, 118, 50, 'Neural network', 'four conditions')}
${arrow('M123 39H146')}${arrow('M266 39H289')}${arrow('M409 39H432')}${arrow('M552 39H575')}</svg>`;
const quiet = { motor: 'A', load: 0.8, severity: 0.7 };
const spec = (fault) => { const s = simulate({ ...scenario(rng(21), { ...quiet, fault }), pulse: 0 }), f = features(s.current, s.rpm).spectrum, p = []; for (let k = Math.ceil(40 / f.df); k * f.df <= 60; k++) p.push([k * f.df, Math.max(-100, f.db[k])]); return p; };
const figSpec = plot({ h: 200, x: [40, 60], y: [-100, 0], xs: [40, 45, 50, 55, 60], ys: [-100, -80, -60, -40, -20, 0], xl: 'Frequency (Hz)', yl: 'Level (dB)',
  lines: [{ name: 'Broken bar', pts: spec('bar'), width: 1.1 }, { name: 'Healthy', pts: spec('healthy'), width: 0.8 }], legend: { x: 250, y: 20 } });
const mids = (rows, how) => rows.map((r) => [((r.from + r.to) / 2) * 100, r[how] * 100]);
const figSize = plot({ x: [0, 100], y: [0, 100], xs: [0, 20, 40, 60, 80, 100], ys: [0, 25, 50, 75, 100], xl: 'Fault size (% of studied range)', yl: 'Correctly named (%)',
  lines: kinds.map((k) => ({ name: FAULT_NAMES[k], dots: true, pts: mids(R.severity[k], 'net') })), legend: { x: 235, y: 118 } });
const big = (how) => { const rows = kinds.flatMap((k) => R.severity[k].slice(3)); return sum(rows.map((r) => r[how] * r.n)) / sum(rows.map((r) => r.n)); };
const small = kinds.flatMap((k) => R.severity[k].slice(0, 2)), smallRate = sum(small.map((r) => r.net * r.n)) / sum(small.map((r) => r.n));
const conf = R.net.B.confusion, names = ['Healthy', 'Broken bar', 'Imbalance', 'Bearing'];

const body = `
<h2>I. Introduction</h2>
<p>Induction motors drive most pumps, fans and mills. Many faults leave small extra frequencies in the supply current, so one current sensor can watch the motor without stopping it [1]. The project has three aims:</p>
<ul><li>simulate three common faults from the motor equations;</li><li>name the fault from one phase current;</li><li>find how small a fault can be before it is missed.</li></ul>
<h2>II. Method</h2>
${fig(chain, 'Processing chain from current to diagnosis.', true)}
<h3>A. Motor model</h3>
<p>The stator and rotor flux equations are solved in the stationary frame [2] with a fourth-order Runge–Kutta method, together with</p>
${eq(`${i('J')}${frac(`${i('d')}${sub('ω', 'm')}`, `${i('d')}${i('t')}`)}${o('=')}${sub('T', 'e')}${o('−')}${sub('T', 'L')}${o('(')}${i('t')}${o(',')}${sub('θ', 'm')}${o(')')}`)}
<ul><li><b>Broken bar:</b> extra rotor resistance on one axis that turns with the rotor.</li><li><b>Load imbalance:</b> a torque ripple once per turn.</li><li><b>Bearing fault:</b> small torque impacts at 3.585 per turn, the outer-race rate of a 6205 bearing.</li></ul>
<p>The fault frequencies are not added to the current by hand. They appear because the equations are solved.</p>
<h3>B. Fault frequencies</h3>
<p>With supply frequency <i>f</i>, slip <i>s</i> and shaft frequency <i>f</i><sub>r</sub>, a broken bar appears at [1], [3]</p>
${eq(`${sub('f', 'b')}${o('=')}${o('(')}${n(1)}${o('±')}${n(2)}${i('s')}${o(')')}${i('f')}`)}
<p>Imbalance appears at <i>f</i> ± <i>f</i><sub>r</sub>, and the bearing fault at |<i>f</i> ± 3.585<i>f</i><sub>r</sub>|. Fig. 2 shows the broken-bar case.</p>
${fig(figSpec, 'Current spectrum near 50 Hz at 80% load.')}
<h3>C. Diagnosis</h3>
<p>A neural network with 12 hidden units uses the six fault levels and the slip. It is compared with a simple rule that looks for the level furthest above that of healthy motors. Both were set to give about 5% false alarms on ${R.counts.limit} separate healthy motors.</p>
<h2>III. Test Conditions</h2>
${table('Simulated Motors', ['Set', 'Motor', 'Runs'], [['Training', '4 kW', R.counts.train], ['Alarm limit', '4 kW, healthy', R.counts.limit], ['Test 1', '4 kW', R.counts.testA], ['Test 2', '7.5 kW, not used in training', R.counts.testB]])}
<ul><li>Load from 15% to 100%.</li><li>Parameters vary by up to 10%.</li><li>Supply unbalance, harmonics and sensor noise.</li><li>Healthy motors also have small defects.</li><li>30% of loads pulse at 1 to 6 Hz, which can look like a broken bar.</li></ul>
<h2>IV. Results</h2>
${table('Neural Network and Simple Rule', ['Method', 'Test', 'Faults named', 'False alarms'], [['Neural network', '4 kW', pc(R.net.A.named), pc(R.net.A.falseAlarm)], ['', '7.5 kW', pc(R.net.B.named), pc(R.net.B.falseAlarm)], ['Simple rule', '4 kW', pc(R.rule.A.named), pc(R.rule.A.falseAlarm)], ['', '7.5 kW', pc(R.rule.B.named), pc(R.rule.B.falseAlarm)]])}
${fig(figSize, 'Fault size and success of the neural network, both motors.')}
<ul><li>In the upper 40% of the fault range, the network named ${pc(big('net'))} of the faults and the rule ${pc(big('rule'))}.</li><li>In the lowest 40%, the network named only ${pc(smallRate)}. These faults are close to the small defects of healthy motors.</li><li>The network was better mainly for small and medium faults. For large faults the simple rule is just as good.</li><li>Results on the unseen 7.5 kW motor were similar.</li></ul>
${table('Neural Network on the Unseen 7.5 kW Motor', ['True condition', ...names], conf.map((r, k) => [names[k], ...r]))}
<p>Most errors in Table III are missed faults. One fault was rarely mistaken for another.</p>
<h2>V. Interactive Tool</h2>
<p>The browser tool simulates a motor, shows the spectrum and names the fault. It also accepts a recorded current file.</p>
${fig('<img src="figures/tool.png" alt="">', 'Tool in greyscale, showing a broken rotor bar.', true)}
<h2>VI. Limitations</h2>
<ul><li>All motors are simulated. No measured current was used.</li><li>The bearing fault acts only through torque. Real bearing signals are often weaker and less regular.</li><li>The speed must be measured, and it must be steady.</li><li>Motors fed by variable-speed drives are not covered.</li></ul>
<h2>VII. Conclusion</h2>
<p>In simulation, one current sensor was enough to name clear rotor, load and bearing faults, but not very small ones. A simple rule was nearly as good as the neural network. The next step is a test on measured motor currents.</p>`;
await build({ title: 'Induction Motor Fault Detection from One Stator Current', subtitle: 'Motor simulation, spectrum analysis and a small neural network, tested on a motor size not used in training', body,
  abstract: `This project detects broken rotor bars, load imbalance and bearing faults from one phase current of an induction motor. The faults are simulated with the motor equations, and a small neural network reads the current spectrum. With about 5% false alarms, it named ${pc(big('net'))} of the larger faults but only ${pc(smallRate)} of the smallest ones. Results were similar on a motor size that was not used in training. All data are simulated.`,
  terms: 'Condition monitoring, fault diagnosis, induction motors, motor current signature analysis.',
  refs: ['M. E. H. Benbouzid, "A review of induction motors signature analysis as a medium for faults detection," <i>IEEE Trans. Ind. Electron.</i>, vol. 47, no. 5, pp. 984–993, Oct. 2000.',
    'P. C. Krause, O. Wasynczuk, S. D. Sudhoff, and S. Pekarek, <i>Analysis of Electric Machinery and Drive Systems</i>, 3rd ed. Hoboken, NJ, USA: Wiley-IEEE Press, 2013.',
    'S. Nandi, H. A. Toliyat, and X. Li, "Condition monitoring and fault diagnosis of electrical motors—A review," <i>IEEE Trans. Energy Convers.</i>, vol. 20, no. 4, pp. 719–729, Dec. 2005.'] });
console.log('big', big('net'), big('rule'), 'small', smallRate);
