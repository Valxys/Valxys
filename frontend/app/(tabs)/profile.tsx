import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Linking as RNLinking,
  Switch,
  TextInput,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { subscriptionAPI } from '../../utils/api';
import Modal from 'react-native-modal';
import axios from 'axios';
import * as ImagePicker from 'expo-image-picker';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';
const SUPPORT_EMAIL = 'lyfecalorie@gmail.com';

// Theme options
const THEMES = [
  { id: 'blue', name: 'Ocean Blue', primary: '#2196F3', secondary: '#64B5F6', accent: '#1976D2' },
  { id: 'green', name: 'Forest Green', primary: '#4CAF50', secondary: '#81C784', accent: '#388E3C' },
  { id: 'purple', name: 'Royal Purple', primary: '#9C27B0', secondary: '#BA68C8', accent: '#7B1FA2' },
  { id: 'orange', name: 'Sunset Orange', primary: '#FF9800', secondary: '#FFB74D', accent: '#F57C00' },
  { id: 'red', name: 'Ruby Red', primary: '#F44336', secondary: '#E57373', accent: '#D32F2F' },
  { id: 'teal', name: 'Teal Wave', primary: '#009688', secondary: '#4DB6AC', accent: '#00796B' },
  { id: 'pink', name: 'Rose Pink', primary: '#E91E63', secondary: '#F06292', accent: '#C2185B' },
  { id: 'dark', name: 'Dark Mode', primary: '#37474F', secondary: '#546E7A', accent: '#263238' },
];

// Language options
const LANGUAGES = [
  { id: 'en', name: 'English', flag: '🇺🇸' },
  { id: 'es', name: 'Español', flag: '🇪🇸' },
  { id: 'fr', name: 'Français', flag: '🇫🇷' },
  { id: 'de', name: 'Deutsch', flag: '🇩🇪' },
  { id: 'pt', name: 'Português', flag: '🇧🇷' },
  { id: 'zh', name: '中文', flag: '🇨🇳' },
  { id: 'ja', name: '日本語', flag: '🇯🇵' },
  { id: 'ko', name: '한국어', flag: '🇰🇷' },
];

