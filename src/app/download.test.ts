import { describe, expect, it } from 'vitest';
import { saveOutcomeOf } from './download';

describe('saveOutcomeOf (downloads capability of the artifact build)', () => {
  it('maps the platform error codes to what the interface says', () => {
    expect(saveOutcomeOf({ code: 'declined', message: '' })).toBe('declined');
    expect(saveOutcomeOf({ code: 'rate_limited', message: '' })).toBe('busy');
    expect(saveOutcomeOf({ code: 'too_large', message: '' })).toBe('failed');
    expect(saveOutcomeOf({ code: 'rejected_extension', message: '' })).toBe('failed');
    expect(saveOutcomeOf({ code: 'host_unavailable', message: '' })).toBe('unavailable');
    expect(saveOutcomeOf({ code: 'not_granted', message: '' })).toBe('unavailable');
  });

  it('treats unknown codes and other errors as unavailable', () => {
    expect(saveOutcomeOf({ code: 'a_future_code' })).toBe('unavailable');
    expect(saveOutcomeOf(new Error('boom'))).toBe('unavailable');
    expect(saveOutcomeOf(undefined)).toBe('unavailable');
  });
});
