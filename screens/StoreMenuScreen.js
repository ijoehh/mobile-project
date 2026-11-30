import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import campusData from '../data/campusData.json';

const CART_STORAGE_KEY = '@campusgo_cart';

export default function StoreMenuScreen({ navigation, route }) {
  const store = route.params?.store || campusData.stores[0];

  // Filter products belonging to this store
  const storeProducts = campusData.products.filter(
    (product) => product.storeId === store.id
  );

  // Extract unique product categories for this store
  const uniqueCategories = [];
  for (let i = 0; i < storeProducts.length; i++) {
    const cat = storeProducts[i].category;
    if (!uniqueCategories.includes(cat)) {
      uniqueCategories.push(cat);
    }
  }
  const categoryTabs = ['All', ...uniqueCategories];

  const [selectedCategory, setSelectedCategory] = useState('All');

  // Cart state saved in AsyncStorage: { storeId, storeName, items: [] }
  const [cart, setCart] = useState({
    storeId: null,
    storeName: '',
    items: [],
  });

  // Product Details Modal state
  const [activeProduct, setActiveProduct] = useState(null);
  const [selectedSize, setSelectedSize] = useState(null);
  const [selectedExtras, setSelectedExtras] = useState([]);
  const [quantity, setQuantity] = useState(1);

  // One-store-only conflict Modal state
  const [conflictModalVisible, setConflictModalVisible] = useState(false);
  const [pendingCartItem, setPendingCartItem] = useState(null);

  // Feedback banner message
  const [feedbackMessage, setFeedbackMessage] = useState('');

  // Load saved cart from AsyncStorage on mount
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

  // Build grouped rows (category header rows + product rows) for FlatList
  function buildGroupedListData() {
    const categoriesToShow =
      selectedCategory === 'All' ? uniqueCategories : [selectedCategory];

    const rows = [];
    for (let i = 0; i < categoriesToShow.length; i++) {
      const catName = categoriesToShow[i];
      rows.push({
        rowType: 'header',
        id: `header-${catName}`,
        title: catName,
      });

      const itemsInCategory = storeProducts.filter(
        (prod) => prod.category === catName
      );
      for (let j = 0; j < itemsInCategory.length; j++) {
        rows.push({
          rowType: 'product',
          ...itemsInCategory[j],
        });
      }
    }
    return rows;
  }

  function openProductModal(product) {
    setActiveProduct(product);
    const defaultSize =
      product.sizes && product.sizes.length > 0
        ? product.sizes[0]
        : { label: 'Standard', extraPrice: 0 };
    setSelectedSize(defaultSize);
    setSelectedExtras([]);
    setQuantity(1);
  }

  function closeProductModal() {
    setActiveProduct(null);
  }

  function toggleExtra(extraOption) {
    const exists = selectedExtras.some(
      (item) => item.label === extraOption.label
    );
    if (exists) {
      setSelectedExtras(
        selectedExtras.filter((item) => item.label !== extraOption.label)
      );
    } else {
      setSelectedExtras([...selectedExtras, extraOption]);
    }
  }

  function calculateUnitPrice() {
    if (!activeProduct) {
      return 0;
    }
    const sizeExtra = selectedSize ? selectedSize.extraPrice : 0;
    let extrasSum = 0;
    for (let i = 0; i < selectedExtras.length; i++) {
      extrasSum += selectedExtras[i].extraPrice;
    }
    return activeProduct.price + sizeExtra + extrasSum;
  }

  async function saveCartToStorage(updatedCart) {
    setCart(updatedCart);
    try {
      await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(updatedCart));
    } catch (error) {
      // Ignore storage write error in UI
    }
  }

  function appendItemToCart(baseCart, newItem) {
    // Merge quantity if identical product + size + extras already exists
    const existingIndex = baseCart.items.findIndex(
      (item) => item.optionKey === newItem.optionKey
    );

    const updatedItems = [...baseCart.items];
    if (existingIndex >= 0) {
      updatedItems[existingIndex] = {
        ...updatedItems[existingIndex],
        quantity: updatedItems[existingIndex].quantity + newItem.quantity,
      };
    } else {
      updatedItems.push(newItem);
    }

    return {
      storeId: store.id,
      storeName: store.name,
      items: updatedItems,
    };
  }

  async function handleAddToCart() {
    if (!activeProduct || !activeProduct.inStock) {
      return;
    }

    const extrasLabels = selectedExtras.map((e) => e.label).sort();
    const sizeLabel = selectedSize ? selectedSize.label : 'Standard';
    const unitPrice = calculateUnitPrice();

    const newItem = {
      cartItemId: `${activeProduct.id}-${Date.now()}`,
      optionKey: `${activeProduct.id}|${sizeLabel}|${extrasLabels.join(',')}`,
      productId: activeProduct.id,
      name: activeProduct.name,
      image: activeProduct.image,
      size: sizeLabel,
      extras: extrasLabels,
      unitPrice,
      quantity,
    };

    // Rule: cart can contain products from ONE store only
    if (
      cart.items.length > 0 &&
      cart.storeId &&
      cart.storeId !== store.id
    ) {
      setPendingCartItem(newItem);
      closeProductModal();
      setConflictModalVisible(true);
      return;
    }

    const updatedCart = appendItemToCart(cart, newItem);
    await saveCartToStorage(updatedCart);
    closeProductModal();
    setFeedbackMessage(`Added ${quantity}x ${activeProduct.name} to cart.`);
  }

  async function handleConfirmEmptyAndAdd() {
    if (!pendingCartItem) {
      setConflictModalVisible(false);
      return;
    }

    const freshCart = {
      storeId: store.id,
      storeName: store.name,
      items: [pendingCartItem],
    };
    await saveCartToStorage(freshCart);
    setConflictModalVisible(false);
    setFeedbackMessage(
      `Cart emptied and added ${pendingCartItem.quantity}x ${pendingCartItem.name}.`
    );
    setPendingCartItem(null);
  }

  // Total number of items in the cart (sum of quantities)
  let totalCartItems = 0;
  for (let i = 0; i < cart.items.length; i++) {
    totalCartItems += cart.items[i].quantity;
  }

  function renderCategoryTab({ item }) {
    const isActive = selectedCategory === item;
    return (
      <TouchableOpacity
        style={[styles.categoryChip, isActive && styles.categoryChipActive]}
        onPress={() => setSelectedCategory(item)}
      >
        <Text
          style={[
            styles.categoryChipText,
            isActive && styles.categoryChipTextActive,
          ]}
        >
          {item}
        </Text>
      </TouchableOpacity>
    );
  }

  function renderGroupedItem({ item }) {
    if (item.rowType === 'header') {
      return <Text style={styles.sectionHeader}>{item.title}</Text>;
    }

    return (
      <TouchableOpacity
        style={[styles.productCard, !item.inStock && styles.productCardDisabled]}
        onPress={() => openProductModal(item)}
      >
        <Image source={{ uri: item.image }} style={styles.productImage} />

        <View style={styles.productInfo}>
          <Text style={styles.productName}>{item.name}</Text>
          <Text style={styles.productPrice}>${item.price.toFixed(2)}</Text>

          {item.inStock ? (
            <Text style={styles.tapHint}>Tap to choose options</Text>
          ) : (
            <View style={styles.outOfStockBadge}>
              <Text style={styles.outOfStockText}>Out of Stock</Text>
            </View>
          )}
        </View>

        <TouchableOpacity
          style={[
            styles.quickSelectButton,
            !item.inStock && styles.quickSelectDisabled,
          ]}
          disabled={!item.inStock}
          onPress={() => openProductModal(item)}
        >
          <Text
            style={[
              styles.quickSelectText,
              !item.inStock && styles.quickSelectTextDisabled,
            ]}
          >
            {item.inStock ? '+ Add' : 'Unavailable'}
          </Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  }

  const groupedData = buildGroupedListData();
  const unitPrice = calculateUnitPrice();
  const modalTotal = unitPrice * quantity;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.container}>
        {/* Store Header + Cart Badge */}
        <View style={styles.storeBanner}>
          <Image source={{ uri: store.logo }} style={styles.storeBannerLogo} />
          <View style={styles.storeBannerInfo}>
            <Text style={styles.storeBannerName}>{store.name}</Text>
            <Text style={styles.storeBannerMeta}>
              {store.category} • ~{store.prepTimeMinutes} min prep
            </Text>
          </View>

          <TouchableOpacity
            style={styles.cartBadgeButton}
            onPress={() => navigation.navigate('Cart')}
          >
            <Text style={styles.cartBadgeLabel}>Cart</Text>
            <View style={styles.cartCountCircle}>
              <Text style={styles.cartCountText}>{totalCartItems}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {store.id === 'store-4' ? (
          <TouchableOpacity
            style={styles.customPrintBanner}
            onPress={() => navigation.navigate('PrintingService', { store })}
          >
            <Text style={styles.customPrintBannerText}>
              ← Upload & Order Custom Document Printing
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* Category Filter Tabs */}
        <View style={styles.tabsWrapper}>
          <FlatList
            data={categoryTabs}
            keyExtractor={(item) => item}
            renderItem={renderCategoryTab}
            horizontal
            showsHorizontalScrollIndicator={false}
          />
        </View>

        {feedbackMessage ? (
          <Text style={styles.feedbackBanner}>{feedbackMessage}</Text>
        ) : null}

        {/* Products Grouped by Category (FlatList) */}
        <FlatList
          data={groupedData}
          keyExtractor={(item) => item.id}
          renderItem={renderGroupedItem}
          contentContainerStyle={styles.listContent}
        />

        {/* Product Details & Options Modal */}
        <Modal
          visible={activeProduct !== null}
          transparent
          animationType="slide"
          onRequestClose={closeProductModal}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              {activeProduct ? (
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={styles.modalHeader}>
                    <Image
                      source={{ uri: activeProduct.image }}
                      style={styles.modalImage}
                    />
                    <View style={styles.modalHeaderText}>
                      <Text style={styles.modalTitle}>{activeProduct.name}</Text>
                      <Text style={styles.modalCategory}>
                        {activeProduct.category} • Base $
                        {activeProduct.price.toFixed(2)}
                      </Text>
                      {!activeProduct.inStock ? (
                        <Text style={styles.modalOutText}>
                          Out of stock — cannot be added to cart
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {/* Size Selector */}
                  {activeProduct.sizes && activeProduct.sizes.length > 0 ? (
                    <View style={styles.optionGroup}>
                      <Text style={styles.optionTitle}>Size / Option</Text>
                      <View style={styles.optionWrap}>
                        {activeProduct.sizes.map((sizeObj) => {
                          const isSelected =
                            selectedSize && selectedSize.label === sizeObj.label;
                          return (
                            <TouchableOpacity
                              key={sizeObj.label}
                              style={[
                                styles.optionChip,
                                isSelected && styles.optionChipSelected,
                              ]}
                              onPress={() => setSelectedSize(sizeObj)}
                            >
                              <Text
                                style={[
                                  styles.optionChipText,
                                  isSelected && styles.optionChipTextSelected,
                                ]}
                              >
                                {sizeObj.label}
                                {sizeObj.extraPrice > 0
                                  ? ` (+$${sizeObj.extraPrice.toFixed(2)})`
                                  : ''}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  {/* Extras Selector */}
                  {activeProduct.extras && activeProduct.extras.length > 0 ? (
                    <View style={styles.optionGroup}>
                      <Text style={styles.optionTitle}>Extras (Optional)</Text>
                      <View style={styles.optionWrap}>
                        {activeProduct.extras.map((extraObj) => {
                          const isChecked = selectedExtras.some(
                            (e) => e.label === extraObj.label
                          );
                          return (
                            <TouchableOpacity
                              key={extraObj.label}
                              style={[
                                styles.optionChip,
                                isChecked && styles.optionChipSelected,
                              ]}
                              onPress={() => toggleExtra(extraObj)}
                            >
                              <Text
                                style={[
                                  styles.optionChipText,
                                  isChecked && styles.optionChipTextSelected,
                                ]}
                              >
                                {extraObj.label}
                                {extraObj.extraPrice > 0
                                  ? ` (+$${extraObj.extraPrice.toFixed(2)})`
                                  : ''}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  {/* Quantity Selector */}
                  <View style={styles.quantityRow}>
                    <Text style={styles.optionTitle}>Quantity</Text>
                    <View style={styles.quantityControls}>
                      <TouchableOpacity
                        style={styles.qtyButton}
                        onPress={() =>
                          setQuantity((prev) => (prev > 1 ? prev - 1 : 1))
                        }
                      >
                        <Text style={styles.qtyButtonText}>-</Text>
                      </TouchableOpacity>
                      <Text style={styles.qtyValue}>{quantity}</Text>
                      <TouchableOpacity
                        style={styles.qtyButton}
                        onPress={() => setQuantity((prev) => prev + 1)}
                      >
                        <Text style={styles.qtyButtonText}>+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Modal Action Buttons */}
                  <TouchableOpacity
                    style={[
                      styles.addCartButton,
                      !activeProduct.inStock && styles.addCartButtonDisabled,
                    ]}
                    disabled={!activeProduct.inStock}
                    onPress={handleAddToCart}
                  >
                    <Text style={styles.addCartButtonText}>
                      {activeProduct.inStock
                        ? `Add to Cart • $${modalTotal.toFixed(2)}`
                        : 'Out of Stock'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.closeModalButton}
                    onPress={closeProductModal}
                  >
                    <Text style={styles.closeModalText}>Cancel</Text>
                  </TouchableOpacity>
                </ScrollView>
              ) : null}
            </View>
          </View>
        </Modal>

        {/* One-Store-Only Rule Confirmation Modal */}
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
                Your cart already contains items from {cart.storeName}. CampusGo
                orders can only include items from one store at a time. Do you
                want to empty your cart and add this item from {store.name}?
              </Text>

              <View style={styles.conflictActions}>
                <TouchableOpacity
                  style={styles.conflictCancelBtn}
                  onPress={() => {
                    setConflictModalVisible(false);
                    setPendingCartItem(null);
                  }}
                >
                  <Text style={styles.conflictCancelText}>Keep Cart</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.conflictConfirmBtn}
                  onPress={handleConfirmEmptyAndAdd}
                >
                  <Text style={styles.conflictConfirmText}>
                    Empty & Add
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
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
  storeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A2E5C',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  storeBannerLogo: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    marginRight: 12,
  },
  storeBannerInfo: {
    flex: 1,
  },
  storeBannerName: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },
  storeBannerMeta: {
    color: '#CBD5E1',
    fontSize: 12,
    marginTop: 2,
  },
  cartBadgeButton: {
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
  tabsWrapper: {
    marginBottom: 10,
  },
  customPrintBanner: {
    backgroundColor: '#E0E7FF',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
    alignItems: 'center',
  },
  customPrintBannerText: {
    color: '#1E3A8A',
    fontSize: 13,
    fontWeight: '600',
  },
  categoryChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
  },
  categoryChipActive: {
    backgroundColor: '#0A2E5C',
    borderColor: '#0A2E5C',
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
  },
  feedbackBanner: {
    backgroundColor: '#DCFCE7',
    color: '#166534',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  listContent: {
    paddingBottom: 24,
  },
  sectionHeader: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginTop: 10,
    marginBottom: 8,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  productCardDisabled: {
    opacity: 0.65,
    backgroundColor: '#F9FAFB',
  },
  productImage: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#EEF2F7',
    marginRight: 12,
  },
  productInfo: {
    flex: 1,
    marginRight: 8,
  },
  productName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 4,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0A2E5C',
    marginBottom: 4,
  },
  tapHint: {
    fontSize: 12,
    color: '#6B7280',
  },
  outOfStockBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  outOfStockText: {
    color: '#991B1B',
    fontSize: 11,
    fontWeight: 'bold',
  },
  quickSelectButton: {
    backgroundColor: '#0A2E5C',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  quickSelectDisabled: {
    backgroundColor: '#E5E7EB',
  },
  quickSelectText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  quickSelectTextDisabled: {
    color: '#6B7280',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalImage: {
    width: 68,
    height: 68,
    borderRadius: 14,
    backgroundColor: '#EEF2F7',
    marginRight: 14,
  },
  modalHeaderText: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
  },
  modalCategory: {
    fontSize: 13,
    color: '#4B5563',
    marginTop: 4,
  },
  modalOutText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: 'bold',
    marginTop: 4,
  },
  optionGroup: {
    marginBottom: 16,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 8,
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F9FAFB',
  },
  optionChipSelected: {
    backgroundColor: '#0A2E5C',
    borderColor: '#0A2E5C',
  },
  optionChipText: {
    fontSize: 13,
    color: '#374151',
    fontWeight: '600',
  },
  optionChipTextSelected: {
    color: '#FFFFFF',
  },
  quantityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 12,
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyButton: {
    width: 36,
    height: 36,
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
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
    marginHorizontal: 16,
  },
  addCartButton: {
    backgroundColor: '#0A2E5C',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  addCartButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  addCartButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  closeModalButton: {
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  closeModalText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '600',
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