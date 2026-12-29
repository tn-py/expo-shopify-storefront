import {
  accountDeletionLink,
  parseSupportEmail,
  safeCustomerAccountManagementUrl,
  safeHttpsUrl,
  supportMailtoUrl,
} from './account-links';

describe('account link configuration', () => {
  it('accepts a plain configured support mailbox and builds an encoded subject', () => {
    expect(parseSupportEmail(' support@example.com ')).toBe('support@example.com');
    expect(supportMailtoUrl('support@example.com', 'Question about order #1001'))
      .toBe('mailto:support@example.com?subject=Question%20about%20order%20%231001');
  });

  it.each([
    'not-an-email',
    'support@example',
    'support..team@example.com',
    'Support <support@example.com>',
    'support@example.com?subject=Injected',
    'support@example.com\r\n',
    '\nsupport@example.com',
    'support@example.com\r\nBcc:attacker@example.com',
    'support@example.com\nSubject:Injected',
  ])('rejects invalid or header-injecting support email %s', (email) => {
    expect(parseSupportEmail(email)).toBeNull();
    expect(supportMailtoUrl(email, 'Order help')).toBeNull();
  });

  it('requires HTTPS for the hosted Shopify customer-account handoff', () => {
    expect(safeCustomerAccountManagementUrl('http://accounts.example.com/addresses'))
      .toBeNull();
    expect(safeCustomerAccountManagementUrl('https://accounts.example.com/addresses'))
      .toBe('https://accounts.example.com/addresses');
    expect(safeCustomerAccountManagementUrl('javascript:alert(1)')).toBeNull();
  });

  it('accepts only https URLs for legal links', () => {
    expect(safeHttpsUrl('https://example.com/privacy')).toBe('https://example.com/privacy');
    expect(safeHttpsUrl('http://example.com/privacy')).toBeNull();
    expect(safeHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpsUrl('mailto:legal@example.com')).toBeNull();
    expect(safeHttpsUrl('not a url')).toBeNull();
    expect(safeHttpsUrl('')).toBeNull();
    expect(safeHttpsUrl(undefined)).toBeNull();
  });
});

describe('accountDeletionLink', () => {
  it.each([
    ['blank', ''],
    ['whitespace', '   '],
    ['undefined', undefined],
    ['null', null],
  ])('is missing for %s', (_case, value) => {
    expect(accountDeletionLink(value)).toEqual({ status: 'missing' });
  });

  it.each(['not a url', 'http://shop.test/x', 'http://example.com/x'])(
    'rejects %s as invalid',
    (value) => {
      expect(accountDeletionLink(value)).toEqual({ status: 'invalid' });
    },
  );

  it.each([
    'https://example.com/x',
    'https://www.example.org/x',
    'https://your-store.myshopify.com/x',
  ])('flags %s as a placeholder', (value) => {
    expect(accountDeletionLink(value)).toEqual({ status: 'placeholder' });
  });

  it('accepts the valid URL with surrounding spaces, trimmed', () => {
    expect(accountDeletionLink('  https://shop.merchant.test/pages/delete-account  '))
      .toEqual({ status: 'ok', url: 'https://shop.merchant.test/pages/delete-account' });
  });
});