export default function Profile() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [profilePicture, setProfilePicture] = useState<string | null>(null);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [showGoalsModal, setShowGoalsModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // Settings state
  const [notifications, setNotifications] = useState({
    mealReminders: true,
    waterReminders: true,
    workoutReminders: false,
    weeklyReport: true,
    achievements: true,
  });
  
  const [goals, setGoals] = useState({
    dailyCalories: 2000,
    dailyWater: 2000,
    targetWeight: 70,
    weeklyWorkouts: 3,
  });
  
  const [selectedTheme, setSelectedTheme] = useState('blue');
  const [selectedLanguage, setSelectedLanguage] = useState('en');

  useEffect(() => {
    loadUser();
    loadSettings();
  }, []);

  const loadUser = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      const guestMode = await AsyncStorage.getItem('guest_mode');
      if (userData) {
        const parsedUser = JSON.parse(userData);
        setUser(parsedUser);
        setIsGuest(parsedUser.is_guest === true || guestMode === 'true');
        // Load profile picture if exists
        if (parsedUser.picture) {
          setProfilePicture(parsedUser.picture);
        }
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const loadSettings = async () => {
    try {
      const savedNotifications = await AsyncStorage.getItem('notification_settings');
      const savedGoals = await AsyncStorage.getItem('goals_settings');
      const savedTheme = await AsyncStorage.getItem('theme_settings');
      const savedLanguage = await AsyncStorage.getItem('language_settings');
      
      if (savedNotifications) setNotifications(JSON.parse(savedNotifications));
      if (savedGoals) setGoals(JSON.parse(savedGoals));
      if (savedTheme) setSelectedTheme(savedTheme);
      if (savedLanguage) setSelectedLanguage(savedLanguage);
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  };

  const saveNotifications = async (newNotifications: typeof notifications) => {
    setNotifications(newNotifications);
    await AsyncStorage.setItem('notification_settings', JSON.stringify(newNotifications));
  };

  const saveGoals = async (newGoals: typeof goals) => {
    setGoals(newGoals);
    await AsyncStorage.setItem('goals_settings', JSON.stringify(newGoals));
    Alert.alert('Success', 'Goals saved successfully!');
  };

  const saveTheme = async (themeId: string) => {
    setSelectedTheme(themeId);
    await AsyncStorage.setItem('theme_settings', themeId);
    Alert.alert('Theme Changed', 'Your theme preference has been saved. Some changes may require app restart.');
  };

  const saveLanguage = async (langId: string) => {
    setSelectedLanguage(langId);
    await AsyncStorage.setItem('language_settings', langId);
    Alert.alert('Language Changed', 'Your language preference has been saved. Full translation support coming soon!');
  };

  const getAuthToken = async () => {
    return await AsyncStorage.getItem('session_token');
  };

  const handleChangeProfilePicture = async () => {
    if (isGuest) {
      promptSignUp();
      return;
    }

    Alert.alert(
      'Change Profile Picture',
      'Choose an option',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Take Photo', onPress: takePhoto },
        { text: 'Choose from Library', onPress: pickImage },
      ]
    );
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Camera access is needed to take photos');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      await uploadProfilePicture(result.assets[0].base64);
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Photo library access is needed');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      await uploadProfilePicture(result.assets[0].base64);
    }
  };

  const uploadProfilePicture = async (base64: string) => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      const userId = user.user_id || user.id;
      const pictureData = `data:image/jpeg;base64,${base64}`;
      
      await axios.post(`${API_URL}/profile/picture`, {
        user_id: userId,
        picture_base64: pictureData,
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setProfilePicture(pictureData);
      
      // Update stored user
      const updatedUser = { ...user, picture: pictureData };
      setUser(updatedUser);
      await AsyncStorage.setItem('user', JSON.stringify(updatedUser));
      
      Alert.alert('Success', 'Profile picture updated!');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update profile picture');
    } finally {
      setLoading(false);
    }
  };

  const promptSignUp = () => {
    Alert.alert(
      'Sign Up Required',
      'Create a free account to access this feature.',
      [
        { text: 'Later', style: 'cancel' },
        { 
          text: 'Sign Up', 
          onPress: async () => {
            await AsyncStorage.removeItem('guest_mode');
            await AsyncStorage.removeItem('user');
            router.replace('/(auth)/register');
          }
        }
      ]
    );
  };

  const handleLogout = async () => {
    if (isGuest) {
      // Guest mode - offer to sign up or exit
      Alert.alert(
        'Exit Guest Mode',
        'Would you like to create an account to save your data, or exit to login?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Sign Up',
            onPress: async () => {
              await AsyncStorage.removeItem('user');
              await AsyncStorage.removeItem('session_token');
              await AsyncStorage.removeItem('guest_mode');
              router.replace('/(auth)/register');
            },
          },
          {
            text: 'Exit',
            style: 'destructive',
            onPress: async () => {
              await AsyncStorage.removeItem('user');
              await AsyncStorage.removeItem('session_token');
              await AsyncStorage.removeItem('guest_mode');
              router.replace('/(auth)/login');
            },
          },
        ]
      );
    } else {
      // Regular user logout
      Alert.alert('Logout', 'Are you sure you want to logout?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await AsyncStorage.removeItem('user');
            await AsyncStorage.removeItem('session_token');
            await AsyncStorage.removeItem('guest_mode');
            router.replace('/(auth)/login');
          },
        },
      ]);
    }
  };

  const handleCancelMembership = async () => {
    if (isGuest) {
      promptSignUp();
      return;
    }

    if (user?.subscription_type === 'free' || !user?.subscription_type) {
      Alert.alert('Info', 'You don\'t have an active subscription to cancel.');
      return;
    }

    Alert.alert(
      'Cancel Membership',
      'Are you sure you want to cancel your premium membership? You will lose access to premium features at the end of your billing period.',
      [
        { text: 'Keep Subscription', style: 'cancel' },
        {
          text: 'Cancel Membership',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            try {
              const token = await getAuthToken();
              if (!token) {
                Alert.alert('Error', 'Session expired. Please login again.');
                router.replace('/(auth)/login');
                return;
              }
              
              await axios.post(`${API_URL}/subscription/cancel`, {}, {
                headers: { Authorization: `Bearer ${token}` }
              });
              
              const updatedUser = { ...user, subscription_type: 'free' };
              setUser(updatedUser);
              await AsyncStorage.setItem('user', JSON.stringify(updatedUser));
              
              Alert.alert('Success', 'Your subscription has been cancelled successfully.');
            } catch (error: any) {
              console.error('Cancel subscription error:', error);
              Alert.alert('Error', error.response?.data?.detail || 'Failed to cancel subscription. Please try again.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = async () => {
    if (isGuest) {
      // For guests, just clear local data and go to login
      Alert.alert(
        'Leave Guest Mode',
        'Do you want to exit guest mode and return to the login screen?',
        [
          { text: 'Stay', style: 'cancel' },
          {
            text: 'Exit',
            onPress: async () => {
              await AsyncStorage.clear();
              router.replace('/(auth)/login');
            },
          },
        ]
      );
      return;
    }

    Alert.alert(
      'Delete Account',
      'Are you absolutely sure you want to delete your account? This action is PERMANENT and cannot be undone. All your data including food logs, exercise history, and settings will be deleted forever.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Forever',
          style: 'destructive',
          onPress: async () => {
            // Second confirmation for safety
            Alert.alert(
              'Final Confirmation',
              'This is your last chance. Tap "Confirm Delete" to permanently delete your account and all data.',
              [
                { text: 'Keep Account', style: 'cancel' },
                {
                  text: 'Confirm Delete',
                  style: 'destructive',
                  onPress: async () => {
                    setLoading(true);
                    try {
                      const token = await getAuthToken();
                      if (!token) {
                        Alert.alert('Error', 'Session expired. Please login again.');
                        router.replace('/(auth)/login');
                        return;
                      }
                      
                      await axios.delete(`${API_URL}/account/delete`, {
                        headers: { Authorization: `Bearer ${token}` }
                      });
                      
                      await AsyncStorage.clear();
                      Alert.alert('Account Deleted', 'Your account and all data have been permanently deleted.', [
                        { text: 'OK', onPress: () => router.replace('/(auth)/login') }
                      ]);
                    } catch (error: any) {
                      console.error('Delete account error:', error);
                      Alert.alert('Error', error.response?.data?.detail || 'Failed to delete account. Please try again.');
                    } finally {
                      setLoading(false);
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const handleEmailSupport = () => {
    RNLinking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Lyfe%20App%20Support%20Request`);
  };

  const handleSubscribe = async (type: string) => {
    if (!user) return;

    try {
      await subscriptionAPI.updateSubscription(user.id, type);
      const updatedUser = { ...user, subscription_type: type };
      setUser(updatedUser);
      await AsyncStorage.setItem('user', JSON.stringify(updatedUser));
      setShowSubscriptionModal(false);

      let message = '';
      if (type === 'trial') {
        message = 'Your 7-day free trial has started!';
      } else if (type === 'monthly') {
        message = 'Successfully subscribed to Monthly Plan!';
      } else if (type === 'yearly') {
        message = 'Successfully subscribed to Yearly Plan! You save $40!';
      }

      Alert.alert('Success', message);
    } catch (error) {
      Alert.alert('Error', 'Failed to update subscription');
    }
  };

  const getSubscriptionStatus = () => {
    if (!user) return 'Free';

    switch (user.subscription_type) {
      case 'trial':
        return 'Free Trial (7 days)';
      case 'monthly':
        return 'Premium Monthly';
      case 'yearly':
        return 'Premium Yearly';
      default:
        return 'Free';
    }
  };

  const getSubscriptionColor = () => {
    if (!user) return '#999';

    switch (user.subscription_type) {
      case 'trial':
        return '#FF9800';
      case 'monthly':
      case 'yearly':
        return '#2196F3';
      default:
        return '#999';
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView>
        {/* Guest Banner */}
        {isGuest && (
          <TouchableOpacity style={styles.guestBanner} onPress={promptSignUp}>
            <Ionicons name="person-add" size={20} color="#fff" />
            <Text style={styles.guestBannerText}>Create an account to save your data</Text>
            <View style={styles.signUpBadge}>
              <Text style={styles.signUpBadgeText}>Sign Up</Text>
            </View>
          </TouchableOpacity>
        )}

        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.avatarContainer}
            onPress={handleChangeProfilePicture}
            disabled={loading}
            activeOpacity={0.7}
          >
            {profilePicture ? (
              <Image source={{ uri: profilePicture }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Ionicons name="person" size={50} color="#fff" />
              </View>
            )}
            <View style={styles.cameraIconOverlay}>
              {loading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="camera" size={16} color="#fff" />
              )}
            </View>
          </TouchableOpacity>
          <Text style={styles.name}>{isGuest ? 'Guest User' : (user?.name || 'User')}</Text>
          <Text style={styles.email}>{isGuest ? 'Not signed in' : (user?.email || '')}</Text>
          {!isGuest && (
            <TouchableOpacity 
              style={styles.editPhotoButton}
              onPress={handleChangeProfilePicture}
            >
              <Ionicons name="camera-outline" size={16} color="#fff" />
              <Text style={styles.editPhotoText}>Change Photo</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.subscriptionCard}>
            <View style={styles.subscriptionHeader}>
              <Ionicons name="diamond" size={24} color={getSubscriptionColor()} />
              <Text style={styles.subscriptionTitle}>Subscription</Text>
            </View>
            <Text style={[styles.subscriptionStatus, { color: getSubscriptionColor() }]}>
              {isGuest ? 'Guest Mode' : getSubscriptionStatus()}
            </Text>

            {!isGuest && (user?.subscription_type === 'free' || !user?.subscription_type) && (
              <TouchableOpacity
                style={styles.upgradeButton}
                onPress={() => setShowSubscriptionModal(true)}
              >
                <Text style={styles.upgradeButtonText}>Upgrade Now</Text>
              </TouchableOpacity>
            )}

            {user?.subscription_type === 'trial' && (
              <TouchableOpacity
                style={styles.upgradeButton}
                onPress={() => setShowSubscriptionModal(true)}
              >
                <Text style={styles.upgradeButtonText}>Upgrade to Premium</Text>
              </TouchableOpacity>
            )}

            {(user?.subscription_type === 'monthly' || user?.subscription_type === 'yearly') && (
              <View style={styles.premiumBadge}>
                <Ionicons name="checkmark-circle" size={20} color="#2196F3" />
                <Text style={styles.premiumText}>No Ads - Premium Member</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <TouchableOpacity style={styles.menuItem} onPress={() => setShowSettingsModal(true)}>
            <Ionicons name="settings-outline" size={24} color="#666" />
            <Text style={styles.menuText}>Settings</Text>
            <Ionicons name="chevron-forward" size={24} color="#ccc" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={() => setShowHelpModal(true)}>
            <Ionicons name="help-circle-outline" size={24} color="#666" />
            <Text style={styles.menuText}>Help & Support</Text>
            <Ionicons name="chevron-forward" size={24} color="#ccc" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={() => setShowTermsModal(true)}>
            <Ionicons name="document-text-outline" size={24} color="#666" />
            <Text style={styles.menuText}>Terms & Privacy</Text>
            <Ionicons name="chevron-forward" size={24} color="#ccc" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={handleLogout}>
            <Ionicons name={isGuest ? "exit-outline" : "log-out-outline"} size={24} color={isGuest ? "#FF9800" : "#f44336"} />
            <Text style={[styles.menuText, { color: isGuest ? "#FF9800" : "#f44336" }]}>
              {isGuest ? "Exit Guest Mode" : "Logout"}
            </Text>
            <Ionicons name="chevron-forward" size={24} color="#ccc" />
          </TouchableOpacity>
        </View>

        {/* Danger Zone */}
        <View style={[styles.section, styles.dangerSection]}>
          <Text style={styles.sectionTitle}>Account Management</Text>
          
          {!isGuest && (user?.subscription_type === 'monthly' || user?.subscription_type === 'yearly' || user?.subscription_type === 'trial') && (
            <TouchableOpacity 
              style={[styles.menuItem, styles.dangerItem]} 
              onPress={handleCancelMembership}
              disabled={loading}
            >
              <Ionicons name="card-outline" size={24} color="#FF9800" />
              <Text style={[styles.menuText, { color: '#FF9800' }]}>Cancel Membership</Text>
              {loading ? <ActivityIndicator color="#FF9800" /> : <Ionicons name="chevron-forward" size={24} color="#FF9800" />}
            </TouchableOpacity>
          )}

          <TouchableOpacity 
            style={[styles.menuItem, styles.dangerItem]} 
            onPress={handleDeleteAccount}
            disabled={loading}
          >
            <Ionicons name={isGuest ? "exit-outline" : "trash-outline"} size={24} color="#f44336" />
            <Text style={[styles.menuText, { color: '#f44336' }]}>
              {isGuest ? 'Exit Guest Mode' : 'Delete Account'}
            </Text>
            {loading ? <ActivityIndicator color="#f44336" /> : <Ionicons name="chevron-forward" size={24} color="#f44336" />}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Settings Modal */}
      <Modal
        isVisible={showSettingsModal}
        onBackdropPress={() => setShowSettingsModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Settings</Text>
          
          <TouchableOpacity style={styles.settingsItem} onPress={() => { setShowSettingsModal(false); setShowNotificationsModal(true); }}>
            <Ionicons name="notifications-outline" size={24} color="#666" />
            <Text style={styles.settingsText}>Notification Preferences</Text>
            <Ionicons name="chevron-forward" size={20} color="#ccc" />
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.settingsItem} onPress={() => { setShowSettingsModal(false); setShowGoalsModal(true); }}>
            <Ionicons name="flag-outline" size={24} color="#666" />
            <Text style={styles.settingsText}>Goals & Targets</Text>
            <Ionicons name="chevron-forward" size={20} color="#ccc" />
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.settingsItem} onPress={() => { setShowSettingsModal(false); setShowThemeModal(true); }}>
            <Ionicons name="color-palette-outline" size={24} color="#666" />
            <Text style={styles.settingsText}>Theme</Text>
            <View style={[styles.themePreview, { backgroundColor: THEMES.find(t => t.id === selectedTheme)?.primary || '#2196F3' }]} />
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.settingsItem} onPress={() => { setShowSettingsModal(false); setShowLanguageModal(true); }}>
            <Ionicons name="language-outline" size={24} color="#666" />
            <Text style={styles.settingsText}>Language</Text>
            <Text style={styles.languagePreview}>{LANGUAGES.find(l => l.id === selectedLanguage)?.flag}</Text>
          </TouchableOpacity>

          <View style={styles.settingsDivider} />
          
          {(user?.subscription_type === 'monthly' || user?.subscription_type === 'yearly' || user?.subscription_type === 'trial') && (
            <TouchableOpacity 
              style={[styles.settingsItem, { borderColor: '#FF9800' }]} 
              onPress={() => { setShowSettingsModal(false); handleCancelMembership(); }}
            >
              <Ionicons name="card-outline" size={24} color="#FF9800" />
              <Text style={[styles.settingsText, { color: '#FF9800' }]}>Cancel Membership</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity 
            style={[styles.settingsItem, { borderColor: '#f44336' }]} 
            onPress={() => { setShowSettingsModal(false); handleDeleteAccount(); }}
          >
            <Ionicons name="trash-outline" size={24} color="#f44336" />
            <Text style={[styles.settingsText, { color: '#f44336' }]}>Delete Account</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => setShowSettingsModal(false)}
          >
            <Text style={styles.closeButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Subscription Modal */}
      <Modal
        isVisible={showSubscriptionModal}
        onBackdropPress={() => setShowSubscriptionModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Choose Your Plan</Text>

          {(user?.subscription_type === 'free' || !user?.subscription_type) && (
            <TouchableOpacity
              style={styles.planCard}
              onPress={() => handleSubscribe('trial')}
            >
              <View style={styles.planHeader}>
                <Text style={styles.planName}>7-Day Free Trial</Text>
                <Ionicons name="gift" size={24} color="#FF9800" />
              </View>
              <Text style={styles.planPrice}>FREE</Text>
              <Text style={styles.planFeature}>• All features included</Text>
              <Text style={styles.planFeature}>• Ads every 5 minutes</Text>
              <Text style={styles.planFeature}>• Cancel anytime</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.planCard}
            onPress={() => handleSubscribe('monthly')}
          >
            <View style={styles.trialBadge}>
              <Ionicons name="gift" size={14} color="#fff" />
              <Text style={styles.trialText}>7-Day Free Trial</Text>
            </View>
            <View style={styles.planHeader}>
              <Text style={styles.planName}>Monthly Plan</Text>
              <Ionicons name="calendar" size={24} color="#2196F3" />
            </View>
            <Text style={styles.planPrice}>$9.99/month</Text>
            <Text style={styles.planFeature}>✓ Unlimited AI meal scans</Text>
            <Text style={styles.planFeature}>✓ Unlimited AI chat queries</Text>
            <Text style={styles.planFeature}>✓ Personalized meal plans</Text>
            <Text style={styles.planFeature}>✓ Ad-free experience</Text>
            <Text style={styles.planFeature}>✓ Cancel anytime</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.planCard, styles.popularPlan]}
            onPress={() => handleSubscribe('yearly')}
          >
            <View style={styles.savingsBadge}>
              <Text style={styles.savingsText}>SAVE $40</Text>
            </View>
            <View style={styles.trialBadge}>
              <Ionicons name="gift" size={14} color="#fff" />
              <Text style={styles.trialText}>7-Day Free Trial</Text>
            </View>
            <View style={styles.planHeader}>
              <Text style={styles.planName}>Yearly Plan</Text>
              <Ionicons name="diamond" size={24} color="#FFD700" />
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.planPrice}>$79.99/year</Text>
              <Text style={styles.strikePrice}>$119.88</Text>
            </View>
            <Text style={styles.planFeature}>✓ Everything in Monthly</Text>
            <Text style={styles.planFeature}>✓ Priority support</Text>
            <Text style={styles.planFeature}>✓ Early access to features</Text>
            <Text style={[styles.planFeature, { color: '#4CAF50', fontWeight: '600' }]}>✓ Best value - Save $40!</Text>
          </TouchableOpacity>

          <Text style={styles.subscriptionNote}>
            Your 7-day trial starts immediately. Cancel anytime before the trial ends and you won't be charged.
          </Text>

          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => setShowSubscriptionModal(false)}
          >
            <Text style={styles.closeButtonText}>Maybe Later</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Help & Support Modal */}
      <Modal
        isVisible={showHelpModal}
        onBackdropPress={() => setShowHelpModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Help & Support</Text>
          
          <View style={styles.helpSection}>
            <Ionicons name="mail" size={40} color="#2196F3" style={{ marginBottom: 15 }} />
            <Text style={styles.helpTitle}>Contact Us</Text>
            <Text style={styles.helpText}>
              Have questions, feedback, or need assistance? We're here to help!
            </Text>
            <Text style={styles.emailText}>{SUPPORT_EMAIL}</Text>
            
            <TouchableOpacity style={styles.emailButton} onPress={handleEmailSupport}>
              <Ionicons name="send" size={20} color="#fff" />
              <Text style={styles.emailButtonText}>Send Email</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.helpDivider} />

          <View style={styles.faqSection}>
            <Text style={styles.faqTitle}>Frequently Asked Questions</Text>
            
            <View style={styles.faqItem}>
              <Text style={styles.faqQuestion}>How do I track my calories?</Text>
              <Text style={styles.faqAnswer}>Use the home screen to search and add foods. You can also scan barcodes or browse restaurant menus.</Text>
            </View>
            
            <View style={styles.faqItem}>
              <Text style={styles.faqQuestion}>What is the AI Chat feature?</Text>
              <Text style={styles.faqAnswer}>Our AI assistant can provide personalized meal and workout recommendations based on your goals (Premium feature).</Text>
            </View>
            
            <View style={styles.faqItem}>
              <Text style={styles.faqQuestion}>How do I cancel my subscription?</Text>
              <Text style={styles.faqAnswer}>Go to Settings → Cancel Membership. Your access will continue until the end of your billing period.</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => setShowHelpModal(false)}
          >
            <Text style={styles.closeButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Terms & Privacy Modal */}
      <Modal
        isVisible={showTermsModal}
        onBackdropPress={() => setShowTermsModal(false)}
        style={styles.modal}
      >
        <ScrollView style={styles.modalContent}>
          <Text style={styles.modalTitle}>Terms & Privacy</Text>
          
          <View style={styles.termsSection}>
            <Text style={styles.termsSectionTitle}>Terms of Service</Text>
            <Text style={styles.termsText}>
              Welcome to Lyfe Calorie Counter. By using our app, you agree to these terms.
            </Text>
            <Text style={styles.termsText}>
              1. <Text style={styles.termsBold}>Account:</Text> You are responsible for maintaining the security of your account and all activities under it.
            </Text>
            <Text style={styles.termsText}>
              2. <Text style={styles.termsBold}>Content:</Text> You retain ownership of data you enter. We use it only to provide and improve our services.
            </Text>
            <Text style={styles.termsText}>
              3. <Text style={styles.termsBold}>Subscriptions:</Text> Premium features require a paid subscription. Subscriptions auto-renew unless cancelled.
            </Text>
            <Text style={styles.termsText}>
              4. <Text style={styles.termsBold}>Health Disclaimer:</Text> Lyfe provides general nutrition information only. Consult healthcare professionals for medical advice.
            </Text>
          </View>

          <View style={styles.termsSection}>
            <Text style={styles.termsSectionTitle}>Privacy Policy</Text>
            <Text style={styles.termsText}>
              Your privacy matters to us. Here's how we handle your data:
            </Text>
            <Text style={styles.termsText}>
              • <Text style={styles.termsBold}>Data Collection:</Text> We collect email, name, and nutrition/fitness data you enter.
            </Text>
            <Text style={styles.termsText}>
              • <Text style={styles.termsBold}>Data Usage:</Text> Your data is used to provide personalized tracking and recommendations.
            </Text>
            <Text style={styles.termsText}>
              • <Text style={styles.termsBold}>Data Security:</Text> We use industry-standard encryption to protect your information.
            </Text>
            <Text style={styles.termsText}>
              • <Text style={styles.termsBold}>Data Sharing:</Text> We never sell your personal data to third parties.
            </Text>
            <Text style={styles.termsText}>
              • <Text style={styles.termsBold}>Data Deletion:</Text> You can delete your account and all associated data anytime from Settings.
            </Text>
          </View>

          <View style={styles.termsSection}>
            <Text style={styles.termsSectionTitle}>Contact</Text>
            <Text style={styles.termsText}>
              For questions about these terms or our privacy practices, contact us at:
            </Text>
            <Text style={styles.emailText}>{SUPPORT_EMAIL}</Text>
          </View>

          <Text style={styles.termsFooter}>Last updated: January 2025</Text>

          <TouchableOpacity
            style={[styles.closeButton, { marginBottom: 30 }]}
            onPress={() => setShowTermsModal(false)}
          >
            <Text style={styles.closeButtonText}>Close</Text>
          </TouchableOpacity>
        </ScrollView>
      </Modal>

      {/* Notifications Modal */}
      <Modal
        isVisible={showNotificationsModal}
        onBackdropPress={() => setShowNotificationsModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Notifications</Text>
          
          <View style={styles.notificationItem}>
            <View style={styles.notificationInfo}>
              <Ionicons name="restaurant-outline" size={24} color="#2196F3" />
              <Text style={styles.notificationText}>Meal Reminders</Text>
            </View>
            <Switch
              value={notifications.mealReminders}
              onValueChange={(val) => saveNotifications({ ...notifications, mealReminders: val })}
              trackColor={{ false: '#ddd', true: '#81C784' }}
              thumbColor={notifications.mealReminders ? '#4CAF50' : '#f4f3f4'}
            />
          </View>

          <View style={styles.notificationItem}>
            <View style={styles.notificationInfo}>
              <Ionicons name="water-outline" size={24} color="#00BCD4" />
              <Text style={styles.notificationText}>Water Reminders</Text>
            </View>
            <Switch
              value={notifications.waterReminders}
              onValueChange={(val) => saveNotifications({ ...notifications, waterReminders: val })}
              trackColor={{ false: '#ddd', true: '#81C784' }}
              thumbColor={notifications.waterReminders ? '#4CAF50' : '#f4f3f4'}
            />
          </View>

          <View style={styles.notificationItem}>
            <View style={styles.notificationInfo}>
              <Ionicons name="fitness-outline" size={24} color="#FF5722" />
              <Text style={styles.notificationText}>Workout Reminders</Text>
            </View>
            <Switch
              value={notifications.workoutReminders}
              onValueChange={(val) => saveNotifications({ ...notifications, workoutReminders: val })}
              trackColor={{ false: '#ddd', true: '#81C784' }}
              thumbColor={notifications.workoutReminders ? '#4CAF50' : '#f4f3f4'}
            />
          </View>

          <View style={styles.notificationItem}>
            <View style={styles.notificationInfo}>
              <Ionicons name="bar-chart-outline" size={24} color="#9C27B0" />
              <Text style={styles.notificationText}>Weekly Report</Text>
            </View>
            <Switch
              value={notifications.weeklyReport}
              onValueChange={(val) => saveNotifications({ ...notifications, weeklyReport: val })}
              trackColor={{ false: '#ddd', true: '#81C784' }}
              thumbColor={notifications.weeklyReport ? '#4CAF50' : '#f4f3f4'}
            />
          </View>

          <View style={styles.notificationItem}>
            <View style={styles.notificationInfo}>
              <Ionicons name="trophy-outline" size={24} color="#FFD700" />
              <Text style={styles.notificationText}>Achievements</Text>
            </View>
            <Switch
              value={notifications.achievements}
              onValueChange={(val) => saveNotifications({ ...notifications, achievements: val })}
              trackColor={{ false: '#ddd', true: '#81C784' }}
              thumbColor={notifications.achievements ? '#4CAF50' : '#f4f3f4'}
            />
          </View>

          <TouchableOpacity style={styles.closeButton} onPress={() => setShowNotificationsModal(false)}>
            <Text style={styles.closeButtonText}>Done</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Goals Modal */}
      <Modal
        isVisible={showGoalsModal}
        onBackdropPress={() => setShowGoalsModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Goals & Targets</Text>
          
          <View style={styles.goalItem}>
            <Text style={styles.goalLabel}>Daily Calorie Goal</Text>
            <View style={styles.goalInputRow}>
              <TextInput
                style={styles.goalInput}
                value={String(goals.dailyCalories)}
                onChangeText={(val) => setGoals({ ...goals, dailyCalories: parseInt(val) || 0 })}
                keyboardType="numeric"
                placeholder="2000"
              />
              <Text style={styles.goalUnit}>cal</Text>
            </View>
          </View>

          <View style={styles.goalItem}>
            <Text style={styles.goalLabel}>Daily Water Goal</Text>
            <View style={styles.goalInputRow}>
              <TextInput
                style={styles.goalInput}
                value={String(goals.dailyWater)}
                onChangeText={(val) => setGoals({ ...goals, dailyWater: parseInt(val) || 0 })}
                keyboardType="numeric"
                placeholder="2000"
              />
              <Text style={styles.goalUnit}>ml</Text>
            </View>
          </View>

          <View style={styles.goalItem}>
            <Text style={styles.goalLabel}>Target Weight</Text>
            <View style={styles.goalInputRow}>
              <TextInput
                style={styles.goalInput}
                value={String(goals.targetWeight)}
                onChangeText={(val) => setGoals({ ...goals, targetWeight: parseInt(val) || 0 })}
                keyboardType="numeric"
                placeholder="70"
              />
              <Text style={styles.goalUnit}>kg</Text>
            </View>
          </View>

          <View style={styles.goalItem}>
            <Text style={styles.goalLabel}>Weekly Workouts</Text>
            <View style={styles.goalInputRow}>
              <TextInput
                style={styles.goalInput}
                value={String(goals.weeklyWorkouts)}
                onChangeText={(val) => setGoals({ ...goals, weeklyWorkouts: parseInt(val) || 0 })}
                keyboardType="numeric"
                placeholder="3"
              />
              <Text style={styles.goalUnit}>days</Text>
            </View>
          </View>

          <TouchableOpacity 
            style={[styles.closeButton, { backgroundColor: '#4CAF50' }]} 
            onPress={() => { saveGoals(goals); setShowGoalsModal(false); }}
          >
            <Text style={[styles.closeButtonText, { color: '#fff' }]}>Save Goals</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.closeButton} onPress={() => setShowGoalsModal(false)}>
            <Text style={styles.closeButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Theme Modal */}
      <Modal
        isVisible={showThemeModal}
        onBackdropPress={() => setShowThemeModal(false)}
        style={styles.modal}
      >
        <ScrollView style={styles.modalContent}>
          <Text style={styles.modalTitle}>Choose Theme</Text>
          
          <View style={styles.themeGrid}>
            {THEMES.map((theme) => (
              <TouchableOpacity
                key={theme.id}
                style={[
                  styles.themeCard,
                  selectedTheme === theme.id && styles.themeCardSelected
                ]}
                onPress={() => saveTheme(theme.id)}
              >
                <View style={styles.themeColors}>
                  <View style={[styles.themeColorPrimary, { backgroundColor: theme.primary }]} />
                  <View style={[styles.themeColorSecondary, { backgroundColor: theme.secondary }]} />
                  <View style={[styles.themeColorAccent, { backgroundColor: theme.accent }]} />
                </View>
                <Text style={styles.themeName}>{theme.name}</Text>
                {selectedTheme === theme.id && (
                  <Ionicons name="checkmark-circle" size={20} color="#4CAF50" style={styles.themeCheck} />
                )}
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={[styles.closeButton, { marginBottom: 20 }]} onPress={() => setShowThemeModal(false)}>
            <Text style={styles.closeButtonText}>Done</Text>
          </TouchableOpacity>
        </ScrollView>
      </Modal>

      {/* Language Modal */}
      <Modal
        isVisible={showLanguageModal}
        onBackdropPress={() => setShowLanguageModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Select Language</Text>
          
          {LANGUAGES.map((lang) => (
            <TouchableOpacity
              key={lang.id}
              style={[
                styles.languageItem,
                selectedLanguage === lang.id && styles.languageItemSelected
              ]}
              onPress={() => { saveLanguage(lang.id); setShowLanguageModal(false); }}
            >
              <Text style={styles.languageFlag}>{lang.flag}</Text>
              <Text style={styles.languageName}>{lang.name}</Text>
              {selectedLanguage === lang.id && (
                <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
              )}
            </TouchableOpacity>
          ))}

          <TouchableOpacity style={styles.closeButton} onPress={() => setShowLanguageModal(false)}>
            <Text style={styles.closeButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#2196F3',
    padding: 30,
    alignItems: 'center',
  },
  avatarContainer: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
    overflow: 'visible',
    position: 'relative',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImage: {
    width: 104,
    height: 104,
    borderRadius: 52,
  },
  cameraIconOverlay: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#4CAF50',
    borderRadius: 18,
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#fff',
  },
  editPhotoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 10,
    gap: 6,
  },
  editPhotoText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  name: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 5,
  },
  email: {
    fontSize: 16,
    color: '#fff',
    opacity: 0.9,
  },
  section: {
    margin: 20,
  },
  subscriptionCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  subscriptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  subscriptionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 10,
  },
  subscriptionStatus: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 15,
  },
  upgradeButton: {
    backgroundColor: '#2196F3',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  upgradeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  premiumBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    padding: 12,
    borderRadius: 10,
  },
  premiumText: {
    fontSize: 16,
    color: '#2196F3',
    fontWeight: '600',
    marginLeft: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },
  menuText: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    marginLeft: 15,
  },
  modal: {
    justifyContent: 'flex-end',
    margin: 0,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 25,
    maxHeight: '90%',
  },
  modalTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
    textAlign: 'center',
  },
  planCard: {
    backgroundColor: '#f5f5f5',
    borderRadius: 15,
    padding: 20,
    marginBottom: 15,
    borderWidth: 2,
    borderColor: '#e0e0e0',
  },
  popularPlan: {
    borderColor: '#4CAF50',
    backgroundColor: '#E8F5E9',
  },
  savingsBadge: {
    position: 'absolute',
    top: -10,
    right: 20,
    backgroundColor: '#FF5722',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  savingsText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  trialBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4CAF50',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
    alignSelf: 'flex-start',
    marginBottom: 12,
    gap: 5,
  },
  trialText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  subscriptionNote: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
    marginVertical: 15,
    paddingHorizontal: 10,
    lineHeight: 18,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  planName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  planPrice: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2196F3',
    marginBottom: 10,
  },
  strikePrice: {
    fontSize: 16,
    color: '#999',
    textDecorationLine: 'line-through',
    marginLeft: 10,
  },
  planFeature: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  closeButton: {
    padding: 15,
    alignItems: 'center',
  },
  closeButtonText: {
    fontSize: 16,
    color: '#999',
  },
  dangerSection: {
    marginTop: 10,
    paddingTop: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 15,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  dangerItem: {
    borderWidth: 1,
    borderColor: '#ffebee',
  },
  settingsItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 10,
    backgroundColor: '#f5f5f5',
    marginBottom: 10,
  },
  settingsText: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    marginLeft: 15,
  },
  settingsDivider: {
    height: 1,
    backgroundColor: '#e0e0e0',
    marginVertical: 15,
  },
  // Help & Support styles
  helpSection: {
    alignItems: 'center',
    padding: 20,
  },
  helpTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  helpText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 15,
    lineHeight: 20,
  },
  emailText: {
    fontSize: 16,
    color: '#2196F3',
    fontWeight: '600',
    marginBottom: 15,
  },
  emailButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2196F3',
    paddingHorizontal: 25,
    paddingVertical: 12,
    borderRadius: 25,
    gap: 10,
  },
  emailButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  helpDivider: {
    height: 1,
    backgroundColor: '#e0e0e0',
    marginVertical: 20,
  },
  faqSection: {
    padding: 10,
  },
  faqTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  faqItem: {
    marginBottom: 15,
  },
  faqQuestion: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  faqAnswer: {
    fontSize: 13,
    color: '#666',
    lineHeight: 18,
  },
  // Terms & Privacy styles
  termsSection: {
    marginBottom: 25,
  },
  termsSectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2196F3',
    marginBottom: 15,
  },
  termsText: {
    fontSize: 14,
    color: '#555',
    marginBottom: 10,
    lineHeight: 20,
  },
  termsBold: {
    fontWeight: '600',
    color: '#333',
  },
  termsFooter: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  guestBanner: {
    backgroundColor: '#FF9800',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    gap: 10,
  },
  guestBannerText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  signUpBadge: {
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  signUpBadgeText: {
    color: '#FF9800',
    fontWeight: '600',
    fontSize: 12,
  },
  // Theme preview in settings
  themePreview: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  languagePreview: {
    fontSize: 20,
  },
  // Notification styles
  notificationItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  notificationInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  notificationText: {
    fontSize: 16,
    color: '#333',
    marginLeft: 15,
  },
  // Goals styles
  goalItem: {
    marginBottom: 20,
  },
  goalLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
    fontWeight: '600',
  },
  goalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  goalInput: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    padding: 15,
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  goalUnit: {
    fontSize: 16,
    color: '#666',
    marginLeft: 10,
    width: 40,
  },
  // Theme styles
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  themeCard: {
    width: '48%',
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  themeCardSelected: {
    borderColor: '#4CAF50',
    backgroundColor: '#E8F5E9',
  },
  themeColors: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  themeColorPrimary: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginRight: -10,
    zIndex: 3,
  },
  themeColorSecondary: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginRight: -10,
    zIndex: 2,
  },
  themeColorAccent: {
    width: 30,
    height: 30,
    borderRadius: 15,
    zIndex: 1,
  },
  themeName: {
    fontSize: 12,
    color: '#333',
    fontWeight: '600',
    textAlign: 'center',
  },
  themeCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  // Language styles
  languageItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 15,
    borderRadius: 10,
    marginBottom: 8,
    backgroundColor: '#f5f5f5',
  },
  languageItemSelected: {
    backgroundColor: '#E3F2FD',
    borderColor: '#2196F3',
    borderWidth: 1,
  },
  languageFlag: {
    fontSize: 28,
    marginRight: 15,
  },
  languageName: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
  },
});
