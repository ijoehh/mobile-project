import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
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

const CART_STORAGE_KEY = '@campusgo_cart';
const PRINTING_STORE_ID = 'store-4';

const SAMPLE_DOCUMENTS = [
  'PROG421_Project_Report.pdf',
  'Lab4_Digital_Systems.pdf',
  'Calculus_Problem_Set.pdf',
  'Software_Architecture_Slides.pdf',
];

export default function PrintingServiceScreen({ navigation, route }) {
  const printingStore =
    route.params?.store ||
    campusData.stores.find((s) => s.id === PRINTING_STORE_ID) ||
    campusData.stores[3];

  const pricing = campusData.printingPricing;

  // Form states
  const [documentName, setDocumentName] = useState('');
  const [sampleIndex, setSampleIndex] = useState(0);
  const [uploadSimulated, setUploadSimulated] = useState(false);

  const [pagesInput, setPagesInput] = useState('10');
  const [copiesInput, setCopiesInput] = useState('1');
  const [colorMode, setColorMode] = useState('bw'); // 'bw' | 'color'
  const [sidesMode, setSidesMode] = useState('single'); // 'single' | 'double'
  const [bindingMode, setBindingMode] = useState('none'); // 'none' | 'staple' | 'spiral'

  // Validation and feedback states
  const [errors, setErrors] = useState({});
  const [feedbackMessage, setFeedbackMessage] = useState('');

  // Cart & one-store-only conflict Modal states
  const [cart, setCart] = useState({
    storeId: null,
    storeName: '',
    items: [],
  });
  const [conflictModalVisible, setConflictModalVisible] = useState(false);
  const [pendingPrintItem, setPendingPrintItem] = useState(null);

  useEffect(() => {
    let timer;
    let stopped = false;
    let lastJson = '';

    async function loadCart() {
      try {
        const savedCart = await AsyncStorage.getItem(CART_STORAGE_KEY);
        if (!stopped && savedCart && savedCart !== lastJson) {
          lastJson = savedCart;
          setCart(JSON.parse(savedCart));
        }
      } catch (error) {
        // Keep empty cart fallback
      }
      if (!stopped) {
        timer = setTimeout(loadCart, 1000);
      }
    }

    loadCart();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  // Parse numeric inputs safely for live price calculation
  const parsedPages = parseInt(pagesInput, 10);
  const parsedCopies = parseInt(copiesInput, 10);
  const validPagesForCalc =
    !isNaN(parsedPages) && parsedPages > 0 ? parsedPages : 0;
  const validCopiesForCalc =
    !isNaN(parsedCopies) && parsedCopies > 0 ? parsedCopies : 0;

  const pageRate = pricing.pageRates[colorMode][sidesMode];
  const bindingFee = pricing.bindingRates[bindingMode];
  const pagesCostPerCopy = validPagesForCalc * pageRate;
  const unitCostPerCopy =
    validPagesForCalc > 0 ? pagesCostPerCopy + bindingFee : 0;
  const liveTotalPrice = unitCostPerCopy * validCopiesForCalc;

  const sheetsPerCopy =
    sidesMode === 'double'
      ? Math.ceil(validPagesForCalc / 2)
      : validPagesForCalc;

  function handleSimulateUpload() {
    const nextFile = SAMPLE_DOCUMENTS[sampleIndex % SAMPLE_DOCUMENTS.length];
    setDocumentName(nextFile);
    setSampleIndex(sampleIndex + 1);
    setUploadSimulated(true);
    if (errors.documentName) {
      setErrors({ ...errors, documentName: undefined });
    }
  }

  function validatePrintForm() {
    const nextErrors = {};
    const trimmedDoc = documentName.trim();

    if (!trimmedDoc) {
      nextErrors.documentName =
        'Please enter a document name or attach a file.';
    }

    if (!/^\d+$/.test(pagesInput.trim()) || parsedPages <= 0) {
      nextErrors.pages = 'Number of pages must be greater than 0.';
    } else if (parsedPages > pricing.maxPagesPerOrder) {
      nextErrors.pages = `Maximum ${pricing.maxPagesPerOrder} pages allowed per order.`;
    }

    if (!/^\d+$/.test(copiesInput.trim()) || parsedCopies <= 0) {
      nextErrors.copies = 'Number of copies must be greater than 0.';
    }

    if (
      !nextErrors.pages &&
      !nextErrors.copies &&
      parsedPages * parsedCopies > pricing.maxPagesPerOrder
    ) {
      nextErrors.totalPages = `Total printed pages (${
        parsedPages * parsedCopies
      }) cannot exceed ${pricing.maxPagesPerOrder} pages per order.`;
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function saveCartToStorage(updatedCart) {
    setCart(updatedCart);
    try {
      await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(updatedCart));
    } catch (error) {
      // Ignore write error in UI
    }
  }

  function getOptionLabels() {
    const colorLabel = colorMode === 'bw' ? 'B&W' : 'Color';
    const sidesLabel =
      sidesMode === 'single' ? 'Single-sided' : 'Double-sided';
    let bindingLabel = 'No Binding';
    if (bindingMode === 'staple') {
      bindingLabel = 'Stapled';
    } else if (bindingMode === 'spiral') {
      bindingLabel = 'Spiral Binding';
    }
    return { colorLabel, sidesLabel, bindingLabel };
  }

  async function handleAddPrintJob() {
    setFeedbackMessage('');
    if (!validatePrintForm()) {
      return;
    }

    const trimmedDoc = documentName.trim();
    const { colorLabel, sidesLabel, bindingLabel } = getOptionLabels();

    const printCartItem = {
      cartItemId: `print-${Date.now()}`,
      optionKey: `print|${trimmedDoc}|${parsedPages}|${colorMode}|${sidesMode}|${bindingMode}`,
      productId: `custom-print-${Date.now()}`,
      name: `Print: ${trimmedDoc}`,
      image: printingStore.logo,
      size: `${parsedPages}p • ${colorLabel} • ${sidesLabel}`,
      extras: [bindingLabel],
      unitPrice: unitCostPerCopy,
      quantity: parsedCopies,
    };

    // Enforce one-store-only cart rule
    if (
      cart.items.length > 0 &&
      cart.storeId &&
      cart.storeId !== printingStore.id
    ) {
      setPendingPrintItem(printCartItem);
      setConflictModalVisible(true);
      return;
    }

    const updatedCart = {
      storeId: printingStore.id,
      storeName: printingStore.name,
      items: [...cart.items, printCartItem],
    };

    await saveCartToStorage(updatedCart);
    setFeedbackMessage(
      `Added "${trimmedDoc}" (${parsedCopies} cop${
        parsedCopies === 1 ? 'y' : 'ies'
      }) to ${printingStore.name} cart.`
    );
  }

  async function handleConfirmEmptyAndAdd() {
    if (!pendingPrintItem) {
      setConflictModalVisible(false);
      return;
    }

    const freshCart = {
      storeId: printingStore.id,
      storeName: printingStore.name,
      items: [pendingPrintItem],
    };
    await saveCartToStorage(freshCart);
    setConflictModalVisible(false);
    setFeedbackMessage(
      `Cart emptied and added "${pendingPrintItem.name}" to ${printingStore.name} cart.`
    );
    setPendingPrintItem(null);
  }

  let totalCartItems = 0;
  for (let i = 0; i < cart.items.length; i++) {
    totalCartItems += cart.items[i].quantity;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingContainer>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
        {/* Printing Office Header + Cart Badge */}
        <View style={styles.headerBanner}>
          <Image
            source={{ uri: printingStore.logo }}
            style={styles.headerLogo}
          />
          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle}>{printingStore.name}</Text>
            <Text style={styles.headerSubtitle}>
              Classroom Document Delivery • ~{printingStore.prepTimeMinutes} min
            </Text>
          </View>

          <TouchableOpacity
            style={styles.cartBadge}
            onPress={() => navigation.navigate('Cart')}
          >
            <Text style={styles.cartBadgeLabel}>Cart</Text>
            <View style={styles.cartCountCircle}>
              <Text style={styles.cartCountText}>{totalCartItems}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Link to Printing Office Ready-Made Supplies (Screen 3) */}
        <TouchableOpacity
          style={styles.suppliesLinkButton}
          onPress={() =>
            navigation.navigate('StoreMenu', { store: printingStore })
          }
        >
          <Text style={styles.suppliesLinkText}>
            Need folders or printed packs? Browse Printing Office Supplies →
          </Text>
        </TouchableOpacity>

        {/* Price Table Reference Card */}
        <View style={styles.priceTableCard}>
          <Text style={styles.sectionTitle}>Printing Price Table</Text>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Black & White (Single / Double)</Text>
            <Text style={styles.priceValue}>
              ${pricing.pageRates.bw.single.toFixed(2)} / $
              {pricing.pageRates.bw.double.toFixed(2)} per page
            </Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Color (Single / Double)</Text>
            <Text style={styles.priceValue}>
              ${pricing.pageRates.color.single.toFixed(2)} / $
              {pricing.pageRates.color.double.toFixed(2)} per page
            </Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Binding (None / Staple / Spiral)</Text>
            <Text style={styles.priceValue}>
              Free / +${pricing.bindingRates.staple.toFixed(2)} / +$
              {pricing.bindingRates.spiral.toFixed(2)}
            </Text>
          </View>
        </View>

        {feedbackMessage ? (
          <Text style={styles.feedbackBanner}>{feedbackMessage}</Text>
        ) : null}

        {/* Custom Printing Form */}
        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>Document & Print Options</Text>

          {/* Document Name + Simulated Upload */}
          <Text style={styles.label}>Document Name</Text>
          <View style={styles.uploadRow}>
            <TextInput
              style={[
                styles.input,
                styles.uploadInput,
                errors.documentName && styles.inputError,
              ]}
              placeholder="e.g. Lecture_Notes.pdf"
              value={documentName}
              onChangeText={(text) => {
                setDocumentName(text);
                setUploadSimulated(false);
              }}
            />
            <TouchableOpacity
              style={styles.uploadButton}
              onPress={handleSimulateUpload}
            >
              <Text style={styles.uploadButtonText}>Attach File</Text>
            </TouchableOpacity>
          </View>
          {uploadSimulated && documentName ? (
            <Text style={styles.uploadedHint}>
              ✓ File attached: {documentName}
            </Text>
          ) : null}
          {errors.documentName ? (
            <Text style={styles.errorText}>{errors.documentName}</Text>
          ) : null}

          {/* Pages & Copies Row */}
          <View style={styles.twoColRow}>
            <View style={styles.colItem}>
              <Text style={styles.label}>Pages (1–200)</Text>
              <TextInput
                style={[styles.input, errors.pages && styles.inputError]}
                keyboardType="numeric"
                placeholder="10"
                value={pagesInput}
                onChangeText={setPagesInput}
              />
              {errors.pages ? (
                <Text style={styles.errorText}>{errors.pages}</Text>
              ) : null}
            </View>

            <View style={styles.colItem}>
              <Text style={styles.label}>Copies</Text>
              <TextInput
                style={[styles.input, errors.copies && styles.inputError]}
                keyboardType="numeric"
                placeholder="1"
                value={copiesInput}
                onChangeText={setCopiesInput}
              />
              {errors.copies ? (
                <Text style={styles.errorText}>{errors.copies}</Text>
              ) : null}
            </View>
          </View>

          {errors.totalPages ? (
            <Text style={styles.errorText}>{errors.totalPages}</Text>
          ) : null}

          {/* Color Mode */}
          <Text style={styles.label}>Print Color</Text>
          <View style={styles.selectorRow}>
            <TouchableOpacity
              style={[
                styles.optionButton,
                colorMode === 'bw' && styles.optionButtonActive,
              ]}
              onPress={() => setColorMode('bw')}
            >
              <Text
                style={[
                  styles.optionButtonText,
                  colorMode === 'bw' && styles.optionButtonTextActive,
                ]}
              >
                Black & White
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.optionButton,
                colorMode === 'color' && styles.optionButtonActive,
              ]}
              onPress={() => setColorMode('color')}
            >
              <Text
                style={[
                  styles.optionButtonText,
                  colorMode === 'color' && styles.optionButtonTextActive,
                ]}
              >
                Color
              </Text>
            </TouchableOpacity>
          </View>

          {/* Single or Double-Sided */}
          <Text style={styles.label}>Paper Sides</Text>
          <View style={styles.selectorRow}>
            <TouchableOpacity
              style={[
                styles.optionButton,
                sidesMode === 'single' && styles.optionButtonActive,
              ]}
              onPress={() => setSidesMode('single')}
            >
              <Text
                style={[
                  styles.optionButtonText,
                  sidesMode === 'single' && styles.optionButtonTextActive,
                ]}
              >
                Single-Sided
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.optionButton,
                sidesMode === 'double' && styles.optionButtonActive,
              ]}
              onPress={() => setSidesMode('double')}
            >
              <Text
                style={[
                  styles.optionButtonText,
                  sidesMode === 'double' && styles.optionButtonTextActive,
                ]}
              >
                Double-Sided
              </Text>
            </TouchableOpacity>
          </View>

          {/* Binding */}
          <Text style={styles.label}>Binding</Text>
          <View style={styles.selectorRow}>
            <TouchableOpacity
              style={[
                styles.optionButton,
                bindingMode === 'none' && styles.optionButtonActive,
              ]}
              onPress={() => setBindingMode('none')}
            >
              <Text
                style={[
                  styles.optionButtonText,
                  bindingMode === 'none' && styles.optionButtonTextActive,
                ]}
              >
                None ($0)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.optionButton,
                bindingMode === 'staple' && styles.optionButtonActive,
              ]}
              onPress={() => setBindingMode('staple')}
            >
              <Text
                style={[
                  styles.optionButtonText,
                  bindingMode === 'staple' && styles.optionButtonTextActive,
                ]}
              >
                Staple (+$0.25)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.optionButton,
                bindingMode === 'spiral' && styles.optionButtonActive,
              ]}
              onPress={() => setBindingMode('spiral')}
            >
              <Text
                style={[
                  styles.optionButtonText,
                  bindingMode === 'spiral' && styles.optionButtonTextActive,
                ]}
              >
                Spiral (+$1.50)
              </Text>
            </TouchableOpacity>
          </View>

          {/* Live Price Breakdown */}
          <View style={styles.summaryBox}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>
                Pages ({validPagesForCalc} × ${pageRate.toFixed(2)} •{' '}
                {sheetsPerCopy} sheet{sheetsPerCopy === 1 ? '' : 's'}/copy)
              </Text>
              <Text style={styles.summaryValue}>
                ${pagesCostPerCopy.toFixed(2)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Binding per copy</Text>
              <Text style={styles.summaryValue}>
                ${bindingFee.toFixed(2)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>
                Copies multiplier (×{validCopiesForCalc})
              </Text>
              <Text style={styles.summaryValue}>
                ${unitCostPerCopy.toFixed(2)} / copy
              </Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Live Estimated Total</Text>
              <Text style={styles.totalValue}>
                ${liveTotalPrice.toFixed(2)}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.submitButton}
            onPress={handleAddPrintJob}
          >
            <Text style={styles.submitButtonText}>
              Add Print Job to Cart • ${liveTotalPrice.toFixed(2)}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      </KeyboardAvoidingContainer>

      {/* One-Store-Only Conflict Modal */}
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
              Your cart currently contains items from {cart.storeName}. CampusGo
              allows ordering from one store at a time. Empty your cart and add
              this print job from {printingStore.name}?
            </Text>

            <View style={styles.conflictActions}>
              <TouchableOpacity
                style={styles.conflictCancelBtn}
                onPress={() => {
                  setConflictModalVisible(false);
                  setPendingPrintItem(null);
                }}
              >
                <Text style={styles.conflictCancelText}>Keep Cart</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.conflictConfirmBtn}
                onPress={handleConfirmEmptyAndAdd}
              >
                <Text style={styles.conflictConfirmText}>Empty & Add</Text>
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
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  headerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A2E5C',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  headerLogo: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    marginRight: 12,
  },
  headerInfo: {
    flex: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: '#CBD5E1',
    fontSize: 12,
    marginTop: 2,
  },
  cartBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  cartBadgeLabel: {
    color: '#0A2E5C',
    fontWeight: 'bold',
    fontSize: 13,
    marginRight: 6,
  },
  cartCountCircle: {
    backgroundColor: '#DC2626',
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  cartCountText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  suppliesLinkButton: {
    backgroundColor: '#E0E7FF',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  suppliesLinkText: {
    color: '#1E3A8A',
    fontSize: 13,
    fontWeight: '600',
  },
  priceTableCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 10,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  priceLabel: {
    fontSize: 13,
    color: '#4B5563',
  },
  priceValue: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#111827',
  },
  feedbackBanner: {
    backgroundColor: '#DCFCE7',
    color: '#166534',
    padding: 12,
    borderRadius: 10,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 10,
    marginBottom: 6,
  },
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  uploadInput: {
    flex: 1,
  },
  inputError: {
    borderColor: '#DC2626',
  },
  uploadButton: {
    backgroundColor: '#0A2E5C',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
  },
  uploadButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  uploadedHint: {
    color: '#166534',
    fontSize: 12,
    marginTop: 4,
    fontWeight: '600',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    marginTop: 4,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 12,
  },
  colItem: {
    flex: 1,
  },
  selectorRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optionButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  optionButtonActive: {
    backgroundColor: '#0A2E5C',
    borderColor: '#0A2E5C',
  },
  optionButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
  },
  optionButtonTextActive: {
    color: '#FFFFFF',
  },
  summaryBox: {
    backgroundColor: '#F4F6FA',
    borderRadius: 12,
    padding: 14,
    marginTop: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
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
  submitButton: {
    backgroundColor: '#0A2E5C',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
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