# Measurement architecture and Buck study data

![Architecture illustration connecting a native project, solver recording, accepted interval and evidence export](assets/architecture/native-evidence.webp)

**Architecture illustration.** OpenPE grants project access, compiles the circuit and invokes ngspice. WaveLab measures the accepted raw bytes on the host. Export rechecks the recording. The file digest identifies the recording used for that measurement. A service restart requires a fresh accepted simulation for new measurements. [Methods and trust boundaries](Engineering.md)

## Mean output voltage

**Engineering result.** The README figure plots the six completed Windows RC1 grid cases for R1 and L1. Each point is the measured mean of v(n4) over the final interval of its own simulated recording. The values below are shown to six decimal places. The example represents the supported ideal switching circuit.

| R1 | L1 = 18 µH | L1 = 26 µH |
| --- | ---: | ---: |
| 8 Ω | 12.375677 V | 11.780414 V |
| 10 Ω | 13.331780 V | 11.907660 V |
| 12 Ω | 14.134667 V | 12.742919 V |

[Native Buck project](demo) · [Interval and power case study](Buck.md) · [Installed application captures](Gallery.md)

## Analysis workflow

![Engineering workflow from native simulation to case comparison](assets/architecture/workflow.svg)

## Export provenance

![Project, recording and measurement fields used to reproduce an export](assets/architecture/evidence.svg)

Independent integration agreed with the native voltage mean and RMS within 5 × 10⁻¹⁴ V. [Numerical validation methods](Engineering.md)
