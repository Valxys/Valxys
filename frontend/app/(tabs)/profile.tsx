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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { subscriptionAPI } from '../../utils/api';
import Modal from 'react-native-modal';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';
const SUPPORT_EMAIL = 'lyfecalorie@gmail.com';

export default function Profile() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      if (userData) {
        setUser(JSON.parse(userData));
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const getAuthToken = async () => {
    return await AsyncStorage.getItem('session_token');
  };

  const handleLogout = async () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await AsyncStorage.removeItem('user');
          await AsyncStorage.removeItem('session_token');
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const handleCancelMembership = async () => {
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
              await axios.post(`${API_URL}/subscription/cancel`, {}, {
                headers: { Authorization: `Bearer ${token}` }
              });
              
              const updatedUser = { ...user, subscription_type: 'free' };
              setUser(updatedUser);
              await AsyncStorage.setItem('user', JSON.stringify(updatedUser));
              
              Alert.alert('Success', 'Your subscription has been cancelled. You will retain access until the end of your billing period.');
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to cancel subscription');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = async () => {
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
              'This is your last chance. Type "DELETE" in your mind and tap confirm if you really want to delete your account permanently.',
              [
                { text: 'Keep Account', style: 'cancel' },
                {
                  text: 'Confirm Delete',
                  style: 'destructive',
                  onPress: async () => {
                    setLoading(true);
                    try {
                      const token = await getAuthToken();
                      await axios.delete(`${API_URL}/account/delete`, {
                        headers: { Authorization: `Bearer ${token}` }
                      });
                      
                      await AsyncStorage.clear();
                      Alert.alert('Account Deleted', 'Your account and all data have been permanently deleted.', [
                        { text: 'OK', onPress: () => router.replace('/(auth)/login') }
                      ]);
                    } catch (error: any) {
                      Alert.alert('Error', error.response?.data?.detail || 'Failed to delete account');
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
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            <Ionicons name="person" size={60} color="#fff" />
          </View>
          <Text style={styles.name}>{user?.name || 'User'}</Text>
          <Text style={styles.email}>{user?.email || ''}</Text>
        </View>

        <View style={styles.section}>
          <View style={styles.subscriptionCard}>
            <View style={styles.subscriptionHeader}>
              <Ionicons name="diamond" size={24} color={getSubscriptionColor()} />
              <Text style={styles.subscriptionTitle}>Subscription</Text>
            </View>
            <Text style={[styles.subscriptionStatus, { color: getSubscriptionColor() }]}>
              {getSubscriptionStatus()}
            </Text>

            {(user?.subscription_type === 'free' || !user?.subscription_type) && (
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
            <Ionicons name="log-out-outline" size={24} color="#f44336" />
            <Text style={[styles.menuText, { color: '#f44336' }]}>Logout</Text>
            <Ionicons name="chevron-forward" size={24} color="#ccc" />
          </TouchableOpacity>
        </View>

        {/* Danger Zone */}
        <View style={[styles.section, styles.dangerSection]}>
          <Text style={styles.sectionTitle}>Account Management</Text>
          
          {(user?.subscription_type === 'monthly' || user?.subscription_type === 'yearly' || user?.subscription_type === 'trial') && (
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
            <Ionicons name="trash-outline" size={24} color="#f44336" />
            <Text style={[styles.menuText, { color: '#f44336' }]}>Delete Account</Text>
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
          
          <TouchableOpacity style={styles.settingsItem}>
            <Ionicons name="notifications-outline" size={24} color="#666" />
            <Text style={styles.settingsText}>Notification Preferences</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.settingsItem}>
            <Ionicons name="flag-outline" size={24} color="#666" />
            <Text style={styles.settingsText}>Goals & Targets</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.settingsItem}>
            <Ionicons name="color-palette-outline" size={24} color="#666" />
            <Text style={styles.settingsText}>Theme</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.settingsItem}>
            <Ionicons name="language-outline" size={24} color="#666" />
            <Text style={styles.settingsText}>Language</Text>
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
            <View style={styles.planHeader}>
              <Text style={styles.planName}>Monthly Plan</Text>
              <Ionicons name="calendar" size={24} color="#2196F3" />
            </View>
            <Text style={styles.planPrice}>$9.99/month</Text>
            <Text style={styles.planFeature}>• No ads</Text>
            <Text style={styles.planFeature}>• Full access to all features</Text>
            <Text style={styles.planFeature}>• Cancel anytime</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.planCard, styles.popularPlan]}
            onPress={() => handleSubscribe('yearly')}
          >
            <View style={styles.savingsBadge}>
              <Text style={styles.savingsText}>SAVE $40</Text>
            </View>
            <View style={styles.planHeader}>
              <Text style={styles.planName}>Yearly Plan</Text>
              <Ionicons name="diamond" size={24} color="#2196F3" />
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.planPrice}>$79.99/year</Text>
              <Text style={styles.strikePrice}>$119.88</Text>
            </View>
            <Text style={styles.planFeature}>• No ads</Text>
            <Text style={styles.planFeature}>• Full access to all features</Text>
            <Text style={styles.planFeature}>• Best value - Save $40!</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => setShowSubscriptionModal(false)}
          >
            <Text style={styles.closeButtonText}>Maybe Later</Text>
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
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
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
    borderColor: '#2196F3',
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
});
