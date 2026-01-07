import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { foodAPI, foodLogAPI, streakAPI } from '../../utils/api';
import AdModal from '../../components/AdModal';
import adManager from '../../utils/adManager';
import Modal from 'react-native-modal';
import { useRouter } from 'expo-router';

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [dailySummary, setDailySummary] = useState<any>(null);
  const [foodLogs, setFoodLogs] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdModal, setShowAdModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedFood, setSelectedFood] = useState<any>(null);
  const [quantity, setQuantity] = useState('1');
  const [mealType, setMealType] = useState('snack');
  const [streaks, setStreaks] = useState<any>(null);

  useEffect(() => {
    loadUserData();
    checkAndShowAd();
    
    // Check for ads periodically
    const adInterval = setInterval(checkAndShowAd, 60000); // Check every minute
    
    return () => clearInterval(adInterval);
  }, []);

  const loadUserData = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      const guestMode = await AsyncStorage.getItem('guest_mode');
      
      if (userData) {
        const parsedUser = JSON.parse(userData);
        setUser(parsedUser);
        setIsGuest(parsedUser.is_guest === true || guestMode === 'true');
        
        // Only load data if not a guest
        if (!parsedUser.is_guest && guestMode !== 'true') {
          const userId = parsedUser.user_id || parsedUser.id;
          loadDailySummary(userId);
          loadFoodLogs(userId);
          loadStreaks(userId);
        }
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const loadStreaks = async (userId: string) => {
    try {
      const data = await streakAPI.getStreaks(userId);
      setStreaks(data);
    } catch (error) {
      console.error('Error loading streaks:', error);
    }
  };

  const handleResetCalories = () => {
    if (isGuest) {
      Alert.alert('Sign Up Required', 'Create an account to track and reset calories.');
      return;
    }
    
    Alert.alert(
      'Reset Today\'s Calories',
      'Are you sure you want to reset all food entries for today? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            try {
              const userId = user.user_id || user.id;
              await foodLogAPI.resetTodayCalories(userId);
              loadDailySummary(userId);
              loadFoodLogs(userId);
              Alert.alert('Success', 'Today\'s calories have been reset.');
            } catch (error) {
              Alert.alert('Error', 'Failed to reset calories');
            }
          },
        },
      ]
    );
  };

  const handleSignUp = async () => {
    // Clear guest mode and navigate to register
    await AsyncStorage.removeItem('guest_mode');
    await AsyncStorage.removeItem('user');
    router.replace('/(auth)/register');
  };

  const checkAndShowAd = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      if (userData) {
        const parsedUser = JSON.parse(userData);
        if (adManager.shouldShowAd(parsedUser.subscription_type)) {
          setShowAdModal(true);
        }
      }
    } catch (error) {
      console.error('Error checking ad:', error);
    }
  };

  const loadDailySummary = async (userId: string) => {
    try {
      const summary = await foodLogAPI.getDailySummary(userId);
      setDailySummary(summary);
    } catch (error) {
      console.error('Error loading summary:', error);
    }
  };

  const loadFoodLogs = async (userId: string) => {
    try {
      const logs = await foodLogAPI.getLogs(userId);
      setFoodLogs(logs);
    } catch (error) {
      console.error('Error loading logs:', error);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const results = await foodAPI.searchFoods(searchQuery);
      setSearchResults(results);
    } catch (error) {
      Alert.alert('Error', 'Failed to search foods');
    }
  };

  const handleSelectFood = (food: any) => {
    setSelectedFood(food);
    setQuantity('1');
    setMealType('snack');
    setShowAddModal(true);
  };

  const handleAddFood = async () => {
    if (!user || !selectedFood) return;

    try {
      await foodLogAPI.createLog({
        user_id: user.id,
        food_name: selectedFood.name,
        calories: selectedFood.calories,
        protein: selectedFood.protein,
        carbs: selectedFood.carbs,
        fat: selectedFood.fat,
        serving_size: selectedFood.serving_size,
        quantity: parseFloat(quantity) || 1,
        meal_type: mealType,
      });

      setShowAddModal(false);
      setSearchQuery('');
      setSearchResults([]);
      loadDailySummary(user.id);
      loadFoodLogs(user.id);
      Alert.alert('Success', 'Food added to your log!');
    } catch (error) {
      Alert.alert('Error', 'Failed to add food');
    }
  };

  const handleDeleteLog = async (logId: string) => {
    try {
      await foodLogAPI.deleteLog(logId);
      const userId = user.user_id || user.id;
      loadDailySummary(userId);
      loadFoodLogs(userId);
    } catch (error) {
      Alert.alert('Error', 'Failed to delete log');
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    if (user && !isGuest) {
      const userId = user.user_id || user.id;
      Promise.all([
        loadDailySummary(userId),
        loadFoodLogs(userId),
        loadStreaks(userId),
      ]).finally(() => setRefreshing(false));
    } else {
      setRefreshing(false);
    }
  }, [user, isGuest]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Guest Banner */}
        {isGuest && (
          <View style={styles.guestBanner}>
            <Ionicons name="information-circle" size={20} color="#fff" />
            <Text style={styles.guestBannerText}>You're browsing as a guest</Text>
            <TouchableOpacity style={styles.guestSignUpBtn} onPress={handleSignUp}>
              <Text style={styles.guestSignUpText}>Sign Up</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Streak Cards */}
        {!isGuest && streaks && (
          <View style={styles.streakContainer}>
            <View style={styles.streakCard}>
              <Ionicons name="flame" size={24} color="#FF6B35" />
              <Text style={styles.streakNumber}>{streaks.weight_loss_streak || 0}</Text>
              <Text style={styles.streakLabel}>Weight Streak</Text>
            </View>
            <View style={styles.streakCard}>
              <Ionicons name="fitness" size={24} color="#4CAF50" />
              <Text style={styles.streakNumber}>{streaks.workout_streak || 0}</Text>
              <Text style={styles.streakLabel}>Workout Streak</Text>
            </View>
          </View>
        )}

        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.brandContainer}>
              <Ionicons name="leaf" size={28} color="#fff" />
              <Text style={styles.brandText}>Lyfe</Text>
            </View>
            {!isGuest && (
              <TouchableOpacity style={styles.resetButton} onPress={handleResetCalories}>
                <Ionicons name="refresh" size={18} color="#fff" />
                <Text style={styles.resetButtonText}>Reset</Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.headerTitle}>Today's Calories</Text>
          {dailySummary && (
            <View style={styles.calorieCard}>
              <Text style={styles.calorieNumber}>{dailySummary.total_calories}</Text>
              <Text style={styles.calorieLabel}>calories</Text>
              <View style={styles.macrosContainer}>
                <View style={styles.macroItem}>
                  <Text style={styles.macroValue}>{dailySummary.total_protein}g</Text>
                  <Text style={styles.macroLabel}>Protein</Text>
                </View>
                <View style={styles.macroItem}>
                  <Text style={styles.macroValue}>{dailySummary.total_carbs}g</Text>
                  <Text style={styles.macroLabel}>Carbs</Text>
                </View>
                <View style={styles.macroItem}>
                  <Text style={styles.macroValue}>{dailySummary.total_fat}g</Text>
                  <Text style={styles.macroLabel}>Fat</Text>
                </View>
              </View>
            </View>
          )}
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActionsContainer}>
          <Text style={styles.quickActionsTitle}>Quick Actions</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.quickActionsScroll}>
            <TouchableOpacity style={[styles.quickAction, { backgroundColor: '#4CAF50' }]} onPress={() => router.push('/(tabs)/scanner')}>
              <Ionicons name="camera" size={24} color="#fff" />
              <Text style={styles.quickActionText}>Scan Meal</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.quickAction, { backgroundColor: '#2196F3' }]} onPress={() => router.push('/(tabs)/ai-chat')}>
              <Ionicons name="chatbubbles" size={24} color="#fff" />
              <Text style={styles.quickActionText}>AI Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.quickAction, { backgroundColor: '#00BCD4' }]} onPress={() => router.push('/(tabs)/water')}>
              <Ionicons name="water" size={24} color="#fff" />
              <Text style={styles.quickActionText}>Water</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.quickAction, { backgroundColor: '#FF9800' }]} onPress={() => router.push('/(tabs)/weight')}>
              <Ionicons name="scale" size={24} color="#fff" />
              <Text style={styles.quickActionText}>Weight</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.quickAction, { backgroundColor: '#9C27B0' }]} onPress={() => router.push('/(tabs)/activity')}>
              <Ionicons name="footsteps" size={24} color="#fff" />
              <Text style={styles.quickActionText}>Activity</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.quickAction, { backgroundColor: '#f44336' }]} onPress={() => router.push('/(tabs)/exercise')}>
              <Ionicons name="fitness" size={24} color="#fff" />
              <Text style={styles.quickActionText}>Exercise</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Add Food</Text>
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#999" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search for food..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearch}
            />
            <TouchableOpacity onPress={handleSearch} style={styles.searchButton}>
              <Text style={styles.searchButtonText}>Search</Text>
            </TouchableOpacity>
          </View>

          {searchResults.length > 0 && (
            <View style={styles.resultsContainer}>
              {searchResults.map((food, index) => (
                <TouchableOpacity
                  key={index}
                  style={styles.resultItem}
                  onPress={() => handleSelectFood(food)}
                >
                  <View style={styles.resultInfo}>
                    <Text style={styles.resultName}>{food.name}</Text>
                    <Text style={styles.resultDetail}>
                      {food.calories} cal • {food.serving_size}
                      {food.restaurant && ` • ${food.restaurant}`}
                    </Text>
                  </View>
                  <Ionicons name="add-circle" size={24} color="#2196F3" />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Today's Log</Text>
          {foodLogs.length === 0 ? (
            <Text style={styles.emptyText}>No foods logged today</Text>
          ) : (
            foodLogs.map((log, index) => (
              <View key={index} style={styles.logItem}>
                <View style={styles.logInfo}>
                  <Text style={styles.logName}>{log.food_name}</Text>
                  <Text style={styles.logDetail}>
                    {(log.calories * log.quantity).toFixed(0)} cal • x{log.quantity} • {log.meal_type}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => handleDeleteLog(log.id)}>
                  <Ionicons name="trash" size={20} color="#f44336" />
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Add Food Modal */}
      <Modal
        isVisible={showAddModal}
        onBackdropPress={() => setShowAddModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Add to Log</Text>
          {selectedFood && (
            <>
              <Text style={styles.modalFoodName}>{selectedFood.name}</Text>
              <Text style={styles.modalFoodInfo}>
                {selectedFood.calories} cal • {selectedFood.serving_size}
              </Text>

              <View style={styles.modalInput}>
                <Text style={styles.modalLabel}>Quantity:</Text>
                <TextInput
                  style={styles.quantityInput}
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="numeric"
                />
              </View>

              <View style={styles.modalInput}>
                <Text style={styles.modalLabel}>Meal Type:</Text>
                <View style={styles.mealTypeContainer}>
                  {['breakfast', 'lunch', 'dinner', 'snack'].map((type) => (
                    <TouchableOpacity
                      key={type}
                      style={[
                        styles.mealTypeButton,
                        mealType === type && styles.mealTypeButtonActive,
                      ]}
                      onPress={() => setMealType(type)}
                    >
                      <Text
                        style={[
                          styles.mealTypeText,
                          mealType === type && styles.mealTypeTextActive,
                        ]}
                      >
                        {type}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <TouchableOpacity style={styles.addButton} onPress={handleAddFood}>
                <Text style={styles.addButtonText}>Add Food</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </Modal>

      {/* Ad Modal */}
      <AdModal
        visible={showAdModal}
        onClose={() => setShowAdModal(false)}
        subscriptionType={user?.subscription_type || 'free'}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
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
  },
  guestSignUpBtn: {
    backgroundColor: '#fff',
    paddingHorizontal: 15,
    paddingVertical: 6,
    borderRadius: 15,
  },
  guestSignUpText: {
    color: '#FF9800',
    fontWeight: '600',
    fontSize: 12,
  },
  streakContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 15,
    backgroundColor: '#fff',
    marginHorizontal: 15,
    marginTop: 15,
    borderRadius: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  streakCard: {
    alignItems: 'center',
    padding: 10,
  },
  streakNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginVertical: 5,
  },
  streakLabel: {
    fontSize: 12,
    color: '#666',
    textTransform: 'uppercase',
  },
  quickActionsContainer: {
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  quickActionsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  quickActionsScroll: {
    marginLeft: -5,
  },
  quickAction: {
    width: 80,
    height: 80,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 5,
  },
  quickActionText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 5,
    textAlign: 'center',
  },
  header: {
    backgroundColor: '#2196F3',
    padding: 20,
    paddingBottom: 30,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginLeft: 8,
    letterSpacing: 1,
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
    gap: 5,
  },
  resetButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 15,
  },
  calorieCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    alignItems: 'center',
  },
  calorieNumber: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#2196F3',
  },
  calorieLabel: {
    fontSize: 16,
    color: '#666',
    marginBottom: 20,
  },
  macrosContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
  },
  macroItem: {
    alignItems: 'center',
  },
  macroValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  macroLabel: {
    fontSize: 12,
    color: '#999',
    marginTop: 5,
  },
  section: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 15,
    marginBottom: 15,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    height: 50,
    fontSize: 16,
  },
  searchButton: {
    backgroundColor: '#2196F3',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 8,
  },
  searchButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  resultsContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    overflow: 'hidden',
  },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  resultInfo: {
    flex: 1,
  },
  resultName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  resultDetail: {
    fontSize: 14,
    color: '#666',
  },
  emptyText: {
    textAlign: 'center',
    color: '#999',
    fontSize: 16,
    marginTop: 20,
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },
  logInfo: {
    flex: 1,
  },
  logName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  logDetail: {
    fontSize: 14,
    color: '#666',
  },
  modal: {
    justifyContent: 'flex-end',
    margin: 0,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 30,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
  },
  modalFoodName: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  modalFoodInfo: {
    fontSize: 16,
    color: '#666',
    marginBottom: 20,
  },
  modalInput: {
    marginBottom: 20,
  },
  modalLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  quantityInput: {
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    padding: 15,
    fontSize: 16,
  },
  mealTypeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  mealTypeButton: {
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 8,
  },
  mealTypeButtonActive: {
    backgroundColor: '#2196F3',
  },
  mealTypeText: {
    color: '#666',
    textTransform: 'capitalize',
  },
  mealTypeTextActive: {
    color: '#fff',
    fontWeight: 'bold',
  },
  addButton: {
    backgroundColor: '#2196F3',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});
