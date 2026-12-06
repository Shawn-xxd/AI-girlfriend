import { expect, it } from '@jest/globals';
import { createOnboardingPreviewStore } from './store-core';

it('replays the complete first-run state machine and starts fresh on reopening', async () => {
  const store = createOnboardingPreviewStore();
  await store.getState().hydrate();
  expect(store.getState().step).toBe('splash');
  expect(store.getState().draft.adultConfirmed).toBe(false);
  store.getState().next();
  expect(store.getState().next()).toBe(false);
  store.getState().setAdultConfirmed(true);
  store.getState().setTermsAccepted(true);
  store.getState().setName('Preview visitor');
  for (let i = 0; i < 12 && store.getState().step !== 'offer'; i++)
    expect(store.getState().next()).toBe(true);
  expect(store.getState().finish()).toBe(true);
  await store.getState().flush();
  const reopened = createOnboardingPreviewStore();
  await reopened.getState().hydrate();
  expect(reopened.getState().completed).toBe(false);
  expect(reopened.getState().step).toBe('splash');
  expect(reopened.getState().draft.name).toBe('');
  expect(store.getState().draft.name).toBe('Preview visitor');
});
