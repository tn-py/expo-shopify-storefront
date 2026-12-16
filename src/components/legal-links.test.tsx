import { act, fireEvent, render } from '@testing-library/react-native';

import { LegalLinks } from '@/components/legal-links';

let mockPrivacyPolicyUrl = '';
let mockTermsUrl = '';

jest.mock('expo-linking', () => ({
  openURL: jest.fn(() => Promise.resolve(true)),
}));
jest.mock('@/shopify/env', () => ({
  ShopifyEnv: {
    get privacyPolicyUrl() { return mockPrivacyPolicyUrl; },
    get termsUrl() { return mockTermsUrl; },
  },
}));

const Linking = jest.requireMock('expo-linking') as { openURL: jest.Mock };

beforeEach(() => {
  jest.clearAllMocks();
  mockPrivacyPolicyUrl = '';
  mockTermsUrl = '';
});

it('renders accessible links for valid https URLs and opens them', async () => {
  mockPrivacyPolicyUrl = 'https://example.com/privacy';
  mockTermsUrl = 'https://example.com/terms';
  const view = await render(<LegalLinks />);

  const privacy = view.getByRole('link', { name: 'Privacy policy' });
  const terms = view.getByRole('link', { name: 'Terms of use' });

  await act(async () => {
    fireEvent.press(privacy);
  });
  await act(async () => {
    fireEvent.press(terms);
  });

  expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/privacy');
  expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/terms');
});

it('renders the terms link alone when only the terms URL is set', async () => {
  mockTermsUrl = 'https://example.com/terms';
  const view = await render(<LegalLinks />);

  expect(view.queryByRole('link', { name: 'Privacy policy' })).toBeNull();
  expect(view.getByRole('link', { name: 'Terms of use' })).toBeOnTheScreen();
});

it('renders nothing when both URLs are unset', async () => {
  const view = await render(<LegalLinks />);

  expect(view.queryByRole('link', { name: 'Privacy policy' })).toBeNull();
  expect(view.queryByRole('link', { name: 'Terms of use' })).toBeNull();
  expect(view.queryByText('Privacy policy')).toBeNull();
  expect(view.queryByText('Terms of use')).toBeNull();
});

it.each([
  ['http', 'http://example.com/privacy', 'http://example.com/terms'],
  ['malformed', 'not a url', 'not a url'],
  ['non-https scheme', 'javascript:alert(1)', 'mailto:legal@example.com'],
])('renders nothing for %s URLs', async (_case, privacy, terms) => {
  mockPrivacyPolicyUrl = privacy;
  mockTermsUrl = terms;
  const view = await render(<LegalLinks />);

  expect(view.queryByRole('link')).toBeNull();
  expect(view.queryByText('Privacy policy')).toBeNull();
  expect(view.queryByText('Terms of use')).toBeNull();
});
