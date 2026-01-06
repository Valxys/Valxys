import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';

WebBrowser.maybeCompleteAuthSession();

export default function Login() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      // Open Emergent OAuth flow
      const authUrl = 'https://demobackend.emergentagent.com/auth/v1/env/oauth?provider=google';
      const result = await WebBrowser.openAuthSessionAsync(authUrl, 'exp://localhost:3000');

      if (result.type === 'success' && result.url) {
        // Extract session_id from callback URL
        const url = new URL(result.url);
        const sessionId = url.searchParams.get('session_id');

        if (sessionId) {
          // Exchange session_id for user data
          const response = await axios.post(`${API_URL}/auth/session`, {
            session_id: sessionId,
          });

          const userData = response.data;
          
          // Save user data and session token
          await AsyncStorage.setItem('user', JSON.stringify(userData));
          await AsyncStorage.setItem('session_token', userData.session_token);

          router.replace('/(tabs)/home');
        } else {
          Alert.alert('Error', 'Authentication failed');
        }
      }
    } catch (error: any) {
      console.error('Google sign-in error:', error);
      Alert.alert('Error', error.response?.data?.detail || 'Failed to sign in with Google');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Leaf Logo */}
        <View style={styles.logoContainer}>
          <View style={styles.leafCircle}>
            <Ionicons name="leaf" size={80} color="#2196F3" />
          </View>
        </View>

        {/* App Title */}
        <Text style={styles.title}>Lyfe</Text>
        <Text style={styles.subtitle}>Calorie Counter</Text>
        <Text style={styles.tagline}>Your personal health companion</Text>

        {/* Google Sign In Button */}
        <TouchableOpacity
          style={styles.googleButton}
          onPress={handleGoogleSignIn}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <View style={styles.googleIconContainer}>
                <Ionicons name="logo-google" size={24} color="#fff" />
              </View>
              <Text style={styles.googleButtonText}>Continue with Google</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Features Preview */}
        <View style={styles.featuresContainer}>
          <View style={styles.featureItem}>
            <Ionicons name="nutrition" size={20} color="#2196F3" />
            <Text style={styles.featureText}>Track calories & macros</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="barbell" size={20} color="#2196F3" />
            <Text style={styles.featureText}>Log exercises</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="trending-up" size={20} color="#2196F3" />
            <Text style={styles.featureText}>Track your progress</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="chatbubbles" size={20} color="#2196F3" />
            <Text style={styles.featureText}>AI diet coach (Premium)</Text>
          </View>
        </View>

        <Text style={styles.disclaimer}>
          By continuing, you agree to our Terms of Service and Privacy Policy
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  logoContainer: {
    marginBottom: 30,
  },
  leafCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#2196F3',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  title: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#2196F3',
    marginBottom: 5,
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  tagline: {
    fontSize: 14,
    color: '#666',
    marginBottom: 40,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2196F3',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    width: '100%',
    maxWidth: 320,
    shadowColor: '#2196F3',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    marginBottom: 40,
  },
  googleIconContainer: {
    marginRight: 12,
  },
  googleButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  featuresContainer: {
    width: '100%',
    maxWidth: 320,
    marginBottom: 30,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  featureText: {
    marginLeft: 12,
    fontSize: 14,
    color: '#666',
  },
  disclaimer: {
    fontSize: 11,
    color: '#999',
    textAlign: 'center',
    paddingHorizontal: 40,
  },
});
