import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import campusData from '../data/campusData.json';
import KeyboardAvoidingContainer from '../components/KeyboardAvoidingContainer';
import {
  DEMO_TIME_STORAGE_KEY,
  formatTimeHHMM,
  getEffectiveMinutes,
  isValidTimeFormat,
  toMinutes,
} from '../utils/timeUtils';

const WALLET_STORAGE_KEY = '@campusgo_wallet_balance';
const CATEGORIES = ['All', 'Food', 'Drinks', 'Stationery', 'Printing'];

const DEMO_PRESETS = [
  { label: '09:00 (Morning — All Stores Open)', value: '09:00' },
  { label: '12:15 (Midday — All Open, Early Slots Passed)', value: '12:15' },
  { label: '16:30 (Afternoon — Bookstore Closed)', value: '16:30' },
  { label: '17:15 (Late — Cafeteria & Bookstore Closed)', value: '17:15' },
  { label: '19:30 (Night — All Stores Closed)', value: '19:30' },
];

// Check if a store is open at the given minutes since midnight
function isStoreOpen(openTime, closeTime, currentMinutes) {
  const openMinutes = toMinutes(openTime);
  const closeMinutes = toMinutes(closeTime);
  return currentMinutes >= openMinutes && currentMinutes < closeMinutes;
}

// Find the next available class break delivery slot
function getNextDeliverySlot(slots, currentMinutes) {
  for (let i = 0; i < slots.length; i++) {
    if (toMinutes(slots[i].startTime) > currentMinutes) {
      return slots[i].label;
    }
  }
  return 'Tomorrow 09:45 - 10:00';
}

