import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import axios from 'axios';
import Modal from 'react-native-modal';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';

export default function Activity() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [todaySteps, setTodaySteps] = useState(0);
  const [todayMiles, setTodayMiles] = useState(0);
  const [todayDuration, setTodayDuration] = useState(0);
  const [records, setRecords] = useState<any>({});
  const [stepsStreak, setStepsStreak] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddStepsModal, setShowAddStepsModal] = useState(false);
  const [showAddMilesModal, setShowAddMilesModal] = useState(false);
  const [stepsInput, setStepsInput] = useState('');
  const [milesInput, setMilesInput] = useState('');
  const [durationInput, setDurationInput] = useState('');
  const [activityType, setActivityType] = useState('walk');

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
          loadTodayData(userId);
          loadRecords(userId);
          loadStreaks(userId);
        }
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const getAuthToken = async () => {
    return await AsyncStorage.getItem('session_token');
  };

  const loadTodayData = async (userId: string) => {
    try {
      const token = await getAuthToken();
      
      // Load steps
      const stepsRes = await axios.get(`${API_URL}/steps/${userId}/today`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setTodaySteps(stepsRes.data.steps || 0);
      
      // Load miles
      const milesRes = await axios.get(`${API_URL}/miles/${userId}/today`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setTodayMiles(milesRes.data.miles || 0);
      setTodayDuration(milesRes.data.duration_minutes || 0);
    } catch (error) {
      console.error('Error loading today data:', error);
    }
  };

  const loadRecords = async (userId: string) => {
    try {
      const token = await getAuthToken();
      const res = await axios.get(`${API_URL}/records/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setRecords(res.data.records || {});
    } catch (error) {
      console.error('Error loading records:', error);
    }
  };

  const loadStreaks = async (userId: string) => {
    try {
      const token = await getAuthToken();
      const res = await axios.get(`${API_URL}/streaks/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setStepsStreak(res.data.steps_streak || 0);
    } catch (error) {
      console.error('Error loading streaks:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    if (user && !isGuest) {
      const userId = user.user_id || user.id;
      await Promise.all([
        loadTodayData(userId),
        loadRecords(userId),
        loadStreaks(userId),
      ]);
    }
    setRefreshing(false);
  };

  const handleAddSteps = async () => {
    if (!stepsInput || isNaN(parseInt(stepsInput))) {
      Alert.alert('Error', 'Please enter a valid number of steps');
      return;
    }

    try {
      const token = await getAuthToken();
      const userId = user.user_id || user.id;
      
      const res = await axios.post(`${API_URL}/steps`, {
        user_id: userId,
        steps: parseInt(stepsInput)
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setTodaySteps(res.data.total_today);
      setStepsInput('');
      setShowAddStepsModal(false);
      loadRecords(userId);
      loadStreaks(userId);
      Alert.alert('Success', `${stepsInput} steps added!`);
    } catch (error) {
      Alert.alert('Error', 'Failed to add steps');
    }
  };

  const handleAddMiles = async () => {
    if (!milesInput || isNaN(parseFloat(milesInput))) {
      Alert.alert('Error', 'Please enter valid miles');
      return;
    }

    try {
      const token = await getAuthToken();
      const userId = user.user_id || user.id;
      
      const res = await axios.post(`${API_URL}/miles`, {
        user_id: userId,
        miles: parseFloat(milesInput),
        activity_type: activityType,
        duration_minutes: parseInt(durationInput) || 0
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setTodayMiles(res.data.total_today);
      setMilesInput('');
      setDurationInput('');
      setShowAddMilesModal(false);
      loadRecords(userId);
      Alert.alert('Success', `${milesInput} miles logged!`);
    } catch (error) {
      Alert.alert('Error', 'Failed to add miles');
    }
  };

  const promptSignUp = () => {
    Alert.alert(
      'Sign Up Required',
      'Create a free account to track your activity and set records!',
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

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Activity</Text>
          <Text style={styles.headerSubtitle}>Steps, Miles & Records</Text>
        </View>

        {/* Guest Banner */}
        {isGuest && (
          <TouchableOpacity style={styles.guestBanner} onPress={promptSignUp}>
            <Ionicons name="footsteps" size={20} color="#fff" />
            <Text style={styles.guestBannerText}>Sign up to track your activity</Text>
            <View style={styles.signUpBadge}>
              <Text style={styles.signUpBadgeText}>Free</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Steps Streak */}
        {!isGuest && (
          <View style={styles.streakCard}>
            <Ionicons name="flame" size={30} color="#FF6B35" />
            <Text style={styles.streakNumber}>{stepsStreak}</Text>
            <Text style={styles.streakLabel}>Day Steps Streak</Text>
          </View>
        )}

        {/* Today's Stats */}
        <View style={styles.statsRow}>
          <TouchableOpacity 
            style={[styles.statCard, { backgroundColor: '#E3F2FD' }]}
            onPress={() => isGuest ? promptSignUp() : setShowAddStepsModal(true)}
          >
            <Ionicons name="footsteps" size={32} color="#2196F3" />
            <Text style={styles.statNumber}>{todaySteps.toLocaleString()}</Text>
            <Text style={styles.statLabel}>Steps Today</Text>
            <View style={styles.addButton}>
              <Ionicons name="add" size={20} color="#2196F3" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.statCard, { backgroundColor: '#FFF3E0' }]}
            onPress={() => isGuest ? promptSignUp() : setShowAddMilesModal(true)}
          >
            <Ionicons name="map" size={32} color="#FF9800" />
            <Text style={styles.statNumber}>{todayMiles.toFixed(2)}</Text>
            <Text style={styles.statLabel}>Miles Today</Text>
            <View style={styles.addButton}>
              <Ionicons name="add" size={20} color="#FF9800" />
            </View>
          </TouchableOpacity>
        </View>

        {/* Duration */}
        <View style={styles.durationCard}>
          <Ionicons name="time" size={24} color="#4CAF50" />
          <Text style={styles.durationText}>{todayDuration} min active today</Text>
        </View>

        {/* Personal Records */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🏆 Personal Records</Text>
          
          <View style={styles.recordCard}>
            <View style={styles.recordIcon}>
              <Ionicons name="footsteps" size={24} color="#2196F3" />
            </View>
            <View style={styles.recordInfo}>
              <Text style={styles.recordLabel}>Most Steps (Day)</Text>
              <Text style={styles.recordValue}>
                {records.steps?.value?.toLocaleString() || '0'} steps
              </Text>
              <Text style={styles.recordDate}>{records.steps?.date || 'No record yet'}</Text>
            </View>
            {records.steps && <Ionicons name="trophy" size={24} color="#FFD700" />}
          </View>

          <View style={styles.recordCard}>
            <View style={styles.recordIcon}>
              <Ionicons name="map" size={24} color="#FF9800" />
            </View>
            <View style={styles.recordInfo}>
              <Text style={styles.recordLabel}>Most Miles (Day)</Text>
              <Text style={styles.recordValue}>
                {records.miles?.value?.toFixed(2) || '0'} miles
              </Text>
              <Text style={styles.recordDate}>{records.miles?.date || 'No record yet'}</Text>
            </View>
            {records.miles && <Ionicons name="trophy" size={24} color="#FFD700" />}
          </View>

          <View style={styles.recordCard}>
            <View style={styles.recordIcon}>
              <Ionicons name="flame" size={24} color="#f44336" />
            </View>
            <View style={styles.recordInfo}>
              <Text style={styles.recordLabel}>Most Calories Burned (Day)</Text>
              <Text style={styles.recordValue}>
                {records.calories_burned?.value?.toLocaleString() || '0'} cal
              </Text>
              <Text style={styles.recordDate}>{records.calories_burned?.date || 'No record yet'}</Text>
            </View>
            {records.calories_burned && <Ionicons name="trophy" size={24} color="#FFD700" />}
          </View>
        </View>

        {/* Quick Log Buttons */}
        <View style={styles.quickActions}>
          <TouchableOpacity 
            style={styles.quickButton}
            onPress={() => isGuest ? promptSignUp() : setShowAddStepsModal(true)}
          >
            <Ionicons name="footsteps" size={24} color="#fff" />
            <Text style={styles.quickButtonText}>Log Steps</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.quickButton, { backgroundColor: '#FF9800' }]}
            onPress={() => isGuest ? promptSignUp() : setShowAddMilesModal(true)}
          >
            <Ionicons name="walk" size={24} color="#fff" />
            <Text style={styles.quickButtonText}>Log Walk/Run</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Add Steps Modal */}
      <Modal
        isVisible={showAddStepsModal}
        onBackdropPress={() => setShowAddStepsModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Log Steps</Text>
          
          <View style={styles.inputContainer}>
            <Ionicons name="footsteps" size={24} color="#2196F3" />
            <TextInput
              style={styles.input}
              placeholder="Number of steps"
              keyboardType="numeric"
              value={stepsInput}
              onChangeText={setStepsInput}
            />
          </View>

          <View style={styles.presetRow}>
            {[1000, 2500, 5000, 10000].map((val) => (
              <TouchableOpacity
                key={val}
                style={styles.presetButton}
                onPress={() => setStepsInput(String(val))}
              >
                <Text style={styles.presetText}>{val.toLocaleString()}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={styles.submitButton} onPress={handleAddSteps}>
            <Text style={styles.submitButtonText}>Add Steps</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelButton} onPress={() => setShowAddStepsModal(false)}>
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Add Miles Modal */}
      <Modal
        isVisible={showAddMilesModal}
        onBackdropPress={() => setShowAddMilesModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Log Miles</Text>
          
          <View style={styles.activityTypeRow}>
            {['walk', 'run'].map((type) => (
              <TouchableOpacity
                key={type}
                style={[
                  styles.activityTypeButton,
                  activityType === type && styles.activityTypeSelected
                ]}
                onPress={() => setActivityType(type)}
              >
                <Ionicons 
                  name={type === 'walk' ? 'walk' : 'bicycle'} 
                  size={24} 
                  color={activityType === type ? '#fff' : '#666'} 
                />
                <Text style={[
                  styles.activityTypeText,
                  activityType === type && styles.activityTypeTextSelected
                ]}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.inputContainer}>
            <Ionicons name="map" size={24} color="#FF9800" />
            <TextInput
              style={styles.input}
              placeholder="Miles"
              keyboardType="decimal-pad"
              value={milesInput}
              onChangeText={setMilesInput}
            />
          </View>

          <View style={styles.inputContainer}>
            <Ionicons name="time" size={24} color="#4CAF50" />
            <TextInput
              style={styles.input}
              placeholder="Duration (minutes)"
              keyboardType="numeric"
              value={durationInput}
              onChangeText={setDurationInput}
            />
          </View>

          <View style={styles.presetRow}>
            {[0.5, 1, 2, 5].map((val) => (
              <TouchableOpacity
                key={val}
                style={styles.presetButton}
                onPress={() => setMilesInput(String(val))}
              >
                <Text style={styles.presetText}>{val} mi</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={[styles.submitButton, { backgroundColor: '#FF9800' }]} onPress={handleAddMiles}>
            <Text style={styles.submitButtonText}>Log Activity</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelButton} onPress={() => setShowAddMilesModal(false)}>
            <Text style={styles.cancelButtonText}>Cancel</Text>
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
    padding: 20,
    paddingBottom: 25,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 5,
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
  streakCard: {
    backgroundColor: '#fff',
    margin: 15,
    padding: 20,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  streakNumber: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#333',
  },
  streakLabel: {
    fontSize: 14,
    color: '#666',
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: 15,
    gap: 15,
  },
  statCard: {
    flex: 1,
    padding: 20,
    borderRadius: 15,
    alignItems: 'center',
    position: 'relative',
  },
  statNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 10,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
  },
  addButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: '#fff',
    borderRadius: 15,
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  durationCard: {
    backgroundColor: '#E8F5E9',
    margin: 15,
    padding: 15,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  durationText: {
    fontSize: 16,
    color: '#4CAF50',
    fontWeight: '500',
  },
  section: {
    margin: 15,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  recordCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  recordIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  recordInfo: {
    flex: 1,
  },
  recordLabel: {
    fontSize: 12,
    color: '#666',
  },
  recordValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  recordDate: {
    fontSize: 11,
    color: '#999',
    marginTop: 2,
  },
  quickActions: {
    flexDirection: 'row',
    padding: 15,
    gap: 15,
    marginBottom: 20,
  },
  quickButton: {
    flex: 1,
    backgroundColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 15,
    borderRadius: 12,
    gap: 10,
  },
  quickButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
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
    paddingBottom: 40,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 20,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
    gap: 15,
  },
  input: {
    flex: 1,
    fontSize: 18,
    color: '#333',
  },
  presetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  presetButton: {
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 20,
  },
  presetText: {
    color: '#2196F3',
    fontWeight: '600',
  },
  activityTypeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 15,
    marginBottom: 20,
  },
  activityTypeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 25,
    paddingVertical: 12,
    borderRadius: 25,
    backgroundColor: '#f5f5f5',
    gap: 8,
  },
  activityTypeSelected: {
    backgroundColor: '#FF9800',
  },
  activityTypeText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '600',
  },
  activityTypeTextSelected: {
    color: '#fff',
  },
  submitButton: {
    backgroundColor: '#2196F3',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 10,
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
});
