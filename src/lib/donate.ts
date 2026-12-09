/** Bitcoin donation address for keeping Flickora free and ad-free. */
export const BTC_ADDRESS = 'bc1qc3dkwnzmjvw97dc633rrmccplt6ae2mhwp7jm0';

/** Shortened form for inline rows: bc1qc3…7jm0 */
export const BTC_ADDRESS_SHORT = `${BTC_ADDRESS.slice(0, 8)}…${BTC_ADDRESS.slice(-4)}`;

/**
 * A few heartfelt lines from the (solo) developer, shown in the daily
 * donation prompt. Flickora has no sponsors and no ads, so donations are
 * what keep it alive.
 */
export const DEVELOPER_NOTE =
  'I am one person behind Flickora — building it at 2 AM, between long days, purely for the love of cinema. ' +
  'There are no sponsors here, no ads, no paywall. Just a stubborn belief that everyone deserves a clean, ' +
  'quiet home for movies. If this little app has ever turned a lonely evening into a good one, a tiny slice ' +
  'of Bitcoin is the kindest way to whisper: "keep going." Every satoshi truly keeps this dream alive.';

export const DEVELOPER_NOTE_SIGNATURE = '— With all my heart, the developer (one person, one phone, endless nights)';

/** Copy the donation address to the clipboard; returns false when unavailable. */
export async function copyBtcAddress(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(BTC_ADDRESS);
    return true;
  } catch {
    return false;
  }
}
