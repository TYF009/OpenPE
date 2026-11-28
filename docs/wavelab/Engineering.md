# Engineering design and validation

## Data flow and trust boundaries

OpenPE grants desktop access to the native project, compiles the circuit and runs ngspice. WaveLab associates the accepted output with the project, compiled design and solver identity. The authenticated host route clips and reads native rows, checks the digest of the bytes consumed and returns bounded numerical results to the renderer. Reduced display traces support interaction. Export requests remeasure accepted data and retain settings, units and the raw digest. Replacing the file, changing the design or losing the in-memory acceptance receipt prevents fresh trusted measurement. Historical results remain viewable. An edited report cannot recreate a trusted receipt.

Study cases use separate native project copies outside the source project. Runs execute sequentially with individual project grants and retain per-case status. The UI can inspect bounded local JSON. Imported HTML is an external report artifact.

## Mathematical methods

- Scope clips native segments at interpolated endpoints. Time-weighted central moments give AC RMS; total RMS includes DC. Transition and duty measurements require resolved edges and complete cycles. Settling describes the observed record.
- Spectrum uses bounded interpolation onto a uniform grid and separates the mean. Coherent gain normalizes one-sided amplitude; squared window energy normalizes PSD. DC and Nyquist receive endpoint weights. A 128-sample STFT advances 64 samples per frame. Interpolation cannot recover missing bandwidth. A strongest-bin estimate may identify a harmonic.
- Power integrates the product of piecewise-linear voltage and current, including the quadratic segment term. Port orientation determines the sign. Selected device losses leave a residual; unmodeled energy storage can be material.
- Control evaluates H(jω) = 1/(1+jωRC). Coverage is limited to the unloaded RC reference. Arbitrary plants, loop injection, gain and phase margins remain outside scope.
- Explore evaluates bounded native parameter cases. Reliability uses seeded uniform samples, interpolated order statistics and descriptive Pearson association. Failures and unstarted cases are excluded from completed-case statistics. Manufacturing yield and correlated tolerances require additional models.

## Numerical evidence

Independent integration of 30,464 ngspice rows agreed with voltage mean and RMS to within 5 × 10⁻¹⁴ V. Comparison with an independent DFT gave maximum amplitude difference 4.79 × 10⁻¹⁴ V. At 1 kΩ and 100 nF the RC pole is 1,591.55 Hz with −45° phase. A 129-point ngspice AC sweep from 10 Hz to 100 kHz gave worst complex absolute error 2.33 × 10⁻¹⁶. Focused numerical tests passed 16/16 and the group containing the historical upstream failures passed 30/30. These groups overlap the full suite.

## Performance methodology

Five calls in one process on Windows x64, Ryzen 7 6800H, Node 24.22.3 read and hashed a 3,168,934-byte file with 30,466 rows and computed a 4,096-point Hann FFT and 63 STFT frames. Elapsed times in call order were 45.88, 23.98, 20.35, 20.24 and 20.15 ms. Endpoint process RSS was 88.6–102.2 MB. These snapshots exclude peak memory and do not characterize other machines. An earlier four-case grid took 3.73 s and six tolerance cases took 5.41 s, including native execution and measurement. Child memory and HTML rendering were excluded.
