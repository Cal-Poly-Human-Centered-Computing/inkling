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
    props: { params: {}, form: null, data: { studyId, user: null } }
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
  expect(goto).toHaveBeenCalledWith(`/study?study=${studyId}`);
});

test('allows continuing without selecting a device', async () => {
  const fetchMock = vi.spyOn(window, 'fetch').mockResolvedValue(Response.json({ ok: true }));
  const studyId = '00000000-0000-4000-8000-000000000001';
  const screen = await render(Page, {
    props: { params: {}, form: null, data: { studyId, user: null } }
  });

  await screen.getByRole('button', { name: 'Continue' }).click();

  expect(fetchMock).toHaveBeenCalledWith(
    `/api/study/devices?study=${studyId}`,
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ selected: [] })
    })
  );
  expect(goto).toHaveBeenCalledWith(`/study?study=${studyId}`);
});
