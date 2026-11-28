# WaveLab for OpenPE

**Engineering Analysis Workbench for Power Electronics**

![WaveLab project banner with an illustrative switching waveform](docs/wavelab/images/banner.png)

WaveLab extends OpenPE’s native SPICE Waveforms panel into a seven-workspace analysis instrument. Run a Buck converter once, follow a switching interval from the time domain into its spectrum and power balance, then export the measurements with the identity of the solver recording that produced them.

![Installed Precision Scope showing the Buck transient and zoomed interval](docs/wavelab/images/scope.webp)

This independent fork builds on OpenPE’s desktop shell, native KiCad projects, simulation compiler and bundled ngspice. WaveLab adds interval measurements, spectral and port-power analysis, parameter studies and evidence export. The upstream team maintains OpenPE independently. [Upstream project](https://github.com/Open-Power-Electronics/OpenPE)

## Run from source

Clone the fork and select the showcase branch for this guide and demonstration project. The feat/wavelab branch contains the equivalent complete implementation without the presentation overlay.

```sh
git clone --branch showcase/wavelab https://github.com/TYF009/OpenPE.git
cd OpenPE
npm ci
npm run libraries:download
npm run dev
```

Use `npm run build` for a production build. Native resources must pass the upstream preparation and digest checks. Refer to [OpenPE development](docs/DEVELOPMENT.md) for platform-specific prerequisites and [installation acceptance](docs/wavelab/Install.md) for the controlled Windows test. This independent enhancement is not an official OpenPE release.

## Start with the Buck converter

1. Build or run the source with Node.js 24 and Git using the commands below. The Windows installer is not publicly distributed at present.
2. Copy both files from the [native Buck example](docs/wavelab/demo) into one writable folder. Open the project in OpenPE, select **SPICE Simulation** and choose **Run**.
3. Select the inductor trace. In **Waveforms → Measurements**, set the interval to 1.6–2 ms, enable the desired analyses, choose **Measure**, then **Expand analysis**.
4. Inspect the seven views below. Save study outputs to a new folder outside the project. Export JSON for numerical comparison or HTML for a readable record.

| Workspace | What you can do | Interpretation |
| --- | --- | --- |
| Precision Scope | Inspect an interval, extrema, mean, RMS, ripple and timing | Measurements integrate native time segments |
| Spectral Lab | Compare amplitude, PSD, harmonics and a spectrogram | Frequency resolution depends on interval length |
| Power Intelligence | Orient voltage/current ports and integrate power and energy | Transient output/input ratio includes stored-energy exchange |
| Control | Explore an unloaded first-order RC response | Restricted analytical reference |
| Design Explorer | Sweep one or two parameters in isolated native cases | Bounded ideal switching profile |
| Reliability Lab | Run seeded uniform tolerances and inspect outcomes | Statistics describe the sampled model |
| Engineering Evidence | Export a remeasured JSON or HTML snapshot | Live measurement requires an accepted recording |

![Installed Spectrum workspace](docs/wavelab/images/spectrum.webp)

![Installed Power workspace](docs/wavelab/images/power.webp)

![Installed Control workspace](docs/wavelab/images/control.webp)

![Installed Explore workspace](docs/wavelab/images/explore.webp)

![Installed Reliability workspace](docs/wavelab/images/reliability.webp)

![Installed Evidence workspace](docs/wavelab/images/evidence.webp)

[Installed screenshot gallery](docs/wavelab/Gallery.md) · [Buck case study](docs/wavelab/Buck.md) · [Architecture, mathematical methods and limitations](docs/wavelab/Engineering.md)

## Architecture and validation

OpenPE grants access to the native KiCad project and runs ngspice. The WaveLab host checks the accepted waveform digest, clips the original segments to the selected interval, integrates them and returns reduced display data with numerical results. The export operation repeats the measurement against the accepted recording. A service restart ends eligibility for new historical measurements until a fresh accepted run. Independent engineering review remains outstanding.

## Verification

The installed Windows application measured 30,464 native rows and completed both a six-case parameter grid and a six-case tolerance study. A separate cancellation test preserved completed work and recorded the unstarted cases. JSON and HTML identified the same raw waveform as an independent SHA-256 calculation. The full regression suite includes original upstream tests and recorded **2,569 passes, 14 skips and zero failures**. Windows acceptance used the current development host. Clean-VM, macOS and Linux acceptance remain outstanding.

An earlier five-call kernel measurement on one Ryzen 7 6800H ranged from 20.15 to 45.88 ms for a 4,096-point Hann FFT and 63 STFT frames, including native-file reading and digest verification. [Performance methodology and validation](docs/wavelab/Engineering.md)

## Development and collaboration

WaveLab was developed with AI assistance for implementation, testing and documentation. The technical record distinguishes analytical checks, solver runs and desktop observations. OpenPE and its original authors retain their attribution. OpenPE source is distributed under Apache-2.0. Third-party solvers, libraries and models retain their individual licenses and notices. [License](LICENSE) · [OpenPE attribution](NOTICE) · [Development history](docs/wavelab/History.md)

We welcome discussion with the OpenPE maintainers about the complete workbench or individual features that align with their roadmap.
