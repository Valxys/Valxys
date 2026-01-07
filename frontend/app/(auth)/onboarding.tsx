import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  Animated,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width, height } = Dimensions.get('window');

const onboardingData = [
  {
    id: 1,
    icon: 'restaurant',
    title: 'Track Your Nutrition',
    description: 'Log meals, scan barcodes, and monitor your daily calorie intake with ease',
    color: '#2196F3',
  },
  {
    id: 2,
    icon: 'fitness',
    title: 'Log Your Workouts',
    description: 'Track exercises, burn calories, and achieve your fitness goals faster',
    color: '#00BCD4',
  },
  {
    id: 3,
    icon: 'chatbubbles',
    title: 'AI Diet Coach',
    description: 'Get personalized nutrition advice from your AI-powered diet assistant',
    color: '#4CAF50',
  },
  {
    id: 4,
    icon: 'trending-up',
    title: 'Track Your Progress',
    description: 'Visualize your journey with detailed insights, charts, and analytics',
    color: '#9C27B0',
  },
];

export default function Onboarding() {
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);
  const scrollX = useRef(new Animated.Value(0)).current;
  const flatListRef = useRef(null);

  const handleNext = () => {
    if (currentIndex < onboardingData.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      // Mark onboarding as seen
      AsyncStorage.setItem('has_seen_onboarding', 'true');
      router.replace('/(auth)/login');
    }
  };

  const handleSkip = () => {
    // Mark onboarding as seen
    AsyncStorage.setItem('has_seen_onboarding', 'true');
    router.replace('/(auth)/login');
  };

  const handlePreviewApp = async () => {
    // Set guest mode and navigate to main app for preview
    await AsyncStorage.setItem('guest_mode', 'true');
    await AsyncStorage.setItem('has_seen_onboarding', 'true');
    // Create a temporary guest user for preview
    const guestUser = {
      user_id: 'guest_user',
      id: 'guest_user',
      email: '',
      name: 'Guest User',
      subscription_type: 'free',
      is_guest: true,
    };
    await AsyncStorage.setItem('user', JSON.stringify(guestUser));
    router.replace('/(tabs)/home');
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#1976D2', '#2196F3', '#64B5F6']}
        style={styles.gradient}
      >
        {/* Skip Button */}
        <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>

        {/* Content */}
        <View style={styles.content}>
          {/* Leaf Logo */}
          <View style={styles.logoContainer}>
            <View style={styles.leafCircle}>
              <Ionicons name="leaf" size={80} color="#fff" />
            </View>
            <Text style={styles.brandTitle}>Lyfe</Text>
          </View>

          {/* Current Slide */}
          <View style={styles.slideContainer}>
            <View style={styles.iconCircle}>
              <Ionicons 
                name={onboardingData[currentIndex].icon} 
                size={60} 
                color={onboardingData[currentIndex].color} 
              />
            </View>
            <Text style={styles.title}>{onboardingData[currentIndex].title}</Text>
            <Text style={styles.description}>{onboardingData[currentIndex].description}</Text>
          </View>

          {/* Pagination Dots */}
          <View style={styles.pagination}>
            {onboardingData.map((_, index) => (
              <View
                key={index}
                style={[
                  styles.dot,
                  index === currentIndex ? styles.activeDot : styles.inactiveDot,
                ]}
              />
            ))}
          </View>

          {/* Buttons */}
          <View style={styles.buttonsContainer}>
            {/* Next Button */}
            <TouchableOpacity style={styles.nextButton} onPress={handleNext}>
              <Text style={styles.nextButtonText}>
                {currentIndex === onboardingData.length - 1 ? 'Get Started' : 'Next'}
              </Text>
              <Ionicons name="arrow-forward" size={20} color="#fff" style={styles.arrow} />
            </TouchableOpacity>

            {/* Preview App Button */}
            <TouchableOpacity style={styles.previewButton} onPress={handlePreviewApp}>
              <Ionicons name="eye-outline" size={20} color="#2196F3" />
              <Text style={styles.previewButtonText}>Preview App First</Text>
            </TouchableOpacity>
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
  },
  skipButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  skipText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  content: {
    flex: 1,
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 30,
  },
  logoContainer: {
    alignItems: 'center',
    marginTop: 20,
  },
  leafCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  brandTitle: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#fff',
    letterSpacing: 3,
  },
  slideContainer: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  iconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 15,
    textAlign: 'center',
  },
  description: {
    fontSize: 16,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 24,
    opacity: 0.9,
    paddingHorizontal: 20,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 20,
  },
  dot: {
    height: 10,
    borderRadius: 5,
    marginHorizontal: 5,
  },
  activeDot: {
    width: 30,
    backgroundColor: '#fff',
  },
  inactiveDot: {
    width: 10,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 40,
    paddingVertical: 16,
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  nextButtonText: {
    color: '#2196F3',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 10,
  },
  arrow: {
    color: '#2196F3',
  },
  buttonsContainer: {
    alignItems: 'center',
    gap: 15,
  },
  previewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 25,
    paddingVertical: 12,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: '#fff',
    gap: 8,
  },
  previewButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});
