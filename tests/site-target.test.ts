import {describe,expect,it} from 'vitest';
import {APP_ORIGIN,LEGACY_APP_ORIGIN,trustedInvitationApplication} from '../server/site-target';
import {auth0Management} from '../server/auth0-management';
describe('existing site rename boundaries',()=>{
 it('uses the new address but accepts only exact historical invitation origins',()=>{
  expect(APP_ORIGIN).toBe('https://junae-cashbook.netlify.app');
  expect(trustedInvitationApplication(APP_ORIGIN)).toBe(true);expect(trustedInvitationApplication(LEGACY_APP_ORIGIN)).toBe(true);
  for(const value of [undefined,'https://other.netlify.app',APP_ORIGIN+'/','https://junae-cashbook.netlify.app.evil.example'])expect(trustedInvitationApplication(value)).toBe(false);
 });
 it('allows a new adapter only on the renamed site, without granting legacy deployment redirects',()=>{
  const c={domain:'example.auth0.com',clientId:'server',clientSecret:'fixture-only-secret',loginClientId:'login',issuer:'https://example.auth0.com/',connection:'Username-Password-Authentication',application:APP_ORIGIN};
  expect(()=>auth0Management(c)).not.toThrow();for(const application of [LEGACY_APP_ORIGIN,'https://other.netlify.app'])expect(()=>auth0Management({...c,application})).toThrow();
 });
});
