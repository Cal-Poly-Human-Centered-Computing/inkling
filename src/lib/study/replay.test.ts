import { describe, expect, it } from 'vitest';
import { replayTask, type ReplayState } from './replay';

describe('replayTask', () => {
  it('replays the code from an applied LLM result', () => {
    const start: ReplayState = {
      code: '',
      canvas: { objects: [] },
      nl: []
    };
    const code = '{"data":{"name":"dataset"},"mark":"bar"}';

    expect(
      replayTask(start, [
        {
          event_type: 'llm_result_applied',
          payload: { code, llm_call_id: 'call-123' }
        }
      ])
    ).toEqual({ ...start, code });
  });
});
