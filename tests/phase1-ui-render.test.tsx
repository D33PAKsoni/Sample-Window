import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from '../src/ui/App';

describe('Phase 1 — Offline local React UI server-side render check', () => {
  it('renders the full replay workflow, schematic SVG, +4/0 rankings, evidence cards, and batch table with zero external asset embeds', () => {
    const html = renderToStaticMarkup(<App />);

    // Scenario & reproducibility metadata (F1, F7)
    expect(html).toContain('helene-phase1-synthetic');
    expect(html).toContain('rev-01');
    expect(html).toContain('0.1.0-phase1');
    expect(html).toContain('sample-window://helene-phase1-synthetic@rev-01');

    // Ranked crossings at default 10:00 clock (F2)
    expect(html).toContain('Priority #1');
    expect(html).toContain('+4 batches');
    expect(html).toContain('Crossing A — Main Corridor Bridge (W–E)');
    expect(html).toContain('Priority #2');
    expect(html).toContain('0 batches');
    expect(html).toContain('Crossing B — Quarry Creek Culvert (Q–W)');

    // Side-by-side comparison & batch diffs (F3, F6)
    expect(html).toContain('B1, B2, B3, B4');
    expect(html).toContain('World A');
    expect(html).toContain('World B');
    expect(html).toContain('missed_deadline');

    // Evidence source cards & schematic SVG (F4)
    expect(html).toContain('scheduled_notice');
    expect(html).toContain('aerial_imagery');
    expect(html).toContain('<svg');
    expect(html).toContain('North Ridge Detour');

    // Ensure no external stylesheet, script, or remote image tags exist
    expect(html).not.toMatch(/<(script|link|img)\b[^>]*https?:\/\//i);
  });
});
