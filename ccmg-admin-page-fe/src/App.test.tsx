import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import App from './App';

// Unauthenticated smoke test: the SPA shell mounts and renders (login route is outside
// ProtectedRoute). Auth bootstrap (/me) is stubbed to 401 so no real network is needed.
beforeEach(() => {
  window.history.pushState({}, '', '/login');
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App (routing shell smoke)', () => {
  it('mounts the client-side SPA shell without crashing', async () => {
    const { container } = render(<App />);
    // Suspense fallback or the login screen renders — either proves the shell mounted.
    await waitFor(
      () => {
        expect((container.textContent ?? '').length).toBeGreaterThan(0);
      },
      { timeout: 5000 },
    );
  });
});
