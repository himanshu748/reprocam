# ReproCam

**Show the bug. Get repro steps.** Walk through a UI defect, type or say what should have happened, then review the steps and screenshot. Copy the Markdown or save JSON locally. You decide what to file.

[Replay the actual archived run without a key](https://himanshu748.github.io/reprocam/#archive) · [Try the no-key sample](#try-it-without-a-key) · [Capture your own UI](#capture-your-own-ui) · [Inspect the browser run](https://github.com/himanshu748/reprocam/actions/runs/52945196153)

## Run receipt

The interactive recorded replay shows six source-backed events, including the two exact operator messages and the medium-to-low correction. It runs entirely from published receipt data and screenshots; it is not a new model session. The [original demo video](https://youtu.be/vsq1N9nVCns) remains unchanged.

### DevSwarm #133 · Right title, wrong project

In [DevSwarm’s Plan Inspector](https://github.com/himanshu748/devswarm/issues/133), close ALPHA while it loads, then open BETA and leave it open. BETA loads first. A late ALPHA response replaces the panel body with billing details while the title stays `beta-notifications`.

| Before · BETA notifications | After · ALPHA billing under BETA’s title |
| --- | --- |
| [![BETA title and notification settings](web/receipt/devswarm/before.jpg)](web/receipt/devswarm/before.jpg) | [![BETA title and ALPHA invoices](web/receipt/devswarm/after.jpg)](web/receipt/devswarm/after.jpg) |

These chronological Chromium captures use the [actual UI at d65856b](https://github.com/himanshu748/devswarm/blob/d65856b6a77f5ae38e660168a147a87df9050033/ui/app.html) with [synthetic read-only responses and a controlled delay](web/receipt/devswarm/proof.json). No production traffic.

**What changed between runs?** The [first browser run](https://github.com/himanshu748/reprocam/actions/runs/52943835312) selected a before-frame and incorrectly said BETA was closed. In the [second run](https://github.com/himanshu748/reprocam/actions/runs/52945196153), typed prompts supplied the steps, mismatch and exact after-frame, unit 5. This tested guided drafting and revision. The operator already knew the defect.

Both [model drafts](web/receipt/devswarm/drafts.json) preserved the order of actions and selected unit 5 without a reviewer override. Each passed **9/9** [wording and evidence checks](scripts/plan-review.cjs). The follow-up changed severity from **medium to low**. Review the [final browser screen](web/receipt/devswarm/frame-064.jpg) alongside the [exact prompts and receipt](web/receipt/devswarm/receipt.json).

- **Transport** · 33 audiovisual units sent, 32 committed. ModelBest acknowledged both typed messages and both tool results.
- **Request** · The official ModelBest Realtime endpoint received a request for `MiniCPM-o-5.5`, Omni mode and function calling. The provider returned null for all three fields. The browser sent silent PCM, used no microphone and received no native speech.
- **Provenance** · 31 December 2026 · [ReproCam e14f210](https://github.com/himanshu748/reprocam/commit/e14f210fc2d0bfac61f0e47ad0341285bea6a74d) · [Original artifact #18321192593](https://github.com/himanshu748/reprocam/actions/runs/52945196153/artifacts/18321192593) while retained. The published JSON omits the session hash.

<details>
<summary>Separate API replay · Parcelboard</summary>

[Run #52935349052](https://github.com/himanshu748/reprocam/actions/runs/52935349052) at [dbd46e9](https://github.com/himanshu748/reprocam/commit/dbd46e9e18eee218f2552c6d34c776cc85a5303e) used a deliberately defective sandbox, typed events and silent PCM. ModelBest’s hosted MiniCPM-o 5.5 committed **36/36** units and returned **five speech chunks**. Both drafts correctly reported one click moving the count from [0](web/receipt/before.jpg) to [2](web/receipt/after.jpg). Severity changed from [medium](web/receipt/draft-1.json) to [low](web/receipt/draft-2.json), but both drafts selected unit 1. The [after image started at unit 5](scripts/live-replay.mjs). Check screenshots before attaching them.

</details>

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
2. Choose **Type messages** or **Speak**. Enter your own ModelBest key, check free credit, choose **Start live capture** and confirm the source and input mode. Allow the requested browser permissions.
3. Once connected, reproduce the problem and describe what should happen. For example, “I clicked once. The total should be one, but it jumped to two.” If the model proposes a draft, you can ask for a correction.
4. Choose **Stop session** and review the draft and selected frame. Editing also stops capture. Check the export before sharing it yourself.

Live sessions use the official ModelBest MiniCPM-o 5.5 Realtime API in FC duplex mode. Every second the browser sends a 640 × 360 JPEG and 16 kHz PCM. Voice mode sends microphone audio for up to 45 seconds. Typed mode sends silent audio for up to 35 seconds, with each message delivered separately when you choose **Send to model**. It never requests a microphone. Your key stays in memory and goes directly to ModelBest. No credential relay, account system or local key storage is involved. The model can return speech and propose revisions via the local `draft_issue` tool. Omitting a screenshot from JSON affects the local export only. Live frames have already gone to ModelBest.

## Compare two captured screens

Choose **Set up live capture → Captured-screen replay**. Select two authorized, sanitized JPEG or PNG files. Check **Compare observed and expected views** when the second image is a reference. Preview both locally. Starting the session resets the selection to the first image. After at least one unit, show the second image and describe what you saw. Send a correction to request a new draft.

The browser displays provider session details, a shortened local SHA-256 digest of the session ID when available, committed units, message receipts, draft revisions and tool-result receipts. Acknowledgement means the service consumed an event. Check the actual wording and selected frame yourself. A reference image may show the expected state instead of the defect. If connection fails the app returns to setup, clears the key and shows the failure. No automatic retry occurs.

### Review a frame after stopping

Choose **Frame for this report** to inspect another captured unit. **Restore model choice** returns to the original selection. Every change resets the screenshot opt-in. Save JSON to keep both the original model unit and any reviewer override. The selected image is attached only when you check **Include this screenshot in JSON**.

## Test

```sh
npm install --ignore-scripts
npm test
npx playwright install chromium
npm run browser-test
```

The browser suite runs on loopback, blocks external requests, checks sample exports and cancelled consent, and produces screenshots and fresh sandbox frames. It does not use the model. The manually triggered **Verify ReproCam** workflow defaults to offline tests. Its optional `real_model` input requires verified free credit and a configured `MODELBEST_API_KEY` repository secret for one bounded 36-unit scripted replay without retries.

The separate **Browser session proof** workflow defaults to offline tests. For a local offline check run

```sh
node scripts/browser-session.cjs
node scripts/browser-session.cjs --pair demo/devswarm/before.jpg demo/devswarm/after.jpg demo/devswarm/request.txt
```

The pair arguments are two local image paths and a text file containing the request. Use `--reference` only when the second image shows expected behavior. The DevSwarm pair is chronological. Mock frames are marked and never uploaded. The workflow’s optional `live_browser` switch requires verified credit, a fresh manual run on main, and the repository secret. It allows one connection with a 35-second input cap and a 75-second wall limit. Credit availability is a manual check. Only reviewed synthetic inputs belong in this workflow. The artifacts include screen captures after key clearing, sanitized drafts and a receipt. A mono WAV is included only when the browser receives and plays valid native speech chunks. It concatenates those chunks without pauses. Absent audio is reported explicitly. `transportCompleted` tracks the exchange. For DevSwarm, `completed` also requires the final draft to pass the checks. Review the wording and frame yourself. Neither browser workflow mode uses a microphone.

[ModelBest API documentation](https://platform.modelbest.ai/console/docs/api/o5_5) · [OpenBMB challenge](https://openbmb.cn/docs/en/community/minicpm-o-5-5-innovation-challenge)

AI-assisted implementation and testing. Independent project with no affiliation to ModelBest or OpenBMB.
