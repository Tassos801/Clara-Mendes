// Pure decisions of scripts/cloudprinter-sandbox-order.mjs, kept here so
// tests can check them without a key or the network.

/** Cloudprinter's state for a sandbox order (never printed). */
export const CLOUDPRINTER_SANDBOX_STATE = '501';

export const SANDBOX_KEY_FILE = '.env.cloudprinter.local';

/**
 * Which API key --run may use. The key file wins: a key in the shell never
 * replaces the sandbox key, and a shell key that differs from the file's
 * stops the run before any request. Messages name the sources, never the
 * values.
 */
export function sandboxApiKey({fileEnv = {}, shellEnv = {}} = {}) {
  const fileKey = String(fileEnv.CLOUDPRINTER_API_KEY ?? '').trim();
  const shellKey = String(shellEnv.CLOUDPRINTER_API_KEY ?? '').trim();
  if (fileKey && shellKey && fileKey !== shellKey) {
    return {
      error: `CLOUDPRINTER_API_KEY in ${SANDBOX_KEY_FILE} and CLOUDPRINTER_API_KEY in the shell environment differ. Nothing was sent. Unset the shell variable (the key file holds the SANDBOX key) and run again.`,
    };
  }
  if (fileKey) return {key: fileKey, source: SANDBOX_KEY_FILE};
  if (shellKey) {
    return {
      error: `CLOUDPRINTER_API_KEY is set only in the shell environment, not in ${SANDBOX_KEY_FILE}. Nothing was sent. Put the SANDBOX key in ${SANDBOX_KEY_FILE} (git-ignored).`,
    };
  }
  return {
    error: `CLOUDPRINTER_API_KEY is not set. Put the SANDBOX key in ${SANDBOX_KEY_FILE} (git-ignored).`,
  };
}

/**
 * After a --run add: was it a sandbox order? Only state 501 says so; any
 * other state, no order found, or a failed read-back gets the loud warning
 * and a non-zero exit code.
 */
export function sandboxOrderVerdict(info, reference) {
  const state =
    info && typeof info === 'object' && !Array.isArray(info)
      ? String(info.state ?? '').trim()
      : '';
  if (state === CLOUDPRINTER_SANDBOX_STATE) return {sandbox: true, exitCode: 0, warning: null};
  const seen = state
    ? `state ${state}${info.state_code ? ` (${info.state_code})` : ''}`
    : 'no state could be read back';
  return {
    sandbox: false,
    exitCode: 3,
    warning: [
      '',
      '################################################################',
      '#  WARNING: THIS WAS NOT A SANDBOX ORDER                       #',
      '################################################################',
      `#  orders/info for ${reference}: ${seen}; a sandbox order has state ${CLOUDPRINTER_SANDBOX_STATE}.`,
      '#  Unless it is cancelled, it WILL BE PRINTED, SHIPPED AND CHARGED.',
      `#  CANCEL ${reference} in the Cloudprinter dashboard NOW,`,
      '#  then set the key\'s "CloudCore API Interface" to SANDBOX.',
      '################################################################',
      '',
    ].join('\n'),
  };
}
