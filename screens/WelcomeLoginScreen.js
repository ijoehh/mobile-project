import React, { useState } from 'react';
import {Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import KeyboardAvoidingContainer from '../components/KeyboardAvoidingContainer';

const USER_STORAGE_KEY = '@campusgo_user';

export default function WelcomeLoginScreen({ navigation }) {
  // Toggle between 'login' and 'signup' modes
  const [mode, setMode] = useState('login');

  // Shared fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Sign-up only fields
  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [faculty, setFaculty] = useState('');
  const [phone, setPhone] = useState('');

  // Validation error messages per field + general form error
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');

  function switchMode(nextMode) {
    setMode(nextMode);
    setErrors({});
    setFormError('');
  }

  function validateForm() {
    const nextErrors = {};
    const trimmedEmail = email.trim().toLowerCase();

    // University email must end with @ua.edu.lb
    if (!trimmedEmail) {
      nextErrors.email = 'University email is required.';
    } else if (!trimmedEmail.endsWith('@ua.edu.lb') || trimmedEmail.indexOf('@') <= 0) {
      nextErrors.email = 'Email must be a valid @ua.edu.lb address.';
    }

    // Password must be at least 6 characters
    if (!password) {
      nextErrors.password = 'Password is required.';
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    if (mode === 'signup') {
      if (!fullName.trim()) {
        nextErrors.fullName = 'Full name is required.';
      }

      // Student / Staff ID: 9 digits (e.g. 202200000)
      if (!studentId.trim()) {
        nextErrors.studentId = 'Student/Staff ID is required.';
      } else if (!/^\d{9}$/.test(studentId.trim())) {
        nextErrors.studentId = 'ID must be 9 digits (e.g. 202200000).';
      }

      if (!faculty.trim()) {
        nextErrors.faculty = 'Faculty is required.';
      }

      // Phone number: at least 8 digits
      const digitsOnly = phone.replace(/\s+/g, '');
      if (!digitsOnly) {
        nextErrors.phone = 'Phone number is required.';
      } else if (!/^\d{8,12}$/.test(digitsOnly)) {
        nextErrors.phone = 'Phone number must be 8 to 12 digits.';
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit() {
    setFormError('');
    if (!validateForm()) {
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();

    try {
      if (mode === 'signup') {
        const newUser = {
          fullName: fullName.trim(),
          studentId: studentId.trim(),
          faculty: faculty.trim(),
          phone: phone.trim(),
          email: trimmedEmail,
          password,
        };

        await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(newUser));
        navigation.replace('Home', { user: newUser });
      } else {
        // Login: check if a user was previously saved in AsyncStorage
        const emailPrefix = trimmedEmail.split('@')[0];
        const savedJson = await AsyncStorage.getItem(USER_STORAGE_KEY);
        if (savedJson) {
          const savedUser = JSON.parse(savedJson);
          const matchesAccount =
            savedUser.email === trimmedEmail ||
            savedUser.studentId === emailPrefix;

          if (matchesAccount) {
            if (savedUser.password && savedUser.password !== password) {
              setFormError('Incorrect password for this university account.');
              return;
            }
            navigation.replace('Home', { user: savedUser });
            return;
          }
        }

        // Demo fallback when logging in without prior sign-up
        const isNumericId = /^\d+$/.test(emailPrefix);
        const rawFirst = isNumericId ? 'Student' : emailPrefix.split('.')[0];
        const formattedName =
          rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1);

        const demoUser = {
          fullName: formattedName,
          studentId: isNumericId ? emailPrefix : '202200000',
          faculty: 'Université Antonine',
          phone: '00000000',
          email: trimmedEmail,
        };
        await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(demoUser));
        navigation.replace('Home', { user: demoUser });
      }
    } catch (error) {
      setFormError('Unable to save session. Please try again.');
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingContainer hasHeader={false}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
        {/* App Logo, Name, and Introduction */}
        <View style={styles.header}>
          <Image
            source={require('../assets/icon.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.appName}>CampusGo</Text>
          <Text style={styles.subtitle}>
            Université Antonine Campus Delivery — order food, stationery, and
            printing directly to your classroom between breaks.
          </Text>
        </View>

        {/* Login / Sign Up Card */}
        <View style={styles.card}>
          {/* Mode Switcher */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabButton, mode === 'login' && styles.tabButtonActive]}
              onPress={() => switchMode('login')}
            >
              <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>
                Login
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabButton, mode === 'signup' && styles.tabButtonActive]}
              onPress={() => switchMode('signup')}
            >
              <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>
                Sign Up
              </Text>
            </TouchableOpacity>
          </View>

          {formError ? <Text style={styles.formError}>{formError}</Text> : null}

          {mode === 'signup' && (
            <>
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                style={[styles.input, errors.fullName && styles.inputError]}
                placeholder="e.g. John Doe"
                value={fullName}
                onChangeText={setFullName}
              />
              {errors.fullName ? (
                <Text style={styles.errorText}>{errors.fullName}</Text>
              ) : null}

              <Text style={styles.label}>Student / Staff ID</Text>
              <TextInput
                style={[styles.input, errors.studentId && styles.inputError]}
                placeholder="e.g. 202200000"
                keyboardType="numeric"
                value={studentId}
                onChangeText={setStudentId}
              />
              {errors.studentId ? (
                <Text style={styles.errorText}>{errors.studentId}</Text>
              ) : null}

              <Text style={styles.label}>Faculty</Text>
              <TextInput
                style={[styles.input, errors.faculty && styles.inputError]}
                placeholder="e.g. Faculty of Engineering"
                value={faculty}
                onChangeText={setFaculty}
              />
              {errors.faculty ? (
                <Text style={styles.errorText}>{errors.faculty}</Text>
              ) : null}

              <Text style={styles.label}>Phone Number</Text>
              <TextInput
                style={[styles.input, errors.phone && styles.inputError]}
                placeholder="e.g. 70123456"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
              />
              {errors.phone ? (
                <Text style={styles.errorText}>{errors.phone}</Text>
              ) : null}
            </>
          )}

          <Text style={styles.label}>University Email</Text>
          <TextInput
            style={[styles.input, errors.email && styles.inputError]}
            placeholder="name@ua.edu.lb"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          {errors.email ? (
            <Text style={styles.errorText}>{errors.email}</Text>
          ) : null}

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={[styles.input, errors.password && styles.inputError]}
            placeholder="At least 6 characters"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          {errors.password ? (
            <Text style={styles.errorText}>{errors.password}</Text>
          ) : null}

          <TouchableOpacity style={styles.submitButton} onPress={handleSubmit}>
            <Text style={styles.submitButtonText}>
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      </KeyboardAvoidingContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F6FA',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 20,
    marginBottom: 12,
  },
  appName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0A2E5C',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#EEF2F7',
    borderRadius: 10,
    padding: 4,
    marginBottom: 16,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabButtonActive: {
    backgroundColor: '#0A2E5C',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#4B5563',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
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
  formError: {
    color: '#DC2626',
    backgroundColor: '#FEE2E2',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    marginBottom: 8,
    textAlign: 'center',
  },
  submitButton: {
    backgroundColor: '#0A2E5C',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
