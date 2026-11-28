# A switching interval in the Buck converter

The native demonstration derives from OpenPE’s switching-stage engineering fixture. Copy both files in [demo](demo) and open buck.kicad_pro. This is a simulated circuit.

In the installed run, selecting i(l5) over 1.6–2 ms gave a mean of 1.223645 A, RMS of 1.456408 A and peak-to-peak current of 2.611268 A. The parent recording contained 30,464 rows. A 0.4 ms analysis interval gives 2.5 kHz spectral bin spacing.

Define the input port with v(n1) and i(vinput), current sign −1. Define the output with v(n4) and @r7[i], sign +1. In the earlier energy audit the input averaged 15.613486 W and the output 15.735434 W. The output capacitor released 154.594 µJ while the inductor gained 0.268 µJ. Stored-energy change explains most of the negative residual. Steady-state efficiency was left undefined.

Design Explorer completed the six combinations of 8, 10 and 12 Ω with 18 and 26 µH. Reliability Lab completed six uniform ±5% resistance cases with seed 209. In a separate 32-case request, cancellation left one complete, one cancelled and 30 unstarted. Partial outcomes remain visible.

The installed JSON mean and RMS matched the live response. JSON and HTML carried the independently computed raw waveform digest `a9e2459496e6bca99a2732e84f6bf412e829497e9f8ec73d70359e98ce406b5f`. A fresh run can produce a different raw-file digest. Compare each export with its own recording.
