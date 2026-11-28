# Install and verify RC1

The draft release targets Windows x64. The expected file is **OpenPE Setup 0.1.0.exe**, 586,307,664 bytes. The original OpenPE product name and installer version are preserved. WaveLab 1.0 RC1 is the fork’s prerelease label.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\OpenPE Setup 0.1.0.exe'
```

Expected SHA-256 is `48c18116cf4a1a42d1d98b4dfb2f803badaa756da0b582946a3b78146eddc321`. This checksum identifies the local acceptance artifact. The installer is withheld pending third-party redistribution review. Use the source workflow in the repository README. The installer is unsigned. Use a current-user installation in a new folder. An existing OpenPE installation can share registration or profile state. Use a separate Windows guest for side-by-side evaluation if a conflict exists.

For a dedicated profile, set OPENPE_DATA_DIR to an unused writable folder before launching the installed OpenPE.exe. Copy the [Buck project and schematic](demo) together into a separate writable directory. Follow the README workflow. Fresh native simulation establishes measurement eligibility. Opening a previously saved project after service restart requires another accepted run for new measurements.

Controlled current-host installation passed. A clean Windows guest and macOS and Linux installations remain unverified.
