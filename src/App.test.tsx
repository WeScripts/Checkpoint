import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

describe('Checkpoint App', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ gates: [] }),
      })
    );
  });

  it('renders Checkpoint header, tabs, and empty inbox state', async () => {
    render(<App />);
    expect(screen.getByText('Checkpoint')).toBeInTheDocument();
    expect(screen.getByText('Inbox (0)')).toBeInTheDocument();
    expect(screen.getByText('History')).toBeInTheDocument();
    expect(screen.getByText('AI Prompt')).toBeInTheDocument();
    expect(
      await screen.findByText('All clear — no agents waiting on approval')
    ).toBeInTheDocument();
  });
});
