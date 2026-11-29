# WaveLab for OpenPE

![WaveLab brand artwork with illustrative signal traces](docs/wavelab/assets/hero/wavelab-brand.webp)

WaveLab extends the [OpenPE](https://github.com/Open-Power-Electronics/OpenPE) desktop with an independent waveform analysis workbench for power electronics. Follow a native Buck converter simulation from switching current to spectral content, port power and a reproducible measurement record.

![Installed RC1 Scope plot showing Buck inductor current over 1.600–2.000 ms, framed with an editorial caption](docs/wavelab/assets/hero/buck-scope.webp)

## Analyze a selected waveform interval

In the verified Windows run, the **1.6–2.0 ms** interval of inductor current had a mean of **1.224 A** and an RMS of **1.456 A**. The 0.4 ms window gives **2.5 kHz** spectral bin spacing. Scope integrates the native recording; the reduced trace serves the display. [Buck case study](docs/wavelab/Buck.md) · [Installed application gallery](docs/wavelab/Gallery.md)

![Seven supported analysis workspaces and their engineering tasks](docs/wavelab/assets/architecture/workspaces.svg)

| Engineering question | Where to look |
| --- | --- |
| How does the current change within the interval? | **Scope** shows the transient and interval statistics. **Spectrum** resolves harmonics. |
| Why can output power briefly exceed input power? | **Power** reports signed port energy and selected losses. The Buck case study reconciles stored-energy change. |
| Which component values move the output? | **Explore** compares isolated parameter cases. **Reliability** summarizes seeded tolerance samples. |

The **Control** workspace provides an unloaded first-order RC reference. **Evidence** exports the accepted measurement and raw-file digest as JSON or HTML.

![Full installed RC1 application showing Design Explorer and the Buck parameter grid](docs/wavelab/assets/screenshots/full-explore.webp)

## Compare six Buck designs

With each resistance held fixed, the 18 µH cases produced a higher mean output voltage than the 26 µH cases in this simulation. At 10 Ω the two means were **13.33 V** and **11.91 V**. [Case values and method](docs/wavelab/Showcase-Figures.md)

![Measured mean output voltage at 8, 10 and 12 ohms for 18 and 26 microhenries. The six values are available in the linked data table.](docs/wavelab/assets/case-study/buck-grid.webp)

## Run the example

Use Node.js 24 and Git. Clone the fork and check out the showcase branch:

```sh
git clone https://github.com/TYF009/OpenPE.git
cd OpenPE
git switch showcase/wavelab
npm ci
npm run libraries:download
npm run dev
```

Copy both [Buck project files](docs/wavelab/demo) to a writable folder. Open the project, run **SPICE Simulation**, select the inductor trace, then choose **Waveforms → Measurements → Expand analysis**. [Platform prerequisites](docs/DEVELOPMENT.md) · [Measurement architecture](docs/wavelab/Showcase-Figures.md) · [Methods and performance](docs/wavelab/Engineering.md)

**RC1 status.** Controlled installation acceptance passed on one Windows x64 host. The full suite, including upstream tests, recorded 2,569 passes, 14 skips and zero failures. The unsigned installer is withheld pending redistribution review. Clean-VM, macOS, Linux and independent engineering review remain outstanding. New measurements require a current-session accepted recording. [Installation record](docs/wavelab/Install.md) · [Design vision and development preview](docs/wavelab/Design-Vision.md)

WaveLab extends the OpenPE desktop, native KiCad project support and ngspice integration. Development, testing and documentation used AI assistance. The fork welcomes collaboration with the upstream maintainers. OpenPE retains its original attribution; third-party materials retain their respective terms. [Upstream OpenPE](https://github.com/Open-Power-Electronics/OpenPE) · [License](LICENSE) · [Notice](NOTICE) · [Development history](docs/wavelab/History.md)
