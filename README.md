# ReproCam

**Show the bug. Get repro steps.** You clicked **Mark delivered** once and the count jumped from 0 to 2. Now someone asks for exact steps, expected behavior and a screenshot. ReproCam turns a screen or camera walkthrough into a local issue draft you can check, edit and copy into your tracker.

[Try the sample](#try-it-without-a-key) · [Use your own app](#capture-your-own-ui) · [See the real model run](#run-receipt) · [Check the code](web/app.js)

![ReproCam's prewritten, simulated Parcelboard example with the sandbox on the left and editable issue preview on the right](docs/sample.png)

## Try it without a key

From the repository root, with npm and Python 3 available, run

```sh
npm run serve
```

Open [localhost:8765](http://localhost:8765) and choose **Try the sample**. No package install, API key, microphone or screen sharing is needed.

1. Switch between **Before** and **After**. The intentionally broken Parcelboard sandbox records one click and two deliveries.
2. Choose **Edit**, change the title or severity and select **Preview**. The sample is prewritten. No model runs.
3. **Copy Markdown**, **Save .md** or **Save JSON**. All three keep the simulation label. JSON includes structured fields and the Markdown report. To attach an image, expand **Review screenshot** and opt in. Markdown stays text only.

The draft lives in the tab. Save a copy before reloading or replacing it. ReproCam never opens an issue or posts to a tracker.

## Capture your own UI

Use only apps you own or have permission to test. Hide credentials, chats and private data before sharing.

1. Choose **Set up live capture**. Pick a screen or tab on desktop, a camera on supported devices, or the local sandbox. Device and browser support varies.
2. Enter your own ModelBest key, check your free credit, then choose **Start live capture**. Confirm the source and microphone sharing. Allow the requested browser permissions.
3. Once connected, reproduce the problem and describe what should happen. For example, “I clicked once. The total should be one, but it jumped to two.” If the model proposes a draft, you can ask for a correction.
4. Choose **Stop session** and review the draft and selected frame. Editing also stops capture. Check the export before sharing it yourself.

Live sessions use the official ModelBest MiniCPM-o 5.5 Realtime API in FC duplex mode. The browser sends a 640 × 360 JPEG and one second of microphone audio per unit for up to 45 seconds. Your key stays in memory and goes directly to ModelBest. No credential relay, account system or local key storage is involved. The model can return speech and propose revisions via the local `draft_issue` tool. Omitting a screenshot from JSON affects the local export only. Live frames have already gone to ModelBest.

## Run receipt

[Workflow #52935349052](https://github.com/himanshu748/reprocam/actions/runs/52935349052) · [Original tested commit dbd46e9](https://github.com/himanshu748/reprocam/commit/dbd46e9e18eee218f2552c6d34c776cc85a5303e) · 31 December 2026

This separate scripted run used the real hosted **ModelBest MiniCPM-o 5.5** endpoint, screenshots from the deliberately defective local app, silent PCM and typed operator events. It did **not** test a human speaking into a microphone.

| Before · 0 clicks | After · 1 click |
| --- | --- |
| ![Delivered count starts at zero](web/receipt/before.jpg) | ![Delivered count reaches two after one click](web/receipt/after.jpg) |

The service committed **36/36 visual and PCM units** and returned five speech chunks. The model correctly described the double increment. A typed correction changed severity from [medium in draft 1](web/receipt/draft-1.json) to [low in draft 2](web/receipt/draft-2.json).

**Why review the frame?** Both drafts selected unit 1. The [replay script](scripts/live-replay.mjs) first sent the after image at unit 5, so the selected image shows the earlier state. Check the evidence before attaching it. The images and JSON files linked here are copies of the workflow artifacts. GitHub retains the full archive for a limited time.

## Test

```sh
npm install --ignore-scripts
npm test
npx playwright install chromium
npm run browser-test
```

The browser suite runs on loopback, blocks external requests, checks sample exports and cancelled consent, and produces screenshots and fresh sandbox frames. It does not use the model. The manually triggered **Verify ReproCam** workflow defaults to offline tests. Its optional `real_model` input requires verified free credit and a configured `MODELBEST_API_KEY` repository secret for one bounded 36-unit scripted replay without retries.

[ModelBest API documentation](https://platform.modelbest.ai/console/docs/api/o5_5) · [OpenBMB challenge](https://openbmb.cn/docs/en/community/minicpm-o-5-5-innovation-challenge)

AI-assisted implementation and testing. Independent project with no affiliation to ModelBest or OpenBMB.
