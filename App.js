import React from 'react';
import { Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import WelcomeLoginScreen from './screens/WelcomeLoginScreen';
import HomeScreen from './screens/HomeScreen';
import StoreMenuScreen from './screens/StoreMenuScreen';
import PrintingServiceScreen from './screens/PrintingServiceScreen';
import CartScreen from './screens/CartScreen';
import OrderTrackingScreen from './screens/OrderTrackingScreen';
import OrdersScreen from './screens/OrdersScreen';
import WalletScreen from './screens/WalletScreen';
import ProfileScreen from './screens/ProfileScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Simple tab icon: an emoji in a Text, dimmed when the tab is not selected
function TabIcon({ symbol, focused }) {
  return <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{symbol}</Text>;
}

// Tabs inside a Stack: MainTabs is used as a component of a Stack.Screen.
// The user sent by the login screen is passed to the Stores tab with initialParams.
function MainTabs({ route }) {
  const user = route.params?.user;

  return (
    <Tab.Navigator>
      <Tab.Screen
        name="Stores"
        component={HomeScreen}
        initialParams={{ user }}
        options={{ title: 'CampusGo - Campus Stores', tabBarLabel: 'Stores',
          tabBarIcon: ({ focused }) => <TabIcon symbol="🏪" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Orders"
        component={OrdersScreen}
        options={{ title: 'Order History', tabBarLabel: 'Orders',
          tabBarIcon: ({ focused }) => <TabIcon symbol="🧾" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Wallet"
        component={WalletScreen}
        options={{ title: 'Campus Wallet', tabBarLabel: 'Wallet',
          tabBarIcon: ({ focused }) => <TabIcon symbol="💳" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: 'My Profile', tabBarLabel: 'Profile',
          tabBarIcon: ({ focused }) => <TabIcon symbol="👤" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="dark" />
        <Stack.Navigator initialRouteName="Login">
          <Stack.Screen
            name="Login"
            component={WelcomeLoginScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Home"
            component={MainTabs}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="StoreMenu"
            component={StoreMenuScreen}
            options={{ title: 'Store Menu' }}
          />
          <Stack.Screen
            name="PrintingService"
            component={PrintingServiceScreen}
            options={{ title: 'Printing Service' }}
          />
          <Stack.Screen
            name="Cart"
            component={CartScreen}
            options={{ title: 'Cart & Checkout' }}
          />
          <Stack.Screen
            name="OrderTracking"
            component={OrderTrackingScreen}
            options={{ title: 'Order Tracking' }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}