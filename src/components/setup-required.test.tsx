import { render } from '@testing-library/react-native';

import { SetupGuide } from '@/components/setup-required';

jest.mock('expo-linking', () => ({ openURL: jest.fn() }));

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

describe('SetupGuide', () => {
  it('tells the reader to get the public token from the Headless channel', async () => {
    const view = await render(<SetupGuide />);

    expect(view.getByText(/Headless sales channel/)).toBeOnTheScreen();
    expect(view.getByText(/public access token/)).toBeOnTheScreen();
  });
});
