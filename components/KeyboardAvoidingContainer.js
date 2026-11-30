import React from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';

/**
 * Wraps screen or modal content so focused TextInputs stay visible above the soft keyboard.
 */
export default function KeyboardAvoidingContainer({
  children,
  hasHeader = true,
  style,
}) {
  const headerHeight = useHeaderHeight();

  return (
    <KeyboardAvoidingView
      style={[styles.container, style]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={hasHeader ? headerHeight : 0}
    >
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
