import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { colors } from './theme';

export function ScreenHeader({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <View style={styles.header}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function MetricCard({ icon: Icon, label, value, accent }: {
  icon: LucideIcon; label: string; value: string; accent?: boolean;
}) {
  return (
    <Card style={[styles.metric, accent ? styles.metricAccent : undefined]}>
      <View style={styles.metricIcon}><Icon size={18} color={accent ? colors.text : colors.muted} /></View>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </Card>
  );
}

export function PrimaryButton({ label, onPress, icon: Icon }: { label: string; onPress: () => void; icon?: LucideIcon }) {
  return (
    <Pressable style={({ pressed }) => [styles.primary, pressed && styles.pressed]} onPress={onPress}>
      {Icon ? <Icon size={19} color="#FFFFFF" /> : null}
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

export function Empty({ text }: { text: string }) {
  return <View style={styles.empty}><Text style={styles.emptyText}>{text}</Text></View>;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10 },
  eyebrow: { color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', marginTop: 3 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
  },
  metric: { flex: 1, minHeight: 116, padding: 13 },
  metricAccent: { backgroundColor: colors.burgundy, borderColor: '#71303A' },
  metricIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  metricLabel: { color: colors.muted, fontSize: 11, marginBottom: 5 },
  metricValue: { color: colors.text, fontSize: 16, fontWeight: '800' },
  primary: { minHeight: 48, borderRadius: 14, backgroundColor: colors.redDeep, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.985 }] },
  primaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  empty: { padding: 28, alignItems: 'center' },
  emptyText: { color: colors.muted, textAlign: 'center' },
});
