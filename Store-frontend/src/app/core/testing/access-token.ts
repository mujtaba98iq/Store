const EMAIL_CLAIM = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress';

/** 2100-01-01, in seconds: an expiry that is safely ahead. */
const FAR_FUTURE = 4102444800;

/** An unsigned access token carrying these claims - the client only ever reads them. */
export function accessToken(claims: Record<string, unknown> = {}): string {
  const payload = btoa(
    JSON.stringify({ [EMAIL_CLAIM]: 'hussen@example.test', exp: FAR_FUTURE, ...claims }),
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `header.${payload}.signature`;
}
