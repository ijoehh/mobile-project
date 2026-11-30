import React, { useEffect, useState } from 'react';
import {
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

const WALLET_STORAGE_KEY = '@campusgo_wallet_balance';
const TRANSACTIONS_STORAGE_KEY = '@campusgo_wallet_transactions';

const TOP_UP_PRESETS = [5, 10, 20, 50];
const MAX_TOP_UP = 200;

function round2(value) {
  return Math.round(value * 100) / 100;
}

function formatOrderDate(ms) {
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()} ${formatTimeHHMM(d)}`;
}

export default function WalletScreen() {
  const [balance, setBalance] = useState(25.0);
  const [transactions, setTransactions] = useState([]);
  const [amountInput, setAmountInput] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Tab screens stay mounted, so the balance and transactions are re-read from
  // AsyncStorage every second (timer with cleanup) to stay up to date.
  useEffect(() => {
    let timer;
    let stopped = false;
    let lastTxnJson = '';

    async function loadWallet() {
      try {
        const savedBalance = await AsyncStorage.getItem(WALLET_STORAGE_KEY);
        if (!stopped) {
          if (savedBalance !== null) {
            setBalance(parseFloat(savedBalance));
          } else {
            await AsyncStorage.setItem(WALLET_STORAGE_KEY, '25.00');
            setBalance(25.0);
          }
        }

        const savedTxns = await AsyncStorage.getItem(TRANSACTIONS_STORAGE_KEY);
        const txnJson = savedTxns || '[]';
        if (!stopped && txnJson !== lastTxnJson) {
          lastTxnJson = txnJson;
          setTransactions(JSON.parse(txnJson));
        }
      } catch (err) {
        // Keep current values
      }
      if (!stopped) {
        timer = setTimeout(loadWallet, 1000);
      }
    }

    loadWallet();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  // Simulated top-up: no real payment
  async function topUp(amount) {
    try {
      const savedBalance = await AsyncStorage.getItem(WALLET_STORAGE_KEY);
      const currentBalance = savedBalance !== null ? parseFloat(savedBalance) : 0;
      const newBalance = round2(currentBalance + amount);
      await AsyncStorage.setItem(WALLET_STORAGE_KEY, newBalance.toFixed(2));
      setBalance(newBalance);

      const savedTxns = await AsyncStorage.getItem(TRANSACTIONS_STORAGE_KEY);
      const txns = savedTxns ? JSON.parse(savedTxns) : [];
      const newTxn = {
        id: `txn-${Date.now()}`,
        type: 'topup',
        amount,
        description: 'Wallet top-up (simulated)',
        createdAt: Date.now(),
      };
      const updatedTxns = [newTxn, ...txns];
      await AsyncStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(updatedTxns));
      setTransactions(updatedTxns);

      setError('');
      setAmountInput('');
      setMessage(`$${amount.toFixed(2)} added to your wallet.`);
    } catch (err) {
      setError('Unable to top up. Please try again.');
    }
  }

  function handleCustomTopUp() {
    setMessage('');
    const trimmed = amountInput.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      setError('Enter a valid amount (e.g. 12 or 12.50).');
      return;
    }
    const amount = parseFloat(trimmed);
    if (amount <= 0) {
      setError('Amount must be greater than 0.');
      return;
    }
    if (amount > MAX_TOP_UP) {
      setError(`Maximum top-up is $${MAX_TOP_UP} at a time.`);
      return;
    }
    topUp(amount);
  }

  function handlePresetTopUp(amount) {
    setMessage('');
    topUp(amount);
  }

  function renderPreset({ item }) {
    return (
      <TouchableOpacity style={styles.presetButton} onPress={() => handlePresetTopUp(item)}>
        <Text style={styles.presetText}>+ ${item}</Text>
      </TouchableOpacity>
    );
  }

  function renderTransaction({ item }) {
    const isPositive = item.amount > 0;
    return (
      <View style={styles.txnRow}>
        <View style={styles.txnInfo}>
          <Text style={styles.txnDescription}>{item.description}</Text>
          <Text style={styles.txnDate}>{formatOrderDate(item.createdAt)}</Text>
        </View>
        <Text style={[styles.txnAmount, isPositive ? styles.amountPositive : styles.amountNegative]}>
          {isPositive ? '+' : '-'}${Math.abs(item.amount).toFixed(2)}
        </Text>
      </View>
    );
  }

  const header = (
    <View>
      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Campus Wallet Balance</Text>
        <Text style={styles.balanceValue}>${balance.toFixed(2)}</Text>
      </View>

      <View style={styles.topUpCard}>
        <Text style={styles.sectionTitle}>Top Up (Simulated)</Text>

        <FlatList
          data={TOP_UP_PRESETS}
          keyExtractor={(item) => String(item)}
          renderItem={renderPreset}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.presetList}
        />

        <Text style={styles.label}>Or enter an amount</Text>
        <View style={styles.customRow}>
          <TextInput
            style={[styles.input, error ? styles.inputError : null]}
            placeholder="e.g. 15"
            keyboardType="numeric"
            value={amountInput}
            onChangeText={setAmountInput}
          />
          <TouchableOpacity style={styles.topUpButton} onPress={handleCustomTopUp}>
            <Text style={styles.topUpButtonText}>Top Up</Text>
          </TouchableOpacity>
        </View>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {message ? <Text style={styles.messageText}>{message}</Text> : null}
      </View>

      <Text style={styles.sectionTitle}>Transactions</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingContainer>
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id}
          renderItem={renderTransaction}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={<Text style={styles.emptyText}>No wallet transactions yet.</Text>}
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
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  balanceCard: {
    backgroundColor: '#0A2E5C',
    borderRadius: 14,
    padding: 18,
    marginBottom: 14,
  },
  balanceLabel: {
    color: '#CBD5E1',
    fontSize: 13,
  },
  balanceValue: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: 'bold',
    marginTop: 4,
  },
  topUpCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 10,
  },
  presetList: {
    flexGrow: 0,
  },
  presetButton: {
    backgroundColor: '#E0E7FF',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginRight: 8,
  },
  presetText: {
    color: '#1E3A8A',
    fontWeight: 'bold',
    fontSize: 14,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 14,
    marginBottom: 6,
  },
  customRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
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
  topUpButton: {
    backgroundColor: '#0A2E5C',
    borderRadius: 10,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  topUpButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    marginTop: 6,
  },
  messageText: {
    color: '#166534',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
  },
  emptyText: {
    textAlign: 'center',
    color: '#6B7280',
    marginTop: 12,
    fontSize: 14,
  },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  txnInfo: {
    flex: 1,
    marginRight: 8,
  },
  txnDescription: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  txnDate: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  txnAmount: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  amountPositive: {
    color: '#166534',
  },
  amountNegative: {
    color: '#DC2626',
  },
});