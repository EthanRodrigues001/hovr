# Security

HOVR reads sign-in tokens that your AI coding tools already store on your PC (to ask each tool how much of its limit is left), and, if you turn Dictation on, uses your microphone. So problems here matter.

## What HOVR does with them

- Tokens are read from the tool's own files, used only for that tool's own usage endpoint, and never logged, stored by HOVR or sent anywhere else. HOVR does not refresh them.
- Dictation is off until you turn it on. Speech is transcribed on your PC; audio is not saved or uploaded. Speech models download from Hugging Face when you pick one.
- No analytics and no telemetry in the app.

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private reporting instead: the repository's **Security** tab, then **Report a vulnerability**. Include what you found, how to reproduce it and the version.

You will get a reply within a few days. A fix is released first and the details are published afterwards, with credit if you want it.

## Supported versions

Only the latest release gets fixes.
