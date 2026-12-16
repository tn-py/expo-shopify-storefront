import * as Linking from 'expo-linking';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { safeHttpsUrl } from '@/config/account-links';
import { Spacing } from '@/constants/theme';
import { ShopifyEnv } from '@/shopify/env';

type LegalLink = { label: string; url: string };

/**
 * In-app legal links (privacy policy, optional terms of use). Reads the
 * `EXPO_PUBLIC_PRIVACY_POLICY_URL` / `EXPO_PUBLIC_TERMS_URL` links, hides any
 * link whose value is missing or not https, and renders nothing when neither
 * is valid.
 */
export function LegalLinks() {
  const links: LegalLink[] = [];
  const privacyUrl = safeHttpsUrl(ShopifyEnv.privacyPolicyUrl);
  const termsUrl = safeHttpsUrl(ShopifyEnv.termsUrl);
  if (privacyUrl) links.push({ label: 'Privacy policy', url: privacyUrl });
  if (termsUrl) links.push({ label: 'Terms of use', url: termsUrl });

  if (links.length === 0) return null;

  return (
    <View style={styles.container}>
      {links.map((link) => (
        <Pressable
          key={link.label}
          accessibilityRole="link"
          accessibilityLabel={link.label}
          onPress={() => void Linking.openURL(link.url)}
          style={styles.link}>
          <AppText tone="primary">{link.label}</AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  link: {
    paddingVertical: Spacing.one,
  },
});
