import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import campusData from '../data/campusData.json';
import { formatTimeHHMM } from '../utils/timeUtils';

const ORDERS_STORAGE_KEY = '@campusgo_orders';
const CART_STORAGE_KEY = '@campusgo_cart';

const STORE_FILTERS = ['All', ...campusData.stores.map((s) => s.name)];
const STATUS_FILTERS = ['All', 'Received', 'Preparing', 'On the way', 'Delivered', 'Cancelled'];

function formatOrderDate(ms) {
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()} ${formatTimeHHMM(d)}`;
}

export default function OrdersScreen({ navigation }) {
  const [orders, setOrders] = useState([]);
  const [storeFilter, setStoreFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [notice, setNotice] = useState('');

  // One-store-only conflict when reordering
  const [conflictModalVisible, setConflictModalVisible] = useState(false);
  const [pendingReorder, setPendingReorder] = useState(null);
  const [currentCartStoreName, setCurrentCartStoreName] = useState('');

  // Tab screens stay mounted, so the orders are re-read from AsyncStorage
  // every second (timer with cleanup) to show new orders and status changes.
  useEffect(() => {
    let timer;
    let stopped = false;
    let lastJson = '';

    async function loadOrders() {
      try {
        const saved = await AsyncStorage.getItem(ORDERS_STORAGE_KEY);
        const json = saved || '[]';
        if (!stopped && json !== lastJson) {
          lastJson = json;
          setOrders(JSON.parse(json));
        }
      } catch (error) {
        // Keep current list
      }
      if (!stopped) {
        timer = setTimeout(loadOrders, 1000);
      }
    }

    loadOrders();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  const filteredOrders = orders.filter((order) => {
    const matchesStore = storeFilter === 'All' || order.storeName === storeFilter;
    const matchesStatus = statusFilter === 'All' || order.status === statusFilter;
    return matchesStore && matchesStatus;
  });

  // ---------- Reorder ----------
  // Copies a previous order into the cart (out-of-stock products are skipped)
  function buildReorderItems(order) {
    const items = [];
    let skipped = 0;
    for (let i = 0; i < order.items.length; i++) {
      const oldItem = order.items[i];
      const product = campusData.products.find((p) => p.id === oldItem.productId);
      if (product && !product.inStock) {
        skipped += 1;
      } else {
        items.push({
          ...oldItem,
          cartItemId: `${oldItem.productId}-${Date.now()}-${i}`,
        });
      }
    }
    return { items, skipped };
  }

  async function addItemsToCart(order, items, baseCart) {
    const mergedItems = [...baseCart.items];
    for (let i = 0; i < items.length; i++) {
      const existingIndex = mergedItems.findIndex((m) => m.optionKey === items[i].optionKey);
      if (existingIndex >= 0) {
        mergedItems[existingIndex] = {
          ...mergedItems[existingIndex],
          quantity: mergedItems[existingIndex].quantity + items[i].quantity,
        };
      } else {
        mergedItems.push(items[i]);
      }
    }

    const newCart = {
      storeId: order.storeId,
      storeName: order.storeName,
      items: mergedItems,
    };
    try {
      await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(newCart));
    } catch (error) {
      // Ignore storage error in UI
    }
  }

  async function handleReorder(order) {
    setNotice('');
    const { items, skipped } = buildReorderItems(order);

    if (items.length === 0) {
      setNotice('All items of this order are currently out of stock.');
      return;
    }

    let currentCart = { storeId: null, storeName: '', items: [] };
    try {
      const savedCart = await AsyncStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        currentCart = JSON.parse(savedCart);
      }
    } catch (error) {
      // Keep empty cart fallback
    }

    // Rule: the cart can contain products from one store only
    if (
      currentCart.items.length > 0 &&
      currentCart.storeId &&
      currentCart.storeId !== order.storeId
    ) {
      setCurrentCartStoreName(currentCart.storeName);
      setPendingReorder({ order, items });
      setConflictModalVisible(true);
      return;
    }

    await addItemsToCart(order, items, currentCart);
    if (skipped > 0) {
      setNotice(`${skipped} out-of-stock item(s) were not added to your cart.`);
    }
    navigation.navigate('Cart');
  }

  async function handleConfirmEmptyAndReorder() {
    if (!pendingReorder) {
      setConflictModalVisible(false);
      return;
    }
    await addItemsToCart(pendingReorder.order, pendingReorder.items, {
      storeId: null,
      storeName: '',
      items: [],
    });
    setConflictModalVisible(false);
    setPendingReorder(null);
    navigation.navigate('Cart');
  }

  // ---------- Renderers ----------
  function renderFilterChip(selectedValue, setValue) {
    return function renderChip({ item }) {
      const isActive = selectedValue === item;
      return (
        <TouchableOpacity
          style={[styles.chip, isActive && styles.chipActive]}
          onPress={() => setValue(item)}
        >
          <Text style={[styles.chipText, isActive && styles.chipTextActive]}>{item}</Text>
        </TouchableOpacity>
      );
    };
  }

  function getStatusStyle(status) {
    if (status === 'Delivered') {
      return { badge: styles.badgeDelivered, text: styles.badgeTextDelivered };
    }
    if (status === 'Cancelled') {
      return { badge: styles.badgeCancelled, text: styles.badgeTextCancelled };
    }
    return { badge: styles.badgeActive, text: styles.badgeTextActive };
  }

  function renderOrder({ item }) {
    const statusStyle = getStatusStyle(item.status);
    let totalItems = 0;
    for (let i = 0; i < item.items.length; i++) {
      totalItems += item.items[i].quantity;
    }

    return (
      <View style={styles.orderCard}>
        <View style={styles.orderTopRow}>
          <Text style={styles.orderId}>{item.id}</Text>
          <View style={[styles.statusBadge, statusStyle.badge]}>
            <Text style={[styles.statusBadgeText, statusStyle.text]}>{item.status}</Text>
          </View>
        </View>

        <Text style={styles.orderStore}>{item.storeName}</Text>
        <Text style={styles.orderMeta}>{formatOrderDate(item.createdAt)}</Text>
        <Text style={styles.orderMeta}>
          {totalItems} item{totalItems === 1 ? '' : 's'} • Total ${item.total.toFixed(2)}
        </Text>

        <View style={styles.orderActions}>
          <TouchableOpacity
            style={styles.trackButton}
            onPress={() => navigation.navigate('OrderTracking', { orderId: item.id })}
          >
            <Text style={styles.trackButtonText}>Track / Details</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.reorderButton} onPress={() => handleReorder(item)}>
            <Text style={styles.reorderButtonText}>Reorder</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.container}>
        <Text style={styles.filterTitle}>Store</Text>
        <View style={styles.chipsWrapper}>
          <FlatList
            data={STORE_FILTERS}
            extraData={storeFilter}
            keyExtractor={(item) => item}
            renderItem={renderFilterChip(storeFilter, setStoreFilter)}
            horizontal
            showsHorizontalScrollIndicator={false}
          />
        </View>

        <Text style={styles.filterTitle}>Status</Text>
        <View style={styles.chipsWrapper}>
          <FlatList
            data={STATUS_FILTERS}
            extraData={statusFilter}
            keyExtractor={(item) => item}
            renderItem={renderFilterChip(statusFilter, setStatusFilter)}
            horizontal
            showsHorizontalScrollIndicator={false}
          />
        </View>

        {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}

        <FlatList
          data={filteredOrders}
          keyExtractor={(item) => item.id}
          renderItem={renderOrder}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {orders.length === 0
                ? 'You have no orders yet.'
                : 'No orders match the selected filters.'}
            </Text>
          }
        />
      </View>

      {/* One-Store-Only Rule Modal */}
      <Modal
        visible={conflictModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setConflictModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.conflictCard}>
            <Text style={styles.conflictTitle}>Empty Cart First?</Text>
            <Text style={styles.conflictMessage}>
              Your cart already contains items from {currentCartStoreName}. CampusGo orders can
              only include items from one store at a time. Empty your cart and reorder from{' '}
              {pendingReorder ? pendingReorder.order.storeName : ''}?
            </Text>

            <View style={styles.conflictActions}>
              <TouchableOpacity
                style={styles.conflictCancelBtn}
                onPress={() => {
                  setConflictModalVisible(false);
                  setPendingReorder(null);
                }}
              >
                <Text style={styles.conflictCancelText}>Keep Cart</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.conflictConfirmBtn}
                onPress={handleConfirmEmptyAndReorder}
              >
                <Text style={styles.conflictConfirmText}>Empty & Reorder</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  filterTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
    marginBottom: 6,
  },
  chipsWrapper: {
    marginBottom: 10,
    flexGrow: 0,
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
  emptyText: {
    textAlign: 'center',
    color: '#6B7280',
    marginTop: 32,
    fontSize: 14,
  },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  orderTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  orderId: {
    fontSize: 12,
    color: '#6B7280',
    flex: 1,
    marginRight: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  badgeActive: {
    backgroundColor: '#FEF3C7',
  },
  badgeTextActive: {
    color: '#92400E',
  },
  badgeDelivered: {
    backgroundColor: '#DCFCE7',
  },
  badgeTextDelivered: {
    color: '#166534',
  },
  badgeCancelled: {
    backgroundColor: '#FEE2E2',
  },
  badgeTextCancelled: {
    color: '#991B1B',
  },
  orderStore: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
  },
  orderMeta: {
    fontSize: 13,
    color: '#4B5563',
    marginTop: 2,
  },
  orderActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  trackButton: {
    flex: 1,
    backgroundColor: '#EEF2F7',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  trackButtonText: {
    color: '#0A2E5C',
    fontWeight: 'bold',
    fontSize: 13,
  },
  reorderButton: {
    flex: 1,
    backgroundColor: '#0A2E5C',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  reorderButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
  },
  conflictCard: {
    backgroundColor: '#FFFFFF',
    margin: 24,
    borderRadius: 16,
    padding: 20,
  },
  conflictTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 8,
  },
  conflictMessage: {
    fontSize: 14,
    color: '#4B5563',
    lineHeight: 20,
    marginBottom: 20,
  },
  conflictActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  conflictCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#EEF2F7',
  },
  conflictCancelText: {
    color: '#374151',
    fontWeight: '600',
    fontSize: 14,
  },
  conflictConfirmBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#DC2626',
  },
  conflictConfirmText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
});