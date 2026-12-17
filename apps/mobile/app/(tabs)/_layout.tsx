import { Tabs } from 'expo-router';
import { Boxes, Home, Menu, ReceiptText, ShoppingCart } from 'lucide-react-native';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          height: 68,
          paddingTop: 8,
          paddingBottom: 8,
          backgroundColor: '#101319',
          borderTopColor: '#343C49',
        },
        tabBarActiveTintColor: '#FD0002',
        tabBarInactiveTintColor: '#A7AFBD',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: ({ color, size }) => <Home size={size} color={color} /> }} />
      <Tabs.Screen name="ventes" options={{ title: 'Ventes', tabBarIcon: ({ color, size }) => <ShoppingCart size={size} color={color} /> }} />
      <Tabs.Screen name="stock" options={{ title: 'Stock', tabBarIcon: ({ color, size }) => <Boxes size={size} color={color} /> }} />
      <Tabs.Screen name="finances" options={{ title: 'Finances', tabBarIcon: ({ color, size }) => <ReceiptText size={size} color={color} /> }} />
      <Tabs.Screen name="menu" options={{ title: 'Menu', tabBarIcon: ({ color, size }) => <Menu size={size} color={color} /> }} />
    </Tabs>
  );
}
