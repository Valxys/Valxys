import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  RefreshControl,
  Image,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import axios from 'axios';
import Modal from 'react-native-modal';
import * as ImagePicker from 'expo-image-picker';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';
const { width } = Dimensions.get('window');

export default function Weight() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // Weight data
  const [weightSummary, setWeightSummary] = useState<any>(null);
  const [weightLogs, setWeightLogs] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [progressPhotos, setProgressPhotos] = useState<any[]>([]);
  
  // Modals
  const [showLogWeightModal, setShowLogWeightModal] = useState(false);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [showViewPhotosModal, setShowViewPhotosModal] = useState(false);
  
  // Input states
  const [weightInput, setWeightInput] = useState('');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>('lbs');
  const [heightFt, setHeightFt] = useState('');
  const [heightIn, setHeightIn] = useState('');
  const [startingWeight, setStartingWeight] = useState('');
  const [goalWeight, setGoalWeight] = useState('');
  const [selectedPhotoType, setSelectedPhotoType] = useState<'before' | 'progress' | 'after'>('progress');
  const [photoNotes, setPhotoNotes] = useState('');

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      const guestMode = await AsyncStorage.getItem('guest_mode');
      
      if (userData) {
        const parsedUser = JSON.parse(userData);
        setUser(parsedUser);
        setIsGuest(parsedUser.is_guest === true || guestMode === 'true');
        
        if (!parsedUser.is_guest && guestMode !== 'true') {
          const userId = parsedUser.user_id || parsedUser.id;
          await loadAllData(userId);
        }
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const getAuthToken = async () => {
    return await AsyncStorage.getItem('session_token');
  };

  const loadAllData = async (userId: string) => {
    await Promise.all([
      loadProfile(userId),
      loadWeightSummary(userId),
      loadWeightLogs(userId),
      loadProgressPhotos(userId),
    ]);
  };

  const loadProfile = async (userId: string) => {
    try {
      const token = await getAuthToken();
      const res = await axios.get(`${API_URL}/profile/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setProfile(res.data);
    } catch (error) {
      console.error('Error loading profile:', error);
    }
  };

  const loadWeightSummary = async (userId: string) => {
    try {
      const token = await getAuthToken();
      const res = await axios.get(`${API_URL}/weight-logs/${userId}/summary`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setWeightSummary(res.data);
    } catch (error) {
      console.error('Error loading weight summary:', error);
    }
  };

  const loadWeightLogs = async (userId: string) => {
    try {
      const token = await getAuthToken();
      const res = await axios.get(`${API_URL}/weight-logs/${userId}?days=30`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setWeightLogs(res.data);
    } catch (error) {
      console.error('Error loading weight logs:', error);
    }
  };

  const loadProgressPhotos = async (userId: string) => {
    try {
      const token = await getAuthToken();
      const res = await axios.get(`${API_URL}/progress-photos/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setProgressPhotos(res.data);
    } catch (error) {
      console.error('Error loading progress photos:', error);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (user && !isGuest) {
      const userId = user.user_id || user.id;
      await loadAllData(userId);
    }
    setRefreshing(false);
  }, [user, isGuest]);

  const handleLogWeight = async () => {
    if (!weightInput || isNaN(parseFloat(weightInput))) {
      Alert.alert('Error', 'Please enter a valid weight');
      return;
    }

    setLoading(true);
    try {
      const token = await getAuthToken();
      const userId = user.user_id || user.id;
      
      const payload: any = { user_id: userId };
      if (weightUnit === 'kg') {
        payload.weight_kg = parseFloat(weightInput);
      } else {
        payload.weight_lbs = parseFloat(weightInput);
      }
      
      await axios.post(`${API_URL}/weight-logs`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setWeightInput('');
      setShowLogWeightModal(false);
      await loadAllData(userId);
      Alert.alert('Success', 'Weight logged successfully!');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to log weight');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupProfile = async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      const userId = user.user_id || user.id;
      
      const payload: any = { user_id: userId };
      
      if (heightFt || heightIn) {
        payload.height_ft = parseFloat(heightFt) || 0;
        payload.height_in = parseFloat(heightIn) || 0;
      }
      
      if (startingWeight) {
        const sw = parseFloat(startingWeight);
        payload.starting_weight_kg = weightUnit === 'kg' ? sw : sw * 0.453592;
      }
      
      if (goalWeight) {
        const gw = parseFloat(goalWeight);
        payload.goal_weight_kg = weightUnit === 'kg' ? gw : gw * 0.453592;
      }
      
      await axios.put(`${API_URL}/profile/${userId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setShowSetupModal(false);
      await loadAllData(userId);
      Alert.alert('Success', 'Profile updated successfully!');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const handleTakePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Camera access is needed to take photos');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      await uploadPhoto(result.assets[0].base64);
    }
  };

  const handlePickPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Photo library access is needed');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      await uploadPhoto(result.assets[0].base64);
    }
  };

  const uploadPhoto = async (base64: string) => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      const userId = user.user_id || user.id;
      
      await axios.post(`${API_URL}/progress-photos`, {
        user_id: userId,
        photo_type: selectedPhotoType,
        image_base64: `data:image/jpeg;base64,${base64}`,
        weight_at_photo: weightSummary?.current_weight || null,
        notes: photoNotes,
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setPhotoNotes('');
      setShowPhotoModal(false);
      await loadProgressPhotos(userId);
      Alert.alert('Success', 'Progress photo saved!');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to save photo');
    } finally {
      setLoading(false);
    }
  };

  const promptSignUp = () => {
    Alert.alert(
      'Sign Up Required',
      'Create a free account to track your weight loss journey!',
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

  const getBMICategory = (bmi: number | null) => {
    if (!bmi) return { label: 'N/A', color: '#999' };
    if (bmi < 18.5) return { label: 'Underweight', color: '#FF9800' };
    if (bmi < 25) return { label: 'Normal', color: '#4CAF50' };
    if (bmi < 30) return { label: 'Overweight', color: '#FF9800' };
    return { label: 'Obese', color: '#f44336' };
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'losing': return { icon: 'trending-down', color: '#4CAF50' };
      case 'gaining': return { icon: 'trending-up', color: '#f44336' };
      default: return { icon: 'remove', color: '#999' };
    }
  };

  const bmiCategory = getBMICategory(weightSummary?.bmi);
  const trendInfo = getTrendIcon(weightSummary?.trend);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.headerTitle}>Weight Loss</Text>
              <Text style={styles.headerSubtitle}>Track your progress</Text>
            </View>
            {!isGuest && (
              <TouchableOpacity style={styles.setupButton} onPress={() => setShowSetupModal(true)}>
                <Ionicons name="settings-outline" size={20} color="#fff" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Guest Banner */}
        {isGuest && (
          <TouchableOpacity style={styles.guestBanner} onPress={promptSignUp}>
            <Ionicons name="scale" size={20} color="#fff" />
            <Text style={styles.guestBannerText}>Sign up to track your weight loss</Text>
            <View style={styles.signUpBadge}>
              <Text style={styles.signUpBadgeText}>Free</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Current Weight & BMI */}
        {!isGuest && (
          <View style={styles.currentWeightCard}>
            <View style={styles.weightRow}>
              <View style={styles.weightMain}>
                <Text style={styles.currentWeightLabel}>Current Weight</Text>
                <Text style={styles.currentWeightValue}>
                  {weightSummary?.current_weight_lbs?.toFixed(1) || '--'} lbs
                </Text>
                <Text style={styles.currentWeightKg}>
                  ({weightSummary?.current_weight?.toFixed(1) || '--'} kg)
                </Text>
              </View>
              <View style={styles.bmiContainer}>
                <Text style={styles.bmiLabel}>BMI</Text>
                <Text style={[styles.bmiValue, { color: bmiCategory.color }]}>
                  {weightSummary?.bmi?.toFixed(1) || '--'}
                </Text>
                <Text style={[styles.bmiCategory, { color: bmiCategory.color }]}>
                  {bmiCategory.label}
                </Text>
              </View>
            </View>
            
            {/* Trend indicator */}
            <View style={styles.trendRow}>
              <Ionicons name={trendInfo.icon as any} size={20} color={trendInfo.color} />
              <Text style={[styles.trendText, { color: trendInfo.color }]}>
                {weightSummary?.trend === 'losing' ? 'Losing weight' : 
                 weightSummary?.trend === 'gaining' ? 'Gaining weight' : 'Stable'}
              </Text>
            </View>
          </View>
        )}

        {/* Progress Card */}
        {!isGuest && weightSummary && (weightSummary.starting_weight || weightSummary.goal_weight) && (
          <View style={styles.progressCard}>
            <Text style={styles.progressTitle}>Weight Loss Progress</Text>
            
            <View style={styles.progressStats}>
              <View style={styles.progressStat}>
                <Text style={styles.progressStatLabel}>Lost</Text>
                <Text style={styles.progressStatValue}>
                  {weightSummary.total_lost_lbs?.toFixed(1) || '0'} lbs
                </Text>
              </View>
              <View style={styles.progressStat}>
                <Text style={styles.progressStatLabel}>To Goal</Text>
                <Text style={styles.progressStatValue}>
                  {weightSummary.to_goal ? (weightSummary.to_goal * 2.20462).toFixed(1) : '--'} lbs
                </Text>
              </View>
            </View>

            <View style={styles.progressBarContainer}>
              <View style={styles.progressBarBg}>
                <View 
                  style={[
                    styles.progressBarFill, 
                    { width: `${Math.min(100, weightSummary.progress_percentage || 0)}%` }
                  ]} 
                />
              </View>
              <Text style={styles.progressPercent}>{weightSummary.progress_percentage?.toFixed(0) || 0}%</Text>
            </View>
          </View>
        )}

        {/* Quick Actions */}
        {!isGuest && (
          <View style={styles.actionsRow}>
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => setShowLogWeightModal(true)}
            >
              <Ionicons name="add-circle" size={28} color="#2196F3" />
              <Text style={styles.actionButtonText}>Log Weight</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => setShowPhotoModal(true)}
            >
              <Ionicons name="camera" size={28} color="#9C27B0" />
              <Text style={styles.actionButtonText}>Add Photo</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Progress Photos Preview */}
        {!isGuest && progressPhotos.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Progress Photos</Text>
              <TouchableOpacity onPress={() => setShowViewPhotosModal(true)}>
                <Text style={styles.viewAllText}>View All</Text>
              </TouchableOpacity>
            </View>
            
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photosScroll}>
              {progressPhotos.slice(0, 4).map((photo, index) => (
                <View key={photo.id || index} style={styles.photoThumb}>
                  {photo.image_base64 && (
                    <Image 
                      source={{ uri: photo.image_base64 }} 
                      style={styles.photoImage}
                    />
                  )}
                  <View style={[
                    styles.photoTypeBadge,
                    { backgroundColor: photo.photo_type === 'before' ? '#f44336' : 
                      photo.photo_type === 'after' ? '#4CAF50' : '#2196F3' }
                  ]}>
                    <Text style={styles.photoTypeText}>
                      {photo.photo_type?.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Weight History */}
        {!isGuest && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Entries</Text>
            
            {weightLogs.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="scale-outline" size={48} color="#ccc" />
                <Text style={styles.emptyText}>No weight entries yet</Text>
                <Text style={styles.emptySubtext}>Tap "Log Weight" to get started</Text>
              </View>
            ) : (
              weightLogs.slice(-7).reverse().map((log, index) => (
                <View key={log.id || index} style={styles.logItem}>
                  <View style={styles.logDate}>
                    <Text style={styles.logDateText}>{log.date}</Text>
                  </View>
                  <View style={styles.logWeight}>
                    <Text style={styles.logWeightValue}>{log.weight_lbs?.toFixed(1)} lbs</Text>
                    <Text style={styles.logWeightKg}>({log.weight_kg?.toFixed(1)} kg)</Text>
                  </View>
                  {log.bmi && (
                    <View style={styles.logBmi}>
                      <Text style={styles.logBmiText}>BMI: {log.bmi.toFixed(1)}</Text>
                    </View>
                  )}
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* Log Weight Modal */}
      <Modal
        isVisible={showLogWeightModal}
        onBackdropPress={() => setShowLogWeightModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Log Your Weight</Text>
          
          <View style={styles.unitToggle}>
            <TouchableOpacity 
              style={[styles.unitButton, weightUnit === 'lbs' && styles.unitButtonActive]}
              onPress={() => setWeightUnit('lbs')}
            >
              <Text style={[styles.unitText, weightUnit === 'lbs' && styles.unitTextActive]}>lbs</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.unitButton, weightUnit === 'kg' && styles.unitButtonActive]}
              onPress={() => setWeightUnit('kg')}
            >
              <Text style={[styles.unitText, weightUnit === 'kg' && styles.unitTextActive]}>kg</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputContainer}>
            <Ionicons name="scale" size={24} color="#2196F3" />
            <TextInput
              style={styles.input}
              placeholder={`Weight in ${weightUnit}`}
              keyboardType="decimal-pad"
              value={weightInput}
              onChangeText={setWeightInput}
            />
          </View>

          <TouchableOpacity 
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleLogWeight}
            disabled={loading}
          >
            <Text style={styles.submitButtonText}>
              {loading ? 'Saving...' : 'Save Weight'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelButton} onPress={() => setShowLogWeightModal(false)}>
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Setup Modal */}
      <Modal
        isVisible={showSetupModal}
        onBackdropPress={() => setShowSetupModal(false)}
        style={styles.modal}
      >
        <ScrollView style={styles.modalContent}>
          <Text style={styles.modalTitle}>Setup Your Goals</Text>
          
          <Text style={styles.inputLabel}>Height</Text>
          <View style={styles.heightRow}>
            <View style={styles.heightInput}>
              <TextInput
                style={styles.smallInput}
                placeholder="ft"
                keyboardType="numeric"
                value={heightFt}
                onChangeText={setHeightFt}
              />
              <Text style={styles.heightUnit}>ft</Text>
            </View>
            <View style={styles.heightInput}>
              <TextInput
                style={styles.smallInput}
                placeholder="in"
                keyboardType="numeric"
                value={heightIn}
                onChangeText={setHeightIn}
              />
              <Text style={styles.heightUnit}>in</Text>
            </View>
          </View>

          <Text style={styles.inputLabel}>Starting Weight ({weightUnit})</Text>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Starting weight"
              keyboardType="decimal-pad"
              value={startingWeight}
              onChangeText={setStartingWeight}
            />
          </View>

          <Text style={styles.inputLabel}>Goal Weight ({weightUnit})</Text>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Target weight"
              keyboardType="decimal-pad"
              value={goalWeight}
              onChangeText={setGoalWeight}
            />
          </View>

          <TouchableOpacity 
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleSetupProfile}
            disabled={loading}
          >
            <Text style={styles.submitButtonText}>
              {loading ? 'Saving...' : 'Save Goals'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.cancelButton, { marginBottom: 30 }]} onPress={() => setShowSetupModal(false)}>
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </ScrollView>
      </Modal>

      {/* Photo Modal */}
      <Modal
        isVisible={showPhotoModal}
        onBackdropPress={() => setShowPhotoModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Add Progress Photo</Text>
          
          <Text style={styles.inputLabel}>Photo Type</Text>
          <View style={styles.photoTypeRow}>
            {(['before', 'progress', 'after'] as const).map((type) => (
              <TouchableOpacity
                key={type}
                style={[
                  styles.photoTypeButton,
                  selectedPhotoType === type && styles.photoTypeButtonActive,
                  { backgroundColor: type === 'before' ? (selectedPhotoType === type ? '#f44336' : '#ffebee') :
                    type === 'after' ? (selectedPhotoType === type ? '#4CAF50' : '#E8F5E9') :
                    (selectedPhotoType === type ? '#2196F3' : '#E3F2FD') }
                ]}
                onPress={() => setSelectedPhotoType(type)}
              >
                <Text style={[
                  styles.photoTypeButtonText,
                  selectedPhotoType === type && styles.photoTypeButtonTextActive
                ]}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Notes (optional)"
              value={photoNotes}
              onChangeText={setPhotoNotes}
            />
          </View>

          <View style={styles.photoActions}>
            <TouchableOpacity style={styles.photoActionButton} onPress={handleTakePhoto}>
              <Ionicons name="camera" size={32} color="#2196F3" />
              <Text style={styles.photoActionText}>Take Photo</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.photoActionButton} onPress={handlePickPhoto}>
              <Ionicons name="images" size={32} color="#9C27B0" />
              <Text style={styles.photoActionText}>Choose Photo</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.cancelButton} onPress={() => setShowPhotoModal(false)}>
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* View Photos Modal */}
      <Modal
        isVisible={showViewPhotosModal}
        onBackdropPress={() => setShowViewPhotosModal(false)}
        style={styles.modal}
      >
        <ScrollView style={styles.modalContent}>
          <Text style={styles.modalTitle}>Progress Photos</Text>
          
          {['before', 'progress', 'after'].map((type) => {
            const typePhotos = progressPhotos.filter(p => p.photo_type === type);
            if (typePhotos.length === 0) return null;
            
            return (
              <View key={type} style={styles.photoSection}>
                <Text style={styles.photoSectionTitle}>
                  {type.charAt(0).toUpperCase() + type.slice(1)} Photos
                </Text>
                <View style={styles.photoGrid}>
                  {typePhotos.map((photo, index) => (
                    <View key={photo.id || index} style={styles.gridPhoto}>
                      {photo.image_base64 && (
                        <Image 
                          source={{ uri: photo.image_base64 }} 
                          style={styles.gridPhotoImage}
                        />
                      )}
                      <Text style={styles.gridPhotoDate}>{photo.date}</Text>
                      {photo.weight_at_photo && (
                        <Text style={styles.gridPhotoWeight}>
                          {(photo.weight_at_photo * 2.20462).toFixed(1)} lbs
                        </Text>
                      )}
                    </View>
                  ))}
                </View>
              </View>
            );
          })}

          <TouchableOpacity style={[styles.cancelButton, { marginBottom: 30 }]} onPress={() => setShowViewPhotosModal(false)}>
            <Text style={styles.cancelButtonText}>Close</Text>
          </TouchableOpacity>
        </ScrollView>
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
    backgroundColor: '#4CAF50',
    padding: 20,
    paddingBottom: 25,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 3,
  },
  setupButton: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    padding: 10,
    borderRadius: 20,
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
    fontSize: 14,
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
  currentWeightCard: {
    backgroundColor: '#fff',
    margin: 15,
    padding: 20,
    borderRadius: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  weightRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weightMain: {
    flex: 1,
  },
  currentWeightLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  currentWeightValue: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#333',
  },
  currentWeightKg: {
    fontSize: 14,
    color: '#999',
  },
  bmiContainer: {
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    minWidth: 100,
  },
  bmiLabel: {
    fontSize: 12,
    color: '#666',
  },
  bmiValue: {
    fontSize: 28,
    fontWeight: 'bold',
  },
  bmiCategory: {
    fontSize: 12,
    fontWeight: '600',
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 15,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    gap: 8,
  },
  trendText: {
    fontSize: 14,
    fontWeight: '500',
  },
  progressCard: {
    backgroundColor: '#fff',
    marginHorizontal: 15,
    marginBottom: 15,
    padding: 20,
    borderRadius: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  progressTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  progressStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 15,
  },
  progressStat: {
    alignItems: 'center',
  },
  progressStatLabel: {
    fontSize: 12,
    color: '#666',
  },
  progressStatValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  progressBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  progressBarBg: {
    flex: 1,
    height: 8,
    backgroundColor: '#E8F5E9',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#4CAF50',
    borderRadius: 4,
  },
  progressPercent: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#4CAF50',
    minWidth: 45,
    textAlign: 'right',
  },
  actionsRow: {
    flexDirection: 'row',
    paddingHorizontal: 15,
    gap: 15,
    marginBottom: 15,
  },
  actionButton: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  actionButtonText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
    marginTop: 8,
  },
  section: {
    margin: 15,
    marginTop: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  viewAllText: {
    color: '#2196F3',
    fontWeight: '600',
  },
  photosScroll: {
    marginBottom: 10,
  },
  photoThumb: {
    width: 80,
    height: 100,
    marginRight: 10,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#e0e0e0',
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  photoTypeBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoTypeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  emptyCard: {
    backgroundColor: '#fff',
    padding: 40,
    borderRadius: 12,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    marginTop: 15,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 5,
  },
  logItem: {
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 10,
    marginBottom: 8,
  },
  logDate: {
    width: 80,
  },
  logDateText: {
    fontSize: 12,
    color: '#666',
  },
  logWeight: {
    flex: 1,
  },
  logWeightValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  logWeightKg: {
    fontSize: 12,
    color: '#999',
  },
  logBmi: {
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  logBmiText: {
    fontSize: 12,
    color: '#2196F3',
    fontWeight: '500',
  },
  modal: {
    justifyContent: 'flex-end',
    margin: 0,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '90%',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 20,
  },
  unitToggle: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 20,
    backgroundColor: '#f5f5f5',
    borderRadius: 25,
    padding: 4,
  },
  unitButton: {
    paddingHorizontal: 30,
    paddingVertical: 10,
    borderRadius: 20,
  },
  unitButtonActive: {
    backgroundColor: '#4CAF50',
  },
  unitText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '600',
  },
  unitTextActive: {
    color: '#fff',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
    gap: 12,
  },
  input: {
    flex: 1,
    fontSize: 18,
    color: '#333',
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 10,
  },
  heightRow: {
    flexDirection: 'row',
    gap: 15,
    marginBottom: 15,
  },
  heightInput: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 15,
  },
  smallInput: {
    flex: 1,
    fontSize: 18,
    color: '#333',
  },
  heightUnit: {
    fontSize: 16,
    color: '#666',
    marginLeft: 5,
  },
  submitButton: {
    backgroundColor: '#4CAF50',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  cancelButton: {
    padding: 15,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#999',
    fontSize: 16,
  },
  photoTypeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  photoTypeButton: {
    flex: 1,
    paddingVertical: 12,
    marginHorizontal: 5,
    borderRadius: 8,
    alignItems: 'center',
  },
  photoTypeButtonActive: {
    borderWidth: 0,
  },
  photoTypeButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  photoTypeButtonTextActive: {
    color: '#fff',
  },
  photoActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginVertical: 20,
  },
  photoActionButton: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    width: (width - 80) / 2,
  },
  photoActionText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
    marginTop: 10,
  },
  photoSection: {
    marginBottom: 20,
  },
  photoSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridPhoto: {
    width: (width - 60) / 3,
    backgroundColor: '#e0e0e0',
    borderRadius: 8,
    overflow: 'hidden',
  },
  gridPhotoImage: {
    width: '100%',
    aspectRatio: 3/4,
  },
  gridPhotoDate: {
    fontSize: 10,
    color: '#666',
    textAlign: 'center',
    paddingVertical: 4,
  },
  gridPhotoWeight: {
    fontSize: 10,
    color: '#4CAF50',
    textAlign: 'center',
    paddingBottom: 4,
    fontWeight: '600',
  },
});
