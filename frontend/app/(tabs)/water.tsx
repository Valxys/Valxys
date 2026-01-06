import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';

export default function Water() {
  const [user, setUser] = useState<any>(null);
  const [waterData, setWaterData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [animatedValue] = useState(new Animated.Value(0));

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      if (userData) {
        const parsedUser = JSON.parse(userData);
        setUser(parsedUser);
        loadWaterData(parsedUser.user_id || parsedUser.id);
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const loadWaterData = async (userId: string) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      const response = await axios.get(`${API_URL}/water-logs/${userId}/today`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setWaterData(response.data);
      
      // Animate progress
      Animated.timing(animatedValue, {
        toValue: response.data.progress || 0,
        duration: 1000,
        useNativeDriver: false,
      }).start();
    } catch (error) {
      console.error('Error loading water data:', error);
    }
  };

  const addWater = async (glasses: number = 1) => {
    if (!user || loading) return;

    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('session_token');
      await axios.post(
        `${API_URL}/water-logs`,
        { user_id: user.user_id || user.id, glasses },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      loadWaterData(user.user_id || user.id);
    } catch (error) {
      console.error('Error adding water:', error);
    } finally {
      setLoading(false);
    }
  };

  const progressWidth = animatedValue.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <LinearGradient colors={['#03A9F4', '#2196F3', '#1976D2']} style={styles.gradient}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* Header */}
          <View style={styles.header}>
            <Ionicons name="water" size={40} color="#fff" />
            <Text style={styles.title}>Water Tracker</Text>
            <Text style={styles.subtitle}>Stay hydrated, stay healthy</Text>
          </View>

          {/* Water Bottle Visualization */}
          <View style={styles.bottleContainer}>
            <View style={styles.bottle}>
              <Animated.View style={[styles.waterFill, { height: progressWidth }]} />
              <View style={styles.bottleContent}>
                <Text style={styles.glassCount}>
                  {waterData?.total_glasses || 0}
                </Text>
                <Text style={styles.glassLabel}>/ 8 glasses</Text>
              </View>
            </View>
          </View>

          {/* Progress Text */}
          <View style={styles.progressTextContainer}>
            <Text style={styles.progressText}>
              {waterData?.progress?.toFixed(0) || 0}% of daily goal
            </Text>
            <Text style={styles.progressSubtext}>
              {8 - (waterData?.total_glasses || 0)} glasses remaining
            </Text>
          </View>

          {/* Quick Add Buttons */}
          <View style={styles.quickAddContainer}>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => addWater(1)}
              disabled={loading}
            >
              <Ionicons name="add" size={24} color="#2196F3" />
              <Text style={styles.addButtonText}>1 Glass</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.addButton}
              onPress={() => addWater(2)}
              disabled={loading}
            >
              <Ionicons name="add" size={24} color="#2196F3" />
              <Text style={styles.addButtonText}>2 Glasses</Text>
            </TouchableOpacity>
          </View>

          {/* Benefits Card */}
          <View style={styles.benefitsCard}>
            <Text style={styles.benefitsTitle}>💧 Hydration Benefits</Text>
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
              <Text style={styles.benefitText}>Boosts energy & brain function</Text>
            </View>
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
              <Text style={styles.benefitText}>Aids in weight loss</Text>
            </View>
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
              <Text style={styles.benefitText}>Improves skin health</Text>
            </View>
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
              <Text style={styles.benefitText}>Flushes out toxins</Text>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    alignItems: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
    marginTop: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 10,
  },
  subtitle: {
    fontSize: 16,
    color: '#fff',
    opacity: 0.9,
    marginTop: 5,
  },
  bottleContainer: {
    alignItems: 'center',
    marginBottom: 30,
  },
  bottle: {
    width: 120,
    height: 200,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 20,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#fff',
  },
  waterFill: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#64B5F6',
  },
  bottleContent: {
    zIndex: 1,
    alignItems: 'center',
    paddingVertical: 20,
  },
  glassCount: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#fff',
  },
  glassLabel: {
    fontSize: 16,
    color: '#fff',
    opacity: 0.9,
  },
  progressTextContainer: {
    alignItems: 'center',
    marginBottom: 30,
  },
  progressText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 5,
  },
  progressSubtext: {
    fontSize: 16,
    color: '#fff',
    opacity: 0.8,
  },
  quickAddContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 30,
  },
  addButton: {
    backgroundColor: '#fff',
    paddingVertical: 20,
    paddingHorizontal: 30,
    borderRadius: 16,
    alignItems: 'center',
    width: '45%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  addButtonText: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 8,
  },
  benefitsCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  benefitsTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2196F3',
    marginBottom: 15,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  benefitText: {
    marginLeft: 10,
    fontSize: 15,
    color: '#333',
  },
});
