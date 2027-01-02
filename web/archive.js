const $ = id => document.getElementById(id);
const labels = ['Before', 'After', 'Request', 'Draft 1', 'Correction', 'Draft 2'];
const eventSpec = [
  ['input.append', e => e.unit === 0],
  ['input.append', e => e.unit === 5],
  ['operator_sent', e => e.number === 1],
  ['draft_issue', e => e.revision === 1],
  ['operator_sent', e => e.number === 2],
  ['draft_issue', e => e.revision === 2],
];
const descriptions = [
  'The chronological before-image shows BETA notification settings.',
  'The first after-image contains ALPHA billing underneath the unchanged BETA title.',
  'The operator gives the ordered steps, mismatch and evidence unit 5.',
  'The model proposes a medium-severity issue using unit 5.',
  'The operator asks for low severity and clarifies that only ALPHA was closed.',
  'The model returns a revised issue with low severity and the same after-frame.',
];

export function buildArchive(receipt, proposals) {
  if (!Array.isArray(receipt?.events) || !Array.isArray(receipt?.operatorMessages) ||
      !Array.isArray(proposals?.drafts)) throw new Error('Malformed archive');
  const start = Date.parse(receipt.startedAt);
  if (!Number.isFinite(start)) throw new Error('Missing start time');
  return eventSpec.map(([kind, predicate], index) => {
    const event = receipt.events.find(e => e.type === kind && predicate(e));
    const time = Date.parse(event?.at);
    if (!event || !Number.isFinite(time)) throw new Error('Missing recorded event');
    const draft = kind === 'draft_issue' ? proposals.drafts.find(d => d.revision === event.revision) : null;
    if (kind === 'draft_issue' && (!draft || draft.evidence_unit !== event.evidence || draft.severity !== event.severity)) {
      throw new Error('Draft does not match receipt');
    }
    const prompt = kind === 'operator_sent' ? receipt.operatorMessages[event.number - 1] : null;
    if (kind === 'operator_sent' && typeof prompt !== 'string') throw new Error('Missing recorded operator message');
    return {label: labels[index], summary: descriptions[index], seconds: (time-start)/1000,
      frame: index === 0 ? 'before' : 'after', draft, prompt};
  });
}

async function init() {
  const status = $('archiveStatus');
  try {
    const data = await Promise.all(['receipt.json','drafts.json'].map(async name => {
      const response = await fetch('receipt/devswarm/' + name);
      if (!response.ok) throw new Error('Receipt unavailable');
      return response.json();
    }));
    const steps = buildArchive(...data);
    let selected = 0;
    function render(index) {
      selected = index;
      const step = steps[index];
      $('archiveFrame').src = 'receipt/devswarm/' + step.frame + '.jpg';
      $('archiveFrame').alt = step.frame === 'before' ? 'BETA title with notification settings' : 'BETA title with ALPHA invoices';
      $('archiveCaption').textContent = 'Original ' + step.frame + ' image · controlled replay';
      $('archiveTime').textContent = '+' + step.seconds.toFixed(2) + ' s · ' + step.label;
      $('archiveHeading').textContent = step.label;
      $('archiveSummary').textContent = step.summary;
      $('archivePrompt').hidden = !step.prompt;
      $('archivePrompt').open = false;
      $('archivePromptText').textContent = step.prompt || '';
      $('archiveDraft').hidden = !step.draft;
      if (step.draft) {
        $('archiveDraftTitle').textContent = step.draft.title;
        $('archiveObserved').textContent = 'Observed: ' + step.draft.observed;
        $('archiveExpected').textContent = 'Expected: ' + step.draft.expected;
        $('archiveDraftSteps').replaceChildren(...step.draft.steps.map(text => {
          const li = document.createElement('li'); li.textContent = text; return li;
        }));
        $('archiveSeverity').textContent = 'Severity: ' + step.draft.severity + ' · Evidence unit: ' + step.draft.evidence_unit;
      }
      $('archivePosition').textContent = 'Event ' + (index+1) + ' of ' + steps.length;
      $('archivePrev').disabled = index === 0;
      $('archiveNext').disabled = index === steps.length-1;
      Array.from($('archiveSteps').children).forEach((b,i) => b.setAttribute('aria-pressed',String(i===index)));
    }
    steps.forEach((step, i) => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = (i+1) + ' · ' + step.label;
      button.addEventListener('click', () => render(i)); $('archiveSteps').append(button);
    });
    $('archivePrev').addEventListener('click', () => { if(selected>0) render(selected-1); });
    $('archiveNext').addEventListener('click', () => { if(selected<steps.length-1) render(selected+1); });
    render(0);
    status.textContent = 'Archived session loaded · two acknowledged draft revisions';
    $('archiveControls').hidden = false;
  } catch {
    status.textContent = 'Could not load the recorded replay. The original screenshots and receipt links are still available.';
  }
}
if (typeof document !== 'undefined') init();
