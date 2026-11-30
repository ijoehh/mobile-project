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

import campusData from '../data/campusData.json';
import KeyboardAvoidingContainer from '../components/KeyboardAvoidingContainer';

const USER_STORAGE_KEY = '@campusgo_user';
const LOCATIONS_STORAGE_KEY = '@campusgo_saved_locations';

export default function ProfileScreen() {
  const [user, setUser] = useState(null);
  const [locations, setLocations] = useState([]);

  // Add-location form
  const [labelInput, setLabelInput] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState(null);
  const [roomInput, setRoomInput] = useState('');
  const [errors, setErrors] = useState({});

  // Load the user and the saved delivery locations on mount
  useEffect(() => {
    async function loadProfile() {
      try {
        const savedUser = await AsyncStorage.getItem(USER_STORAGE_KEY);
        if (savedUser) {
          setUser(JSON.parse(savedUser));
        }

        const savedLocations = await AsyncStorage.getItem(LOCATIONS_STORAGE_KEY);
        if (savedLocations) {
          setLocations(JSON.parse(savedLocations));
        }
      } catch (error) {
        // Keep defaults
      }
    }

    loadProfile();
  }, []);

  async function saveLocations(updated) {
    setLocations(updated);
    try {
      await AsyncStorage.setItem(LOCATIONS_STORAGE_KEY, JSON.stringify(updated));
    } catch (error) {
      // Ignore storage error in UI
    }
  }

  function handleAddLocation() {
    const nextErrors = {};

    if (!labelInput.trim()) {
      nextErrors.label = 'Give this location a name (e.g. My Lab).';
    }
    if (!selectedBuilding) {
      nextErrors.building = 'Please choose a building.';
    }
    if (!roomInput.trim()) {
      nextErrors.room = 'Room number is required.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const newLocation = {
      id: `loc-${Date.now()}`,
      label: labelInput.trim(),
      buildingId: selectedBuilding.id,
      buildingName: selectedBuilding.name,
      room: roomInput.trim(),
    };
    saveLocations([...locations, newLocation]);

    setLabelInput('');
    setSelectedBuilding(null);
    setRoomInput('');
  }

  function handleDeleteLocation(locationId) {
    saveLocations(locations.filter((loc) => loc.id !== locationId));
  }

  function renderBuildingChip({ item }) {
    const isActive = selectedBuilding && selectedBuilding.id === item.id;
    return (
      <TouchableOpacity
        style={[styles.chip, isActive && styles.chipActive]}
        onPress={() => {
          setSelectedBuilding(item);
          setErrors({ ...errors, building: undefined });
        }}
      >
        <Text style={[styles.chipText, isActive && styles.chipTextActive]}>{item.name}</Text>
      </TouchableOpacity>
    );
  }

  function renderLocation({ item }) {
    return (
      <View style={styles.locationRow}>
        <View style={styles.locationInfo}>
          <Text style={styles.locationLabel}>{item.label}</Text>
          <Text style={styles.locationDetail}>
            {item.buildingName}, Room {item.room}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handleDeleteLocation(item.id)}
        >
          <Text style={styles.deleteButtonText}>Delete</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const header = (
    <View>
      {/* Personal information (the password is never shown) */}
      <View style={styles.profileCard}>
        <Text style={styles.sectionTitle}>My Profile</Text>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Name</Text>
          <Text style={styles.infoValue}>{user ? user.fullName : '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Student / Staff ID</Text>
          <Text style={styles.infoValue}>{user ? user.studentId : '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Faculty</Text>
          <Text style={styles.infoValue}>{user ? user.faculty : '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Phone</Text>
          <Text style={styles.infoValue}>{user ? user.phone : '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Email</Text>
          <Text style={styles.infoValue}>{user ? user.email : '-'}</Text>
        </View>
      </View>

      {/* Add a saved delivery location */}
      <View style={styles.profileCard}>
        <Text style={styles.sectionTitle}>Add a Delivery Location</Text>

        <Text style={styles.label}>Name</Text>
        <TextInput
          style={[styles.input, errors.label && styles.inputError]}
          placeholder="e.g. My Lab"
          value={labelInput}
          onChangeText={setLabelInput}
        />
        {errors.label ? <Text style={styles.errorText}>{errors.label}</Text> : null}

        <Text style={styles.label}>Building</Text>
        <FlatList
          data={campusData.buildings}
          extraData={selectedBuilding}
          keyExtractor={(item) => item.id}
          renderItem={renderBuildingChip}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipList}
        />
        {errors.building ? <Text style={styles.errorText}>{errors.building}</Text> : null}

        <Text style={styles.label}>Room Number</Text>
        <TextInput
          style={[styles.input, errors.room && styles.inputError]}
          placeholder="e.g. 204"
          value={roomInput}
          onChangeText={setRoomInput}
        />
        {errors.room ? <Text style={styles.errorText}>{errors.room}</Text> : null}

        <TouchableOpacity style={styles.addButton} onPress={handleAddLocation}>
          <Text style={styles.addButtonText}>Save Location</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.listTitle}>Saved Delivery Locations</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingContainer>
        <FlatList
          data={locations}
          keyExtractor={(item) => item.id}
          renderItem={renderLocation}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No saved locations yet. Add one above (e.g. "My Lab - Building B, Room 204").
            </Text>
          }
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
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 10,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  infoLabel: {
    fontSize: 13,
    color: '#6B7280',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
    flex: 1,
    textAlign: 'right',
    marginLeft: 12,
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
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    marginTop: 4,
  },
  chipList: {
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
  addButton: {
    backgroundColor: '#0A2E5C',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 14,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  listTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 10,
  },
  emptyText: {
    textAlign: 'center',
    color: '#6B7280',
    fontSize: 13,
    marginTop: 8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  locationInfo: {
    flex: 1,
    marginRight: 8,
  },
  locationLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#111827',
  },
  locationDetail: {
    fontSize: 13,
    color: '#4B5563',
    marginTop: 2,
  },
  deleteButton: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  deleteButtonText: {
    color: '#DC2626',
    fontWeight: '600',
    fontSize: 12,
  },
});