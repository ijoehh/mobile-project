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
import { DEMO_TIME_STORAGE_KEY, getEffectiveMinutes, isValidTimeFormat, toMinutes } from '../utils/timeUtils';

const CART_STORAGE_KEY = '@campusgo_cart';
const WALLET_STORAGE_KEY = '@campusgo_wallet_balance';
const ORDERS_STORAGE_KEY = '@campusgo_orders';
const TRANSACTIONS_STORAGE_KEY = '@campusgo_wallet_transactions';
const LOCATIONS_STORAGE_KEY = '@campusgo_saved_locations';

// Business rules
const MIN_ORDER = 2;
const FREE_DELIVERY_ABOVE = 10;
const DELIVERY_FEE = 0.5;

const COURIERS = ['Karim Haddad', 'Maya Khoury', 'Elie Nassar', 'Rita Saade'];

function round2(value) {
  return Math.round(value * 100) / 100;
}

export default function CartScreen({ navigation }) {
  const [cart, setCart] = useState({ storeId: null, storeName: '', items: [] });
  const [walletBalance, setWalletBalance] = useState(0);
  const [demoTime, setDemoTime] = useState(null);
  const [savedLocations, setSavedLocations] = useState([]);

  // Checkout form
  const [selectedBuilding, setSelectedBuilding] = useState(null);
  const [room, setRoom] = useState('');
  const [selectedSlotId, setSelectedSlotId] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('wallet'); // 'wallet' | 'cash'
  const [errors, setErrors] = useState({});

  // Modals
  const [buildingModalVisible, setBuildingModalVisible] = useState(false);
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);

  // Load cart, wallet balance, demo time and saved locations on mount
  useEffect(() => {
    async function loadData() {
      try {
        const savedCart = await AsyncStorage.getItem(CART_STORAGE_KEY);
        if (savedCart) {
          setCart(JSON.parse(savedCart));
        }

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
        }

        const savedLocs = await AsyncStorage.getItem(LOCATIONS_STORAGE_KEY);
        if (savedLocs) {
          setSavedLocations(JSON.parse(savedLocs));
        }
      } catch (error) {
        // Keep defaults
      }
    }

    loadData();
  }, []);

  // ---------- Calculations ----------
  const store = campusData.stores.find((s) => s.id === cart.storeId) || null;
  const hasItems = cart.items.length > 0;

  let subtotal = 0;
  for (let i = 0; i < cart.items.length; i++) {
    subtotal += cart.items[i].unitPrice * cart.items[i].quantity;
  }
  subtotal = round2(subtotal);

  const deliveryFee = hasItems && subtotal <= FREE_DELIVERY_ABOVE ? DELIVERY_FEE : 0;
  const total = round2(subtotal + deliveryFee);

  const nowMinutes = getEffectiveMinutes(demoTime);
  const storeOpen = store
    ? nowMinutes >= toMinutes(store.openTime) && nowMinutes < toMinutes(store.closeTime)
    : false;
  const readyAtMinutes = store ? nowMinutes + store.prepTimeMinutes : nowMinutes;

  // A slot is disabled if it has passed, is too close to the preparation time,
  // or starts after the store closes
  function getSlotState(slot) {
    const startMinutes = toMinutes(slot.startTime);
    if (startMinutes < nowMinutes) {
      return { disabled: true, reason: 'Passed' };
    }
    if (startMinutes < readyAtMinutes) {
      return { disabled: true, reason: 'Too soon' };
    }
    if (store && startMinutes >= toMinutes(store.closeTime)) {
      return { disabled: true, reason: 'Store closed' };
    }
    return { disabled: false, reason: '' };
  }

  // ---------- Cart actions ----------
  async function saveCart(updatedCart) {
    const toSave =
      updatedCart.items.length === 0
        ? { storeId: null, storeName: '', items: [] }
        : updatedCart;
    setCart(toSave);
    try {
      await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(toSave));
    } catch (error) {
      // Ignore write error in UI
    }
  }

  function changeQuantity(cartItemId, delta) {
    const updatedItems = cart.items.map((item) => {
      if (item.cartItemId !== cartItemId) {
        return item;
      }
      const nextQty = item.quantity + delta;
      return { ...item, quantity: nextQty < 1 ? 1 : nextQty };
    });
    saveCart({ ...cart, items: updatedItems });
  }

  function removeItem(cartItemId) {
    const updatedItems = cart.items.filter((item) => item.cartItemId !== cartItemId);
    saveCart({ ...cart, items: updatedItems });
  }

  // ---------- Delivery location ----------
  function selectBuilding(building) {
    setSelectedBuilding(building);
    setBuildingModalVisible(false);
    setErrors({ ...errors, building: undefined });
  }

  function selectSavedLocation(location) {
    const building = campusData.buildings.find((b) => b.id === location.buildingId);
    if (building) {
      setSelectedBuilding(building);
    }
    setRoom(location.room);
    setErrors({ ...errors, building: undefined, room: undefined });
  }

  // ---------- Validation and order ----------
  function validateCheckout() {
    const nextErrors = {};

    if (subtotal < MIN_ORDER) {
      nextErrors.minimum = `Minimum order is $${MIN_ORDER.toFixed(2)}. Add more items to continue.`;
    }

    if (!storeOpen) {
      nextErrors.store = `${cart.storeName} is currently closed (${store ? store.openTime : ''} - ${
        store ? store.closeTime : ''
      }) and cannot receive orders.`;
    }

    if (!selectedBuilding) {
      nextErrors.building = 'Please choose a building.';
    }

    if (!room.trim()) {
      nextErrors.room = 'Room number is required.';
    }

    const slot = campusData.deliverySlots.find((s) => s.id === selectedSlotId);
    if (!slot) {
      nextErrors.slot = 'Please choose a delivery slot.';
    } else if (getSlotState(slot).disabled) {
      nextErrors.slot = 'This slot is no longer available. Choose another one.';
    }

    if (paymentMethod === 'wallet' && walletBalance < total) {
      nextErrors.payment = `Insufficient wallet balance ($${walletBalance.toFixed(
        2
      )}). Top up your wallet or choose cash on delivery.`;
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleReviewOrder() {
    if (validateCheckout()) {
      setConfirmModalVisible(true);
    }
  }

  async function handleConfirmOrder() {
    const slot = campusData.deliverySlots.find((s) => s.id === selectedSlotId);
    const orderId = `ORD-${Date.now()}`;
    const courier = COURIERS[Math.floor(Math.random() * COURIERS.length)];

    const newOrder = {
      id: orderId,
      createdAt: Date.now(),
      storeId: cart.storeId,
      storeName: cart.storeName,
      items: cart.items,
      subtotal,
      deliveryFee,
      total,
      paymentMethod,
      building: selectedBuilding.name,
      room: room.trim(),
      slotId: slot.id,
      slotLabel: slot.label,
      status: 'Received',
      courier,
      rating: null,
      comment: '',
      refunded: false,
    };

    try {
      // Save the order
      const savedOrders = await AsyncStorage.getItem(ORDERS_STORAGE_KEY);
      const orders = savedOrders ? JSON.parse(savedOrders) : [];
      await AsyncStorage.setItem(
        ORDERS_STORAGE_KEY,
        JSON.stringify([newOrder, ...orders])
      );

      // Wallet payment: deduct balance and add a transaction
      if (paymentMethod === 'wallet') {
        const newBalance = round2(walletBalance - total);
        await AsyncStorage.setItem(WALLET_STORAGE_KEY, newBalance.toFixed(2));

        const savedTxns = await AsyncStorage.getItem(TRANSACTIONS_STORAGE_KEY);
        const txns = savedTxns ? JSON.parse(savedTxns) : [];
        const newTxn = {
          id: `txn-${Date.now()}`,
          type: 'payment',
          amount: -total,
          description: `Order ${orderId} - ${cart.storeName}`,
          createdAt: Date.now(),
        };
        await AsyncStorage.setItem(
          TRANSACTIONS_STORAGE_KEY,
          JSON.stringify([newTxn, ...txns])
        );
      }

      // Empty the cart
      await AsyncStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify({ storeId: null, storeName: '', items: [] })
      );
    } catch (error) {
      // Ignore storage error in UI
    }

    setConfirmModalVisible(false);
    navigation.replace('OrderTracking', { orderId });
  }

  // ---------- Renderers ----------
  function renderCartItem({ item }) {
    const extrasText =
      item.extras && item.extras.length > 0 ? ` • ${item.extras.join(', ')}` : '';

    return (
      <View style={styles.itemCard}>
        <Image source={{ uri: item.image }} style={styles.itemImage} />

        <View style={styles.itemInfo}>
          <Text style={styles.itemName}>{item.name}</Text>
          <Text style={styles.itemMeta}>
            {item.size}
            {extrasText}
          </Text>
          <Text style={styles.itemPrice}>
            ${item.unitPrice.toFixed(2)} each • ${(item.unitPrice * item.quantity).toFixed(2)}
          </Text>

          <View style={styles.itemActions}>
            <View style={styles.quantityControls}>
              <TouchableOpacity
                style={styles.qtyButton}
                onPress={() => changeQuantity(item.cartItemId, -1)}
              >
                <Text style={styles.qtyButtonText}>-</Text>
              </TouchableOpacity>
              <Text style={styles.qtyValue}>{item.quantity}</Text>
              <TouchableOpacity
                style={styles.qtyButton}
                onPress={() => changeQuantity(item.cartItemId, 1)}
              >
                <Text style={styles.qtyButtonText}>+</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.removeButton}
              onPress={() => removeItem(item.cartItemId)}
            >
              <Text style={styles.removeButtonText}>Remove</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  function renderSavedLocation({ item }) {
    return (
      <TouchableOpacity
        style={styles.savedChip}
        onPress={() => selectSavedLocation(item)}
      >
        <Text style={styles.savedChipText}>{item.label}</Text>
      </TouchableOpacity>
    );
  }

  function renderSlot({ item }) {
    const state = getSlotState(item);
    const isSelected = selectedSlotId === item.id;

    return (
      <TouchableOpacity
        style={[
          styles.slotCard,
          isSelected && styles.slotCardSelected,
          state.disabled && styles.slotCardDisabled,
        ]}
        disabled={state.disabled}
        onPress={() => {
          setSelectedSlotId(item.id);
          setErrors({ ...errors, slot: undefined });
        }}
      >
        <Text
          style={[
            styles.slotText,
            isSelected && styles.slotTextSelected,
            state.disabled && styles.slotTextDisabled,
          ]}
        >
          {item.label}
        </Text>
        {state.disabled ? <Text style={styles.slotReason}>{state.reason}</Text> : null}
      </TouchableOpacity>
    );
  }

  function renderBuildingRow({ item }) {
    const isSelected = selectedBuilding && selectedBuilding.id === item.id;
    return (
      <TouchableOpacity
        style={[styles.buildingRow, isSelected && styles.buildingRowSelected]}
        onPress={() => selectBuilding(item)}
      >
        <Text
          style={[styles.buildingRowText, isSelected && styles.buildingRowTextSelected]}
        >
          {item.name}
        </Text>
      </TouchableOpacity>
    );
  }

  const selectedSlot = campusData.deliverySlots.find((s) => s.id === selectedSlotId);

  // Checkout sections shown under the list of items
  const checkoutSections = hasItems ? (
    <View>
      {/* Store status */}
      {!storeOpen && store ? (
        <Text style={styles.warningBanner}>
          {store.name} is currently closed ({store.openTime} - {store.closeTime}). Orders cannot
          be placed right now.
        </Text>
      ) : null}

      {/* Delivery Location */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Delivery Location</Text>

        {savedLocations.length > 0 ? (
          <View style={styles.savedWrapper}>
            <Text style={styles.smallLabel}>Saved locations</Text>
            <FlatList
              data={savedLocations}
              keyExtractor={(item) => item.id}
              renderItem={renderSavedLocation}
              horizontal
              showsHorizontalScrollIndicator={false}
            />
          </View>
        ) : null}

        <Text style={styles.label}>Building</Text>
        <TouchableOpacity
          style={[styles.selectBox, errors.building && styles.inputError]}
          onPress={() => setBuildingModalVisible(true)}
        >
          <Text
            style={selectedBuilding ? styles.selectBoxText : styles.selectBoxPlaceholder}
          >
            {selectedBuilding ? selectedBuilding.name : 'Choose a building'}
          </Text>
        </TouchableOpacity>
        {errors.building ? <Text style={styles.errorText}>{errors.building}</Text> : null}

        <Text style={styles.label}>Room Number</Text>
        <TextInput
          style={[styles.input, errors.room && styles.inputError]}
          placeholder="e.g. 204"
          value={room}
          onChangeText={(text) => {
            setRoom(text);
            if (errors.room) {
              setErrors({ ...errors, room: undefined });
            }
          }}
        />
        {errors.room ? <Text style={styles.errorText}>{errors.room}</Text> : null}
      </View>

      {/* Delivery Time */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Delivery Time (Class Break)</Text>
        {store ? (
          <Text style={styles.hintText}>
            {store.name} needs ~{store.prepTimeMinutes} min to prepare your order.
          </Text>
        ) : null}
        <FlatList
          data={campusData.deliverySlots}
          extraData={{ selectedSlotId, demoTime }}
          keyExtractor={(item) => item.id}
          renderItem={renderSlot}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.slotList}
        />
        {errors.slot ? <Text style={styles.errorText}>{errors.slot}</Text> : null}
      </View>

      {/* Payment Method */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Payment Method</Text>
        <View style={styles.paymentRow}>
          <TouchableOpacity
            style={[
              styles.paymentButton,
              paymentMethod === 'wallet' && styles.paymentButtonActive,
            ]}
            onPress={() => {
              setPaymentMethod('wallet');
              setErrors({ ...errors, payment: undefined });
            }}
          >
            <Text
              style={[
                styles.paymentButtonText,
                paymentMethod === 'wallet' && styles.paymentButtonTextActive,
              ]}
            >
              Campus Wallet
            </Text>
            <Text
              style={[
                styles.paymentSubText,
                paymentMethod === 'wallet' && styles.paymentButtonTextActive,
              ]}
            >
              Balance: ${walletBalance.toFixed(2)}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.paymentButton,
              paymentMethod === 'cash' && styles.paymentButtonActive,
            ]}
            onPress={() => {
              setPaymentMethod('cash');
              setErrors({ ...errors, payment: undefined });
            }}
          >
            <Text
              style={[
                styles.paymentButtonText,
                paymentMethod === 'cash' && styles.paymentButtonTextActive,
              ]}
            >
              Cash on Delivery
            </Text>
            <Text
              style={[
                styles.paymentSubText,
                paymentMethod === 'cash' && styles.paymentButtonTextActive,
              ]}
            >
              Pay the courier
            </Text>
          </TouchableOpacity>
        </View>
        {errors.payment ? <Text style={styles.errorText}>{errors.payment}</Text> : null}
      </View>

      {/* Order Summary */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Order Summary</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Subtotal</Text>
          <Text style={styles.summaryValue}>${subtotal.toFixed(2)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>
            Delivery fee (free above ${FREE_DELIVERY_ABOVE})
          </Text>
          <Text style={styles.summaryValue}>
            {deliveryFee === 0 ? 'Free' : `$${deliveryFee.toFixed(2)}`}
          </Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>${total.toFixed(2)}</Text>
        </View>
        {errors.minimum ? <Text style={styles.errorText}>{errors.minimum}</Text> : null}
        {errors.store ? <Text style={styles.errorText}>{errors.store}</Text> : null}
      </View>

      <TouchableOpacity style={styles.placeOrderButton} onPress={handleReviewOrder}>
        <Text style={styles.placeOrderText}>Review & Place Order • ${total.toFixed(2)}</Text>
      </TouchableOpacity>
    </View>
  ) : null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingContainer>
        <FlatList
          data={cart.items}
          keyExtractor={(item) => item.cartItemId}
          renderItem={renderCartItem}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            hasItems ? (
              <Text style={styles.storeTitle}>Order from {cart.storeName}</Text>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>Your cart is empty</Text>
              <Text style={styles.emptyText}>
                Browse the campus stores and add items to start an order.
              </Text>
              <TouchableOpacity
                style={styles.browseButton}
                onPress={() => navigation.popToTop()}
              >
                <Text style={styles.browseButtonText}>Browse Stores</Text>
              </TouchableOpacity>
            </View>
          }
          ListFooterComponent={checkoutSections}
        />
      </KeyboardAvoidingContainer>

      {/* Building picker Modal */}
      <Modal
        visible={buildingModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBuildingModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Choose a Building</Text>
            <FlatList
              data={campusData.buildings}
              keyExtractor={(item) => item.id}
              renderItem={renderBuildingRow}
              extraData={selectedBuilding}
            />
            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => setBuildingModalVisible(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Order confirmation Modal */}
      <Modal
        visible={confirmModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmModalVisible(false)}
      >
        <View style={styles.modalOverlayCenter}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>Confirm Your Order</Text>

            <View style={styles.confirmRow}>
              <Text style={styles.confirmLabel}>Store</Text>
              <Text style={styles.confirmValue}>{cart.storeName}</Text>
            </View>
            <View style={styles.confirmRow}>
              <Text style={styles.confirmLabel}>Items</Text>
              <Text style={styles.confirmValue}>
                {cart.items.reduce((sum, item) => sum + item.quantity, 0)}
              </Text>
            </View>
            <View style={styles.confirmRow}>
              <Text style={styles.confirmLabel}>Deliver to</Text>
              <Text style={styles.confirmValue}>
                {selectedBuilding ? selectedBuilding.name : ''}, Room {room.trim()}
              </Text>
            </View>
            <View style={styles.confirmRow}>
              <Text style={styles.confirmLabel}>Break slot</Text>
              <Text style={styles.confirmValue}>{selectedSlot ? selectedSlot.label : ''}</Text>
            </View>
            <View style={styles.confirmRow}>
              <Text style={styles.confirmLabel}>Payment</Text>
              <Text style={styles.confirmValue}>
                {paymentMethod === 'wallet' ? 'Campus Wallet' : 'Cash on Delivery'}
              </Text>
            </View>
            <View style={styles.confirmRow}>
              <Text style={styles.confirmLabel}>Delivery fee</Text>
              <Text style={styles.confirmValue}>
                {deliveryFee === 0 ? 'Free' : `$${deliveryFee.toFixed(2)}`}
              </Text>
            </View>
            <View style={styles.confirmTotalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>${total.toFixed(2)}</Text>
            </View>

            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setConfirmModalVisible(false)}
              >
                <Text style={styles.confirmCancelText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmOkBtn} onPress={handleConfirmOrder}>
                <Text style={styles.confirmOkText}>Confirm Order</Text>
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
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  storeTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 10,
  },
  itemCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  itemImage: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#EEF2F7',
    marginRight: 12,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
  },
  itemMeta: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0A2E5C',
    marginTop: 4,
  },
  itemActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#EEF2F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0A2E5C',
  },
  qtyValue: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
    marginHorizontal: 14,
  },
  removeButton: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  removeButtonText: {
    color: '#DC2626',
    fontWeight: '600',
    fontSize: 12,
  },
  emptyBox: {
    alignItems: 'center',
    marginTop: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 16,
  },
  browseButton: {
    backgroundColor: '#0A2E5C',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  browseButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  warningBanner: {
    backgroundColor: '#FEF3C7',
    color: '#92400E',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 10,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 8,
  },
  smallLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 6,
  },
  savedWrapper: {
    marginBottom: 4,
  },
  savedChip: {
    backgroundColor: '#E0E7FF',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
  },
  savedChipText: {
    color: '#1E3A8A',
    fontSize: 12,
    fontWeight: '600',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F9FAFB',
    color: '#111827',
  },
  inputError: {
    borderColor: '#DC2626',
  },
  selectBox: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#F9FAFB',
  },
  selectBoxText: {
    fontSize: 14,
    color: '#111827',
  },
  selectBoxPlaceholder: {
    fontSize: 14,
    color: '#9CA3AF',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    marginTop: 6,
  },
  hintText: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 8,
  },
  slotList: {
    flexGrow: 0,
  },
  slotCard: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 8,
    alignItems: 'center',
  },
  slotCardSelected: {
    backgroundColor: '#0A2E5C',
    borderColor: '#0A2E5C',
  },
  slotCardDisabled: {
    backgroundColor: '#F3F4F6',
    opacity: 0.6,
  },
  slotText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  slotTextSelected: {
    color: '#FFFFFF',
  },
  slotTextDisabled: {
    color: '#9CA3AF',
  },
  slotReason: {
    fontSize: 11,
    color: '#DC2626',
    marginTop: 2,
    fontWeight: '600',
  },
  paymentRow: {
    flexDirection: 'row',
    gap: 10,
  },
  paymentButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#F9FAFB',
  },
  paymentButtonActive: {
    backgroundColor: '#0A2E5C',
    borderColor: '#0A2E5C',
  },
  paymentButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  paymentButtonTextActive: {
    color: '#FFFFFF',
  },
  paymentSubText: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  summaryLabel: {
    fontSize: 13,
    color: '#4B5563',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#D1D5DB',
    paddingTop: 8,
    marginTop: 4,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#0A2E5C',
  },
  totalValue: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#0A2E5C',
  },
  placeOrderButton: {
    backgroundColor: '#0A2E5C',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 14,
  },
  placeOrderText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalOverlayCenter: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '70%',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 12,
  },
  buildingRow: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
    backgroundColor: '#F9FAFB',
  },
  buildingRowSelected: {
    backgroundColor: '#0A2E5C',
    borderColor: '#0A2E5C',
  },
  buildingRowText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
  },
  buildingRowTextSelected: {
    color: '#FFFFFF',
  },
  modalCancel: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalCancelText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '600',
  },
  confirmCard: {
    backgroundColor: '#FFFFFF',
    margin: 24,
    borderRadius: 16,
    padding: 20,
  },
  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  confirmLabel: {
    fontSize: 13,
    color: '#6B7280',
  },
  confirmValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
    flex: 1,
    textAlign: 'right',
    marginLeft: 12,
  },
  confirmTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#D1D5DB',
    paddingTop: 10,
    marginTop: 4,
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 18,
  },
  confirmCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#EEF2F7',
  },
  confirmCancelText: {
    color: '#374151',
    fontWeight: '600',
    fontSize: 14,
  },
  confirmOkBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#0A2E5C',
  },
  confirmOkText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
});