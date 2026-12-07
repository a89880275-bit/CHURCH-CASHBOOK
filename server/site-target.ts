// One existing Netlify project, renamed in place. No wildcard or arbitrary origins.
export const APP_ORIGIN = 'https://junae-cashbook.netlify.app';
export const LEGACY_APP_ORIGIN = 'https://cool-scone-571b5f.netlify.app';
// Legacy values are provenance on existing Auth0 invitation metadata only.
// They are not accepted as a new deployment origin or a redirect target.
export const trustedInvitationApplication = (value: unknown) => value === APP_ORIGIN || value === LEGACY_APP_ORIGIN;
