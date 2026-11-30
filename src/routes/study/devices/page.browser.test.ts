import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Page from './+page.svelte';

const { goto, resolve } = vi.hoisted(() => ({
  goto: vi.fn(),
  resolve: vi.fn((path: string) => path)
}));
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/paths', () => ({ resolve }));

afterEach(() => {
  vi.restoreAllMocks();
  goto.mockReset();
});

test('collects device selections and saves them before continuing', async () => {
  const fetchMock = vi.spyOn(window, 'fetch').mockResolvedValue(Response.json({ ok: true }));
  const studyId = '00000000-0000-4000-8000-000000000001';
  const screen = await render(Page, {
    props: {
      params: {},
      form: null,
      data: { studyId, user: null, consentDescription: null, needsConsent: false }
    }
  });

  await screen.getByLabelText('A keyboard').click();
  await screen.getByLabelText('A stylus').click();
  await screen.getByRole('button', { name: 'Continue' }).click();

  expect(fetchMock).toHaveBeenCalledWith(
    `/api/study/devices?study=${studyId}`,
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ selected: ['keyboard', 'stylus'] })
    })
  );
  await expect.poll(() => goto.mock.calls.at(-1)?.[0]).toBe(`/study?study=${studyId}`);
});

test('allows continuing without selecting a device', async () => {
  const fetchMock = vi.spyOn(window, 'fetch').mockResolvedValue(Response.json({ ok: true }));
  const studyId = '00000000-0000-4000-8000-000000000001';
  const screen = await render(Page, {
    props: {
      params: {},
      form: null,
      data: { studyId, user: null, consentDescription: null, needsConsent: false }
    }
  });

  await screen.getByRole('button', { name: 'Continue' }).click();

  expect(fetchMock).toHaveBeenCalledWith(
    `/api/study/devices?study=${studyId}`,
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ selected: [] })
    })
  );
  await expect.poll(() => goto.mock.calls.at(-1)?.[0]).toBe(`/study?study=${studyId}`);
});

test('shows consent first and saves the checkbox before advancing', async () => {
  const fetchMock = vi.spyOn(window, 'fetch').mockResolvedValue(Response.json({ ok: true }));
  const studyId = '00000000-0000-4000-8000-000000000001';
  const consentDescription = {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Study consent terms' }] }]
  };
  const screen = await render(Page, {
    props: {
      params: {},
      form: null,
      data: { studyId, user: null, consentDescription, needsConsent: true }
    }
  });

  await expect.element(screen.getByText('Study consent terms')).toBeVisible();
  const consentContainer = screen.container.querySelector<HTMLElement>('.consent-scroll');
  expect(consentContainer).not.toBeNull();
  expect(getComputedStyle(consentContainer!).overflowY).toBe('auto');
  expect(parseFloat(getComputedStyle(consentContainer!).maxHeight)).toBeGreaterThan(0);
  expect(
    screen.container.querySelector('.consent-content .tiptap')?.getAttribute('contenteditable')
  ).toBe('false');
  await screen.getByLabelText('I agree').click();
  await screen.getByRole('button', { name: 'Next' }).click();

  expect(fetchMock).toHaveBeenCalledWith(
    `/api/study/consent?study=${studyId}`,
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ accepted: true })
    })
  );
  await expect
    .element(screen.getByRole('heading', { name: 'Which of the following devices are you using?' }))
    .toBeVisible();
});

test('saves unchecked consent and still advances', async () => {
  const fetchMock = vi.spyOn(window, 'fetch').mockResolvedValue(Response.json({ ok: true }));
  const studyId = '00000000-0000-4000-8000-000000000001';
  const screen = await render(Page, {
    props: {
      params: {},
      form: null,
      data: {
        studyId,
        user: null,
        consentDescription: { type: 'doc', content: [{ type: 'paragraph' }] },
        needsConsent: true
      }
    }
  });

  await screen.getByRole('button', { name: 'Next' }).click();

  expect(fetchMock).toHaveBeenCalledWith(
    `/api/study/consent?study=${studyId}`,
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ accepted: false })
    })
  );
  await expect
    .element(screen.getByRole('heading', { name: 'Which of the following devices are you using?' }))
    .toBeVisible();
});
