import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import Modal from 'react-native-modal';
import { streakAPI, workoutAPI } from '../../utils/api';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';

export default function Exercise() {
  const [user, setUser] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [exerciseLogs, setExerciseLogs] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<any>(null);
  const [duration, setDuration] = useState('30');
  const [workoutStreak, setWorkoutStreak] = useState(0);
  const [recommendations, setRecommendations] = useState<any>(null);
  const [isPremium, setIsPremium] = useState(false);

  useEffect(() => {
    loadUser();
    loadCategories();
  }, []);

  const loadUser = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      if (userData) {
        const parsedUser = JSON.parse(userData);
        setUser(parsedUser);
        setIsPremium(['monthly', 'yearly', 'trial'].includes(parsedUser.subscription_type));
        const userId = parsedUser.user_id || parsedUser.id;
        loadExerciseLogs(userId);
        loadSummary(userId);
        loadStreaks(userId);
        loadRecommendations(userId);
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const loadStreaks = async (userId: string) => {
    try {
      const data = await streakAPI.getStreaks(userId);
      setWorkoutStreak(data.workout_streak || 0);
    } catch (error) {
      console.error('Error loading streaks:', error);
    }
  };

  const loadRecommendations = async (userId: string) => {
    try {
      const data = await workoutAPI.getRecommendations(userId);
      setRecommendations(data);
      setIsPremium(data.is_premium);
    } catch (error) {
      console.error('Error loading recommendations:', error);
    }
  };

  const handleDailyCheckIn = async () => {
    if (!user) return;
    try {
      const userId = user.user_id || user.id;
      const result = await streakAPI.checkIn(userId, 'workout');
      setWorkoutStreak(result.streak);
      Alert.alert('🎉 Check-in Complete!', `Workout streak: ${result.streak} days!`);
    } catch (error) {
      Alert.alert('Error', 'Failed to check in');
    }
  };

  const loadCategories = async () => {
    try {
      const response = await axios.get(`${API_URL}/exercises/categories`);
      setCategories(response.data);
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  };

  const loadExerciseLogs = async (userId: string) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      const response = await axios.get(`${API_URL}/exercise-logs/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setExerciseLogs(response.data);
    } catch (error) {
      console.error('Error loading logs:', error);
    }
  };

  const loadSummary = async (userId: string) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      const response = await axios.get(`${API_URL}/exercise-logs/${userId}/summary`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setSummary(response.data);
    } catch (error) {
      console.error('Error loading summary:', error);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const response = await axios.get(`${API_URL}/exercises/search`, {
        params: { query: searchQuery }
      });
      setSearchResults(response.data);
    } catch (error) {
      Alert.alert('Error', 'Failed to search exercises');
    }
  };

  const handleCategoryPress = async (category: string) => {
    try {
      const response = await axios.get(`${API_URL}/exercises/category/${category}`);
      setSearchResults(response.data);
    } catch (error) {
      Alert.alert('Error', 'Failed to load category');
    }
  };

  const handleSelectExercise = (exercise: any) => {
    setSelectedExercise(exercise);
    setDuration('30');
    setShowAddModal(true);
  };

  const handleAddExercise = async () => {
    if (!user || !selectedExercise) return;

    try {
      const token = await AsyncStorage.getItem('session_token');
      const userId = user.user_id || user.id;
      await axios.post(
        `${API_URL}/exercise-logs`,
        {
          user_id: userId,
          exercise_name: selectedExercise.name,
          duration_minutes: parseFloat(duration),
          calories_per_minute: selectedExercise.calories_per_minute,
          category: selectedExercise.category,
          intensity: selectedExercise.intensity,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setShowAddModal(false);
      setSearchQuery('');
      setSearchResults([]);
      loadExerciseLogs(userId);
      loadSummary(userId);
      Alert.alert('Success', 'Exercise logged!');
    } catch (error) {
      Alert.alert('Error', 'Failed to add exercise');
    }
  };

  const getIntensityColor = (intensity: string) => {
    switch (intensity) {
      case 'high': return '#f44336';
      case 'moderate': return '#FF9800';
      case 'low': return '#4CAF50';
      default: return '#999';
    }
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'hard': return '#f44336';
      case 'medium': return '#FF9800';
      case 'easy': return '#4CAF50';
      default: return '#999';
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView>
        {/* Workout Streak Card */}
        <View style={styles.streakHeader}>
          <View style={styles.streakInfo}>
            <Ionicons name="fitness" size={30} color="#4CAF50" />
            <View style={styles.streakTextContainer}>
              <Text style={styles.streakNumber}>{workoutStreak}</Text>
              <Text style={styles.streakLabel}>Day Streak</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.checkInButton} onPress={handleDailyCheckIn}>
            <Ionicons name="checkmark-circle" size={20} color="#fff" />
            <Text style={styles.checkInText}>Check In</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.header}>
          <Text style={styles.headerTitle}>Calories Burned</Text>
          {summary && (
            <View style={styles.summaryCard}>
              <View style={styles.calorieRow}>
                <Ionicons name="flame" size={40} color="#FF5722" />
                <View style={styles.calorieInfo}>
                  <Text style={styles.calorieNumber}>{summary.total_calories_burned}</Text>
                  <Text style={styles.calorieLabel}>calories burned</Text>
                </View>
              </View>
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{summary.total_duration_minutes}</Text>
                  <Text style={styles.statLabel}>minutes</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{summary.exercises_count}</Text>
                  <Text style={styles.statLabel}>exercises</Text>
                </View>
              </View>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Find Exercise</Text>
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#999" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search exercises..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearch}
            />
            <TouchableOpacity onPress={handleSearch} style={styles.searchButton}>
              <Text style={styles.searchButtonText}>Search</Text>
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
            {categories.map((category, index) => (
              <TouchableOpacity
                key={index}
                style={styles.categoryChip}
                onPress={() => handleCategoryPress(category)}
              >
                <Text style={styles.categoryText}>{category}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {searchResults.length > 0 && (
            <View style={styles.resultsContainer}>
              {searchResults.map((exercise, index) => (
                <TouchableOpacity
                  key={index}
                  style={styles.resultItem}
                  onPress={() => handleSelectExercise(exercise)}
                >
                  <View style={styles.resultInfo}>
                    <Text style={styles.resultName}>{exercise.name}</Text>
                    <View style={styles.resultDetails}>
                      <View
                        style={[
                          styles.intensityBadge,
                          { backgroundColor: getIntensityColor(exercise.intensity) },
                        ]}
                      >
                        <Text style={styles.intensityText}>{exercise.intensity}</Text>
                      </View>
                      <Text style={styles.resultCalories}>
                        {exercise.calories_per_minute} cal/min
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="add-circle" size={28} color="#2196F3" />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Workout Recommendations Section */}
        {recommendations && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recommended Workouts</Text>
            
            {/* Basic Workouts (Free) */}
            {recommendations.basic?.map((workout: any, index: number) => (
              <View key={`basic-${index}`} style={styles.workoutCard}>
                <View style={styles.workoutHeader}>
                  <Text style={styles.workoutName}>{workout.name}</Text>
                  <View style={[styles.difficultyBadge, { backgroundColor: getDifficultyColor(workout.difficulty) }]}>
                    <Text style={styles.difficultyText}>{workout.difficulty}</Text>
                  </View>
                </View>
                <View style={styles.workoutStats}>
                  <View style={styles.workoutStat}>
                    <Ionicons name="time-outline" size={16} color="#666" />
                    <Text style={styles.workoutStatText}>{workout.duration} min</Text>
                  </View>
                  <View style={styles.workoutStat}>
                    <Ionicons name="flame-outline" size={16} color="#FF5722" />
                    <Text style={styles.workoutStatText}>{workout.calories} cal</Text>
                  </View>
                </View>
                <View style={styles.workoutExercises}>
                  {workout.exercises.map((ex: string, i: number) => (
                    <Text key={i} style={styles.workoutExercise}>• {ex}</Text>
                  ))}
                </View>
              </View>
            ))}

            {/* Premium Workouts */}
            {recommendations.premium?.length > 0 && (
              <>
                <View style={styles.premiumHeader}>
                  <Ionicons name="star" size={18} color="#FFD700" />
                  <Text style={styles.premiumTitle}>
                    {isPremium ? 'Premium Workouts' : 'Unlock Premium Workouts'}
                  </Text>
                </View>
                {recommendations.premium.map((workout: any, index: number) => (
                  <View 
                    key={`premium-${index}`} 
                    style={[styles.workoutCard, workout.locked && styles.lockedCard]}
                  >
                    {workout.locked && (
                      <View style={styles.lockedOverlay}>
                        <Ionicons name="lock-closed" size={24} color="#fff" />
                        <Text style={styles.lockedText}>Premium</Text>
                      </View>
                    )}
                    <View style={styles.workoutHeader}>
                      <Text style={[styles.workoutName, workout.locked && styles.lockedName]}>{workout.name}</Text>
                      <View style={[styles.difficultyBadge, { backgroundColor: getDifficultyColor(workout.difficulty) }]}>
                        <Text style={styles.difficultyText}>{workout.difficulty}</Text>
                      </View>
                    </View>
                    <View style={styles.workoutStats}>
                      <View style={styles.workoutStat}>
                        <Ionicons name="time-outline" size={16} color="#666" />
                        <Text style={styles.workoutStatText}>{workout.duration} min</Text>
                      </View>
                      <View style={styles.workoutStat}>
                        <Ionicons name="flame-outline" size={16} color="#FF5722" />
                        <Text style={styles.workoutStatText}>{workout.calories} cal</Text>
                      </View>
                      {workout.sets && (
                        <View style={styles.workoutStat}>
                          <Ionicons name="repeat-outline" size={16} color="#2196F3" />
                          <Text style={styles.workoutStatText}>{workout.sets} sets</Text>
                        </View>
                      )}
                    </View>
                    {!workout.locked && (
                      <View style={styles.workoutExercises}>
                        {workout.exercises.map((ex: string, i: number) => (
                          <Text key={i} style={styles.workoutExercise}>• {ex}</Text>
                        ))}
                      </View>
                    )}
                  </View>
                ))}
              </>
            )}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Today's Activity</Text>
          {exerciseLogs.length === 0 ? (
            <Text style={styles.emptyText}>No exercises logged today</Text>
          ) : (
            exerciseLogs.map((log, index) => (
              <View key={index} style={styles.logItem}>
                <View style={styles.logIcon}>
                  <Ionicons name="fitness" size={24} color="#2196F3" />
                </View>
                <View style={styles.logInfo}>
                  <Text style={styles.logName}>{log.exercise_name}</Text>
                  <Text style={styles.logDetail}>
                    {log.duration_minutes} min • {log.calories_burned.toFixed(0)} cal burned
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <Modal
        isVisible={showAddModal}
        onBackdropPress={() => setShowAddModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Log Exercise</Text>
          {selectedExercise && (
            <>
              <Text style={styles.modalExerciseName}>{selectedExercise.name}</Text>
              <Text style={styles.modalExerciseInfo}>
                {selectedExercise.calories_per_minute} calories/minute • {selectedExercise.intensity}
              </Text>

              <View style={styles.modalInput}>
                <Text style={styles.modalLabel}>Duration (minutes):</Text>
                <TextInput
                  style={styles.durationInput}
                  value={duration}
                  onChangeText={setDuration}
                  keyboardType="numeric"
                  placeholder="30"
                />
              </View>

              <View style={styles.caloriePreview}>
                <Text style={styles.previewLabel}>Calories to burn:</Text>
                <Text style={styles.previewValue}>
                  {(parseFloat(duration || '0') * selectedExercise.calories_per_minute).toFixed(0)}
                </Text>
              </View>

              <TouchableOpacity style={styles.addButton} onPress={handleAddExercise}>
                <Text style={styles.addButtonText}>Log Exercise</Text>
              </TouchableOpacity>
            </>
          )}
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
  streakHeader: {
    backgroundColor: '#fff',
    margin: 15,
    padding: 15,
    borderRadius: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  streakInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  streakTextContainer: {
    marginLeft: 15,
  },
  streakNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
  },
  streakLabel: {
    fontSize: 12,
    color: '#666',
  },
  checkInButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 5,
  },
  checkInText: {
    color: '#fff',
    fontWeight: '600',
  },
  header: {
    backgroundColor: '#2196F3',
    padding: 20,
    paddingBottom: 30,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 15,
  },
  summaryCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
  },
  calorieRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  calorieInfo: {
    marginLeft: 15,
  },
  calorieNumber: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#FF5722',
  },
  calorieLabel: {
    fontSize: 14,
    color: '#666',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  statLabel: {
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
  categoryScroll: {
    marginBottom: 15,
  },
  categoryChip: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#2196F3',
  },
  categoryText: {
    color: '#2196F3',
    fontWeight: '600',
    textTransform: 'capitalize',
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
  resultDetails: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  intensityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    marginRight: 10,
  },
  intensityText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  resultCalories: {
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
  logIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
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
  modalExerciseName: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  modalExerciseInfo: {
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
  durationInput: {
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    padding: 15,
    fontSize: 18,
    fontWeight: 'bold',
  },
  caloriePreview: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    padding: 15,
    borderRadius: 10,
    marginBottom: 20,
  },
  previewLabel: {
    fontSize: 16,
    color: '#F57C00',
    fontWeight: '600',
  },
  previewValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FF5722',
  },
  addButton: {
    backgroundColor: '#2196F3',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  addButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  // Workout Recommendation Styles
  workoutCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  workoutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  workoutName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  difficultyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  difficultyText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  workoutStats: {
    flexDirection: 'row',
    gap: 15,
    marginBottom: 10,
  },
  workoutStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  workoutStatText: {
    fontSize: 13,
    color: '#666',
  },
  workoutExercises: {
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingTop: 10,
  },
  workoutExercise: {
    fontSize: 13,
    color: '#555',
    marginBottom: 3,
  },
  premiumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 15,
    marginBottom: 10,
  },
  premiumTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  lockedCard: {
    opacity: 0.7,
    position: 'relative',
  },
  lockedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  lockedText: {
    color: '#fff',
    fontWeight: '600',
    marginTop: 5,
  },
  lockedName: {
    color: '#666',
  },
});
