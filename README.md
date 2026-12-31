# ReproCam

**Show the bug. Say what went wrong. Ship the report.**

ReproCam is a developer-first visual QA studio for ordinary user-interface defects in apps you own or are authorized to test. It captures a user-selected screen or camera and microphone, streams one audiovisual unit per second to the official MiniCPM-o 5.5 Realtime API, and lets the model propose an editable local issue draft with a relevant screenshot.

- Model: `MiniCPM-o-5.5`, ModelBest official API, native FC duplex mode.
- App: streams microphone and one 640 × 360 JPEG per second, plays native model speech, validates `draft_issue` tool calls, tracks revisions, and exports local Markdown/JSON evidence.
- Tools never publish, browse third-party sites, run commands, probe systems, or create GitHub issues. Human review is required. Do not capture credentials or private data.
- Session limited to 45 seconds; explicit consent before sending. API keys are entered in memory only, directly to ModelBest, never stored or logged. This is a BYOK local studio, not a public credential relay.
- Desktop browsers with screen capture: use a selected tab/window. Mobile devices: camera mode if screen capture is unavailable. Actual device coverage varies.
- The built-in Parcelboard is intentionally defective: one click increments the delivery total twice. The local sample mode is prewritten and labeled simulated, never counted as model proof.

## Verified model replay (2026-12-31)

[GitHub Actions run #1](https://github.com/himanshu748/reprocam/actions/runs/52935349052) successfully connected to the official hosted MiniCPM-o 5.5 FC Omni endpoint. On the intentional Parcelboard QA fixture, 36/36 inputs were committed, two local draft revisions were accepted, and five native speech chunks were returned. The model identified that one click increased the delivery count from 0 to 2, then updated severity from medium to low following a scripted typed correction. The run used silent PCM with real local UI screenshots plus typed operator events; it was not a live human microphone demonstration. No external issue was posted.

The original tested commit was [dbd46e9](https://github.com/himanshu748/reprocam/commit/dbd46e9e18eee218f2552c6d34c776cc85a5303e). The evidence archive is available in the run's artifacts while retained by GitHub.

## Run

```sh
npm run serve
```

Open http://localhost:8765, choose an input, enter your own ModelBest key, confirm free credit and start. Do not send private content. Stop when done. Copy the draft or download a local report; review everything before publishing.

## Test

```sh
npm install --ignore-scripts
npm test
npx playwright install chromium
npm run browser-test
```

The automated browser test captures two screenshots of the local sandbox before/after one click. The manually triggered **Verify ReproCam** GitHub workflow defaults to offline tests only. With the repository secret `MODELBEST_API_KEY` configured and free credit verified, explicitly select `real_model` to run one bounded 36-unit synthetic visual replay with silent PCM and typed operator events, with no retry or paid resources. The artifact contains actual model results if available, native returned speech if any, and local fixture screenshots; failures are recorded honestly. This is not a live human conversation. Never expose keys or claim a model call occurred from sample mode.

[Official API documentation](https://platform.modelbest.ai/console/docs/api/o5_5) · [OpenBMB challenge](https://openbmb.cn/docs/en/community/minicpm-o-5-5-innovation-challenge)

AI-assisted implementation and testing. No affiliation with ModelBest or OpenBMB is claimed.
