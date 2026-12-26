# Motor fault detection

Finds broken rotor bars, load imbalance and bearing faults of an induction motor from one stator current.

**All motor currents are simulated** from the motor equations. No measured data is used yet.

![Tool](report/figures/tool.png)

## Features

- Induction motor simulation with three faults
- Spectrum analysis at the fault frequencies
- Small neural network, written without libraries, compared with a simple rule
- Browser tool that also accepts a recorded current file

## Results

About 5 % false alarms allowed; 7.5 kW motor not used in training.

| Method | Faults named, 4 kW | Faults named, 7.5 kW |
|---|---|---|
| Neural network | 61 % | 60 % |
| Simple rule | 57 % | 53 % |

Both methods name about 95 % of the larger faults. Most small faults are missed. Method and limits: [report](report/report.pdf).

## Run it

Needs Node.js 22 or newer. There are no packages to install.

```
npm start              # http://127.0.0.1:4330
npm test
npm run experiments    # repeats the study, about 45 s
```

Developed with AI assistance (Claude).