export default function HomeScreen({ navigation, route }) {
  const user = route.params?.user;
  const firstName = user?.fullName
    ? user.fullName.trim().split(' ')[0]
    : 'Student';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [walletBalance, setWalletBalance] = useState(25.0);
  const [statusNotice, setStatusNotice] = useState('');

  // Demo time state (null = live system clock, "HH:MM" = simulated time)
  const [demoTime, setDemoTime] = useState(null);
  const [timeModalVisible, setTimeModalVisible] = useState(false);
  const [customTimeInput, setCustomTimeInput] = useState('10:00');
  const [timeError, setTimeError] = useState('');

  // Load wallet balance and saved demo time from AsyncStorage on mount
  useEffect(() => {
    async function loadInitialState() {
      try {
        const savedBalance = await AsyncStorage.getItem(WALLET_STORAGE_KEY);
        if (savedBalance !== null) {
          setWalletBalance(parseFloat(savedBalance));
        } else {
          await AsyncStorage.setItem(WALLET_STORAGE_KEY, '25.00');
          setWalletBalance(25.0);
        }

        const savedDemoTime = await AsyncStorage.getItem(DEMO_TIME_STORAGE_KEY);
        if (savedDemoTime && isValidTimeFormat(savedDemoTime)) {
          setDemoTime(savedDemoTime);
          setCustomTimeInput(savedDemoTime);
        }
      } catch (error) {
        setWalletBalance(25.0);
      }
    }

    loadInitialState();
  }, []);

  // Keep the wallet balance up to date (e.g. after paying at checkout)
  useEffect(() => {
    let timer;
    let stopped = false;

    async function refreshBalance() {
      try {
        const saved = await AsyncStorage.getItem(WALLET_STORAGE_KEY);
        if (!stopped && saved !== null) {
          setWalletBalance(parseFloat(saved));
        }
      } catch (error) {
        // Keep current balance
      }
      if (!stopped) {
        timer = setTimeout(refreshBalance, 1000);
      }
    }

    refreshBalance();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  const liveClockStr = formatTimeHHMM(new Date());
  const activeMinutes = getEffectiveMinutes(demoTime);
  const nextSlot = getNextDeliverySlot(campusData.deliverySlots, activeMinutes);

  async function applyDemoTime(timeValue) {
    setDemoTime(timeValue);
    setCustomTimeInput(timeValue);
    setTimeError('');
    setStatusNotice('');
    setTimeModalVisible(false);
    try {
      await AsyncStorage.setItem(DEMO_TIME_STORAGE_KEY, timeValue);
    } catch (error) {
      // Ignore storage error
    }
  }

  async function resetToLiveTime() {
    setDemoTime(null);
    setTimeError('');
    setStatusNotice('');
    setTimeModalVisible(false);
    try {
      await AsyncStorage.removeItem(DEMO_TIME_STORAGE_KEY);
    } catch (error) {
      // Ignore storage error
    }
  }

  function handleApplyCustomTime() {
    const trimmed = customTimeInput.trim();
    if (!isValidTimeFormat(trimmed)) {
      setTimeError('Enter a valid 24-hour time in HH:MM format (e.g. 09:30).');
      return;
    }
    applyDemoTime(trimmed);
  }

  // Filter stores by selected category and search query
  const filteredStores = campusData.stores.filter((store) => {
    const matchesCategory =
      selectedCategory === 'All' || store.category === selectedCategory;

    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      store.name.toLowerCase().includes(query) ||
      store.category.toLowerCase().includes(query);

    return matchesCategory && matchesSearch;
  });

  function handleStorePress(store, open) {
    if (!open) {
      setStatusNotice(
        `${store.name} is currently closed (${store.openTime} - ${store.closeTime}) and cannot receive orders.`
      );
      return;
    }

    setStatusNotice('');
    if (store.id === 'store-4') {
      navigation.navigate('PrintingService', { store });
      return;
    }
    navigation.navigate('StoreMenu', { store });
  }

  async function handleSignOut() {
    await AsyncStorage.removeItem('@campusgo_user');
    navigation.replace('Login');
  }

  function renderCategoryChip({ item }) {
    const isActive = selectedCategory === item;
    return (
      <TouchableOpacity
        style={[styles.chip, isActive && styles.chipActive]}
        onPress={() => setSelectedCategory(item)}
      >
        <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
          {item}
        </Text>
      </TouchableOpacity>
    );
  }

  function renderStoreCard({ item }) {
    const open = isStoreOpen(item.openTime, item.closeTime, activeMinutes);

    return (
      <TouchableOpacity
        style={[styles.storeCard, !open && styles.storeCardClosed]}
        onPress={() => handleStorePress(item, open)}
      >
        <Image source={{ uri: item.logo }} style={styles.storeLogo} />

        <View style={styles.storeInfo}>
          <View style={styles.storeTitleRow}>
            <Text style={styles.storeName}>{item.name}</Text>
            <View
              style={[
                styles.statusBadge,
                open ? styles.badgeOpen : styles.badgeClosed,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  open ? styles.badgeTextOpen : styles.badgeTextClosed,
                ]}
              >
                {open ? 'Open' : 'Closed'}
              </Text>
            </View>
          </View>

          <Text style={styles.storeCategory}>
            {item.category} • ~{item.prepTimeMinutes} min prep
          </Text>
          <Text style={styles.storeHours}>
            Hours: {item.openTime} - {item.closeTime}
          </Text>
          {!open ? (
            <Text style={styles.closedHint}>
              Closed — cannot receive orders right now
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.container}>
        {/* Greeting + Sign Out Row */}
        <View style={styles.topRow}>
          <View>
            <Text style={styles.greeting}>Hello, {firstName}</Text>
            <Text style={styles.subGreeting}>
              Where would you like to order from?
            </Text>
          </View>
          <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        {/* Campus Time Control Bar */}
        <View style={styles.demoTimeBar}>
          <Text style={styles.demoTimeLabel}>
            Campus Time: {demoTime ? demoTime : liveClockStr}
          </Text>
          <TouchableOpacity
            style={styles.demoTimeButton}
            onPress={() => {
              setTimeError('');
              setTimeModalVisible(true);
            }}
          >
            <Text style={styles.demoTimeButtonText}>Change Time</Text>
          </TouchableOpacity>
        </View>

        {/* Banner: Next Delivery Slot + Current Wallet Balance */}
        <View style={styles.banner}>
          <View style={styles.bannerItem}>
            <Text style={styles.bannerLabel}>Next Delivery Slot</Text>
            <Text style={styles.bannerValue}>{nextSlot}</Text>
          </View>
          <View style={styles.bannerDivider} />
          <View style={styles.bannerItem}>
            <Text style={styles.bannerLabel}>Wallet Balance</Text>
            <Text style={styles.bannerValue}>${walletBalance.toFixed(2)}</Text>
          </View>
        </View>

        {/* Search Bar */}
        <TextInput
          style={styles.searchInput}
          placeholder="Search campus stores or categories..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        {/* Category Filter Chips (FlatList horizontal) */}
        <View style={styles.chipsWrapper}>
          <FlatList
            data={CATEGORIES}
            keyExtractor={(item) => item}
            renderItem={renderCategoryChip}
            horizontal
            showsHorizontalScrollIndicator={false}
          />
        </View>

        {statusNotice ? (
          <Text style={styles.noticeText}>{statusNotice}</Text>
        ) : null}

        {/* Stores List */}
        <FlatList
          data={filteredStores}
          keyExtractor={(item) => item.id}
          renderItem={renderStoreCard}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No campus stores match your search.
            </Text>
          }
        />

        {/* Demo Time Switcher Modal */}
        <Modal
          visible={timeModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setTimeModalVisible(false)}
        >
          <KeyboardAvoidingContainer hasHeader={false} style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Change Campus Time</Text>
              <Text style={styles.modalSubtitle}>
                Select a time to check store opening hours and delivery slots.
              </Text>

              {DEMO_PRESETS.map((preset) => {
                const isSelected = demoTime === preset.value;
                return (
                  <TouchableOpacity
                    key={preset.value}
                    style={[
                      styles.presetButton,
                      isSelected && styles.presetButtonActive,
                    ]}
                    onPress={() => applyDemoTime(preset.value)}
                  >
                    <Text
                      style={[
                        styles.presetButtonText,
                        isSelected && styles.presetButtonTextActive,
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <Text style={styles.customLabel}>Or enter custom time (HH:MM)</Text>
              <View style={styles.customRow}>
                <TextInput
                  style={styles.customInput}
                  placeholder="09:30"
                  value={customTimeInput}
                  onChangeText={setCustomTimeInput}
                />
                <TouchableOpacity
                  style={styles.applyCustomBtn}
                  onPress={handleApplyCustomTime}
                >
                  <Text style={styles.applyCustomText}>Set Time</Text>
                </TouchableOpacity>
              </View>
              {timeError ? (
                <Text style={styles.timeErrorText}>{timeError}</Text>
              ) : null}

              <View style={styles.modalFooter}>
                <TouchableOpacity
                  style={styles.liveTimeBtn}
                  onPress={resetToLiveTime}
                >
                  <Text style={styles.liveTimeText}>
                    Use Live Time ({liveClockStr})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.closeModalBtn}
                  onPress={() => setTimeModalVisible(false)}
                >
                  <Text style={styles.closeModalText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingContainer>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F6FA',
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  greeting: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0A2E5C',
  },
  subGreeting: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  signOutButton: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  signOutText: {
    color: '#DC2626',
    fontWeight: '600',
    fontSize: 13,
  },
  demoTimeBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#E0E7FF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  demoTimeLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E3A8A',
  },
  demoTimeButton: {
    backgroundColor: '#0A2E5C',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  demoTimeButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  banner: {
    flexDirection: 'row',
    backgroundColor: '#0A2E5C',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    alignItems: 'center',
  },
  bannerItem: {
    flex: 1,
  },
  bannerDivider: {
    width: 1,
    height: 36,
    backgroundColor: '#3B5E8C',
    marginHorizontal: 12,
  },
  bannerLabel: {
    color: '#CBD5E1',
    fontSize: 12,
    marginBottom: 4,
  },
  bannerValue: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111827',
    marginBottom: 12,
  },
  chipsWrapper: {
    marginBottom: 12,
  },
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: '#0A2E5C',
    borderColor: '#0A2E5C',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  noticeText: {
    backgroundColor: '#FEF3C7',
    color: '#92400E',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    marginBottom: 10,
  },
  listContent: {
    paddingBottom: 20,
  },
  storeCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
  },
  storeCardClosed: {
    opacity: 0.65,
    backgroundColor: '#F9FAFB',
  },
  storeLogo: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: '#EEF2F7',
    marginRight: 14,
  },
  storeInfo: {
    flex: 1,
  },
  storeTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  storeName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
    flex: 1,
    marginRight: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeOpen: {
    backgroundColor: '#DCFCE7',
  },
  badgeClosed: {
    backgroundColor: '#FEE2E2',
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  badgeTextOpen: {
    color: '#166534',
  },
  badgeTextClosed: {
    color: '#991B1B',
  },
  storeCategory: {
    fontSize: 13,
    color: '#4B5563',
    marginBottom: 2,
  },
  storeHours: {
    fontSize: 12,
    color: '#6B7280',
  },
  closedHint: {
    fontSize: 12,
    color: '#DC2626',
    marginTop: 4,
    fontWeight: '600',
  },
  emptyText: {
    textAlign: 'center',
    color: '#6B7280',
    marginTop: 32,
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#4B5563',
    marginBottom: 14,
    lineHeight: 18,
  },
  presetButton: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
    backgroundColor: '#F9FAFB',
  },
  presetButtonActive: {
    backgroundColor: '#0A2E5C',
    borderColor: '#0A2E5C',
  },
  presetButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1F2937',
  },
  presetButtonTextActive: {
    color: '#FFFFFF',
  },
  customLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 8,
    marginBottom: 6,
  },
  customRow: {
    flexDirection: 'row',
    gap: 8,
  },
  customInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    backgroundColor: '#F9FAFB',
    color: '#111827',
  },
  applyCustomBtn: {
    backgroundColor: '#0A2E5C',
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  applyCustomText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
  },
  timeErrorText: {
    color: '#DC2626',
    fontSize: 12,
    marginTop: 4,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
  },
  liveTimeBtn: {
    backgroundColor: '#EEF2F7',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  liveTimeText: {
    color: '#0A2E5C',
    fontWeight: 'bold',
    fontSize: 13,
  },
  closeModalBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  closeModalText: {
    color: '#6B7280',
    fontWeight: '600',
    fontSize: 13,
  },
});