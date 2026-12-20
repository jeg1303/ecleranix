/**
 * Parses pasted free text into ordered work item rows.
 * Main work box:
 *   - a line starting with '#'  -> project heading (e.g. "# ACE (AllCollegeEvent)")
 *   - a line starting with '*' or '-' -> bullet (kept for manual control)
 *   - any other non-empty line -> numbered work point
 * WFH box: every non-empty line becomes a bullet under the WFH section.
 * Returns items: [{ type: 'heading'|'numbered'|'bullet', text }]
 */
function parseWorkItems({ work_text = '', wfh_text = '' }) {
  const items = [];
  for (const raw of String(work_text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      const text = line.replace(/^#+\s*/, '').trim();
      if (text) items.push({ type: 'heading', text });
    } else if (line.startsWith('*') || line.startsWith('-')) {
      const text = line.replace(/^[*-]\s*/, '').trim();
      if (text) items.push({ type: 'bullet', text });
    } else {
      items.push({ type: 'numbered', text: line.replace(/^\d+[.)]\s*/, '') });
    }
  }
  for (const raw of String(wfh_text || '').split(/\r?\n/)) {
    const line = raw.trim().replace(/^[*-]\s*/, '');
    if (line) items.push({ type: 'bullet', text: line });
  }
  return items;
}

module.exports = { parseWorkItems };
