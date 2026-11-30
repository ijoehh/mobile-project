import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { formatTimeHHMM } from '../utils/timeUtils';
import KeyboardAvoidingContainer from '../components/KeyboardAvoidingContainer';

const ORDERS_STORAGE_KEY = '@campusgo_orders';
const WALLET_STORAGE_KEY = '@campusgo_wallet_balance';
const TRANSACTIONS_STORAGE_KEY = '@campusgo_wallet_transactions';

const STATUS_FLOW = ['Received', 'Preparing', 'On the way', 'Delivered'];
const STATUS_DELAY_MS = 2000; // simulated: status changes every 4 seconds
const STARS = [1, 2, 3, 4, 5];

function round2(value) {
  return Math.round(value * 100) / 100;
}

function formatOrderDate(ms) {
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()} ${formatTimeHHMM(d)}`;
}

export default function OrderTrackingScreen({ route }) {
  const orderId = route.params?.orderId;

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  // Rating form
  const [ratingStars, setRatingStars] = useState(0);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingError, setRatingError] = useState('');

  // Load the order from AsyncStorage on mount
  useEffect(() => {
    async function loadOrder() {
      try {
        const saved = await AsyncStorage.getItem(ORDERS_STORAGE_KEY);
        const orders = saved ? JSON.parse(saved) : [];
        const found = orders.find((o) => o.id === orderId);
        setOrder(found || null);
      } catch (error) {
        setOrder(null);
      }
      setLoading(false);
    }

    loadOrder();
  }, [orderId]);

  // Simulated tracking: move to the next status after a few seconds.
  // The timer is cleaned up when the status changes or the screen is removed.
  useEffect(() => {
    if (!order) {
      return;
    }
    const currentIndex = STATUS_FLOW.indexOf(order.status);
    if (currentIndex === -1 || currentIndex >= STATUS_FLOW.length - 1) {
      return;
    }

    const timer = setTimeout(() => {
      updateOrder({ ...order, status: STATUS_FLOW[currentIndex + 1] });
    }, STATUS_DELAY_MS);

    return () => clearTimeout(timer);
  }, [order]);

  async function persistOrder(updated) {
    try {
      const saved = await AsyncStorage.getItem(ORDERS_STORAGE_KEY);
      const orders = saved ? JSON.parse(saved) : [];
      const next = orders.map((o) => (o.id === updated.id ? updated : o));
      await AsyncStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      // Ignore storage error in UI
    }
  }

  function updateOrder(updated) {
    setOrder(updated);
    persistOrder(updated);
  }

  // Cancel is only possible while the order is still "Received"
  async function handleCancel() {
    if (!order || order.status !== 'Received') {
      return;
    }

    const updated = { ...order, status: 'Cancelled' };

    // Refund the wallet if the order was paid with it
    if (order.paymentMethod === 'wallet') {
      try {
        const savedBalance = await AsyncStorage.getItem(WALLET_STORAGE_KEY);
        const currentBalance = savedBalance !== null ? parseFloat(savedBalance) : 0;
        const newBalance = round2(currentBalance + order.total);
        await AsyncStorage.setItem(WALLET_STORAGE_KEY, newBalance.toFixed(2));

        const savedTxns = await AsyncStorage.getItem(TRANSACTIONS_STORAGE_KEY);
        const txns = savedTxns ? JSON.parse(savedTxns) : [];
        const refundTxn = {
          id: `txn-${Date.now()}`,
          type: 'refund',
          amount: order.total,
          description: `Refund for ${order.id}`,
          createdAt: Date.now(),
        };
        await AsyncStorage.setItem(
          TRANSACTIONS_STORAGE_KEY,
          JSON.stringify([refundTxn, ...txns])
        );
        updated.refunded = true;
        setMessage(`Order cancelled. $${order.total.toFixed(2)} was refunded to your wallet.`);
      } catch (error) {
        setMessage('Order cancelled.');
      }
    } else {
      setMessage('Order cancelled.');
    }

    updateOrder(updated);
  }

  function handleSubmitRating() {
    if (ratingStars < 1) {
      setRatingError('Please choose a rating from 1 to 5 stars.');
      return;
    }
    setRatingError('');
    updateOrder({ ...order, rating: ratingStars, comment: ratingComment.trim() });
    setMessage('Thank you for rating your order!');
  }

  // ---------- Renderers ----------
  function renderStep({ item }) {
    return (
      <View style={styles.stepRow}>
        <View style={styles.stepIndicatorColumn}>
          <View
            style={[
              styles.stepDot,
              item.state === 'done' && styles.stepDotDone,
              item.state === 'current' && styles.stepDotCurrent,
              item.state === 'cancelled' && styles.stepDotCancelled,
            ]}
          />
          {!item.isLast ? (
            <View style={[styles.stepLine, item.state === 'done' && styles.stepLineDone]} />
          ) : null}
        </View>
        <View style={styles.stepTextColumn}>
          <Text
            style={[
              styles.stepLabel,
              item.state === 'pending' && styles.stepLabelPending,
              item.state === 'cancelled' && styles.stepLabelCancelled,
            ]}
          >
            {item.label}
          </Text>
          {item.state === 'current' ? (
            <Text style={styles.stepHint}>In progress...</Text>
          ) : null}
        </View>
      </View>
    );
  }

  function renderStar({ item }) {
    return (
      <TouchableOpacity onPress={() => setRatingStars(item)}>
        <Text style={[styles.star, item <= ratingStars && styles.starActive]}>
          {item <= ratingStars ? '★' : '☆'}
        </Text>
      </TouchableOpacity>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.centerBox} edges={['bottom']}>
        <ActivityIndicator size="large" color="#0A2E5C" />
      </SafeAreaView>
    );
  }

  if (!order) {
    return (
      <SafeAreaView style={styles.centerBox} edges={['bottom']}>
        <Text style={styles.emptyText}>Order not found.</Text>
      </SafeAreaView>
    );
  }

  // Build the timeline steps
  const isCancelled = order.status === 'Cancelled';
  const stepNames = isCancelled ? ['Received', 'Cancelled'] : STATUS_FLOW;
  const currentIndex = isCancelled ? 1 : STATUS_FLOW.indexOf(order.status);
  const isDelivered = order.status === 'Delivered';

  const steps = stepNames.map((name, index) => {
    let state = 'pending';
    if (isCancelled && index === 1) {
      state = 'cancelled';
    } else if (index < currentIndex || (isDelivered && index === currentIndex)) {
      state = 'done';
    } else if (index === currentIndex) {
      state = 'current';
    }

    return {
      key: name,
      label:
        name === 'Delivered'
          ? `Delivered to ${order.building}, Room ${order.room}`
          : name,
      state,
      isLast: index === stepNames.length - 1,
    };
  });

  let totalItems = 0;
  for (let i = 0; i < order.items.length; i++) {
    totalItems += order.items[i].quantity;
  }

  const header = (
    <View>
      {message ? <Text style={styles.messageBanner}>{message}</Text> : null}

      <View style={styles.infoCard}>
        <Text style={styles.orderId}>{order.id}</Text>
        <Text style={styles.infoLine}>
          {order.storeName} • {totalItems} item{totalItems === 1 ? '' : 's'} • $
          {order.total.toFixed(2)}
        </Text>
        <Text style={styles.infoLine}>Placed: {formatOrderDate(order.createdAt)}</Text>
        <Text style={styles.infoLine}>
          Deliver to: {order.building}, Room {order.room}
        </Text>
        <Text style={styles.infoLine}>
          Payment: {order.paymentMethod === 'wallet' ? 'Campus Wallet' : 'Cash on Delivery'}
        </Text>

        <View style={styles.courierRow}>
          <View style={styles.courierBox}>
            <Text style={styles.courierLabel}>Courier</Text>
            <Text style={styles.courierValue}>{order.courier}</Text>
          </View>
          <View style={styles.courierBox}>
            <Text style={styles.courierLabel}>Estimated delivery</Text>
            <Text style={styles.courierValue}>{order.slotLabel}</Text>
          </View>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Order Status</Text>
    </View>
  );

  const footer = (
    <View>
      {/* Cancel button: only while the order is "Received" */}
      {order.status === 'Received' ? (
        <TouchableOpacity style={styles.cancelButton} onPress={handleCancel}>
          <Text style={styles.cancelButtonText}>Cancel Order</Text>
        </TouchableOpacity>
      ) : null}

      {/* Rating: only after delivery */}
      {isDelivered && order.rating === null ? (
        <View style={styles.ratingCard}>
          <Text style={styles.sectionTitle}>Rate Your Order</Text>
          <FlatList
            data={STARS}
            extraData={ratingStars}
            keyExtractor={(item) => String(item)}
            renderItem={renderStar}
            horizontal
            scrollEnabled={false}
          />
          <TextInput
            style={styles.commentInput}
            placeholder="Write a comment (optional)"
            value={ratingComment}
            onChangeText={setRatingComment}
            multiline
          />
          {ratingError ? <Text style={styles.errorText}>{ratingError}</Text> : null}
          <TouchableOpacity style={styles.submitButton} onPress={handleSubmitRating}>
            <Text style={styles.submitButtonText}>Submit Rating</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {isDelivered && order.rating !== null ? (
        <View style={styles.ratingCard}>
          <Text style={styles.sectionTitle}>Your Rating</Text>
          <Text style={styles.ratedStars}>
            {'★'.repeat(order.rating)}
            {'☆'.repeat(5 - order.rating)}
          </Text>
          {order.comment ? <Text style={styles.ratedComment}>{order.comment}</Text> : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingContainer>
        <FlatList
          data={steps}
          keyExtractor={(item) => item.key}
          renderItem={renderStep}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListFooterComponent={footer}
        />
      </KeyboardAvoidingContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F6FA',
  },
  centerBox: {
    flex: 1,
    backgroundColor: '#F4F6FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: '#6B7280',
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  messageBanner: {
    backgroundColor: '#DCFCE7',
    color: '#166534',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  infoCard: {
    backgroundColor: '#0A2E5C',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  orderId: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  infoLine: {
    color: '#CBD5E1',
    fontSize: 13,
    marginTop: 2,
  },
  courierRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  courierBox: {
    flex: 1,
    backgroundColor: '#14407A',
    borderRadius: 10,
    padding: 10,
  },
  courierLabel: {
    color: '#CBD5E1',
    fontSize: 11,
  },
  courierValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 10,
  },
  stepRow: {
    flexDirection: 'row',
    minHeight: 56,
  },
  stepIndicatorColumn: {
    width: 28,
    alignItems: 'center',
  },
  stepDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#D1D5DB',
  },
  stepDotDone: {
    backgroundColor: '#16A34A',
  },
  stepDotCurrent: {
    backgroundColor: '#F59E0B',
  },
  stepDotCancelled: {
    backgroundColor: '#DC2626',
  },
  stepLine: {
    flex: 1,
    width: 2,
    backgroundColor: '#D1D5DB',
  },
  stepLineDone: {
    backgroundColor: '#16A34A',
  },
  stepTextColumn: {
    flex: 1,
    paddingLeft: 10,
  },
  stepLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
  },
  stepLabelPending: {
    color: '#9CA3AF',
    fontWeight: '600',
  },
  stepLabelCancelled: {
    color: '#DC2626',
  },
  stepHint: {
    fontSize: 12,
    color: '#92400E',
    marginTop: 2,
  },
  cancelButton: {
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  cancelButtonText: {
    color: '#DC2626',
    fontWeight: 'bold',
    fontSize: 15,
  },
  ratingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  star: {
    fontSize: 34,
    color: '#9CA3AF',
    marginRight: 6,
  },
  starActive: {
    color: '#F59E0B',
  },
  commentInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F9FAFB',
    color: '#111827',
    marginTop: 12,
    minHeight: 70,
    textAlignVertical: 'top',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    marginTop: 6,
  },
  submitButton: {
    backgroundColor: '#0A2E5C',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  ratedStars: {
    fontSize: 28,
    color: '#F59E0B',
  },
  ratedComment: {
    fontSize: 14,
    color: '#4B5563',
    marginTop: 6,
  },
});