import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

// Register screen is no longer needed - using Google OAuth only
export default function Register() {
  const router = useRouter();

  // Redirect to login
  React.useEffect(() => {
    router.replace('/(auth)/login');
  }, []);

  return (
    <View style={styles.container}>
      <Ionicons name="leaf" size={60} color="#2196F3" />
      <Text style={styles.text}>Redirecting to sign in...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  text: {
    marginTop: 20,
    fontSize: 16,
    color: '#666',
  },
});
