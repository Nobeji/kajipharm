import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { useAuth } from '../store/auth';

export function LoginScreen() {
  const { login } = useAuth();
  const [phone, setPhone] = useState('255700000001');
  const [password, setPassword] = useState('Password123!');
  const [loading, setLoading] = useState(false);

  const onSubmit = async () => {
    if (!phone || !password) {
      Alert.alert('Missing details', 'Enter phone number and password.');
      return;
    }
    setLoading(true);
    try {
      await login(phone.trim(), password);
    } catch (e: any) {
      Alert.alert('Login failed', e?.message || 'Check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
        <View style={styles.brand}>
          <View style={styles.logoMark}><Text style={styles.logoMarkText}>K</Text></View>
          <Text style={styles.brandName}>KAJIPharm</Text>
          <Text style={styles.brandSub}>Pharmacy POS · Dar es Salaam</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Sign in</Text>
          <Text style={styles.subtitle}>Fast, secure access for your counter team.</Text>

          <Text style={styles.label}>Phone number</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="2557XXXXXXXX"
            placeholderTextColor={colors.textSubtle}
            keyboardType="phone-pad"
            autoCapitalize="none"
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Enter password"
            placeholderTextColor={colors.textSubtle}
            secureTextEntry
          />

          <Pressable style={[styles.button, loading && { opacity: 0.7 }]} onPress={onSubmit} disabled={loading}>
            <Text style={styles.buttonText}>{loading ? 'Signing in...' : 'Sign in'}</Text>
          </Pressable>

          <Text style={styles.hint}>
            Demo: Admin 255700000001 / Password123!  ·  Cashier 255700000002 / Password123!
          </Text>
        </View>

        <Text style={styles.footer}>Trusted care. Clear records.</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, padding: spacing.xl, justifyContent: 'center' },
  brand: { alignItems: 'center', marginBottom: spacing['3xl'] },
  logoMark: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  logoMarkText: { color: colors.white, fontSize: 30, fontWeight: '800' },
  brandName: { fontSize: 30, fontWeight: '800', color: colors.primaryDark, letterSpacing: 0.3 },
  brandSub: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { ...typography.h1, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 4, marginBottom: spacing.xl },
  label: { ...typography.smallMedium, color: colors.text, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    minHeight: 50,
    backgroundColor: colors.bg,
    color: colors.text,
    marginBottom: spacing.lg,
    fontSize: 15,
  },
  button: {
    backgroundColor: colors.primary,
    minHeight: 52,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  buttonText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  hint: { ...typography.small, color: colors.textSubtle, marginTop: spacing.lg, textAlign: 'center' },
  footer: { ...typography.small, color: colors.textSubtle, textAlign: 'center', marginTop: spacing['2xl'] },
});
