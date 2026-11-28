import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Page from '../access/+page.svelte';

afterEach(() => {
  vi.restoreAllMocks();
});

test('shows an incorrect-code error and leaves the form available for retry', async () => {
  const fetchMock = vi
    .spyOn(window, 'fetch')
    .mockResolvedValue(
      Response.json({ error: 'The access code was incorrect. Please try again.' }, { status: 403 })
    );
  const screen = await render(Page, {
    props: {
      params: {},
      form: null,
      data: {
        studyId: '00000000-0000-4000-8000-000000000001',
        userSignedIn: false,
        user: null
      }
    }
  });

  const accessCode = screen.getByLabelText('Access code');
  await accessCode.fill('incorrect');
  await screen.getByRole('button', { name: 'Continue to sign in' }).click();

  await expect
    .element(screen.getByRole('alert'))
    .toHaveTextContent('The access code was incorrect. Please try again.');
  await expect.element(accessCode).toHaveValue('incorrect');
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/study/access',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        study: '00000000-0000-4000-8000-000000000001',
        code: 'incorrect'
      })
    })
  );
});
