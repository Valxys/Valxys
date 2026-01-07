import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Calendar } from 'react-native-calendars';
import { useRouter } from 'expo-router';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';

interface DayData {
  date: string;
  calories_eaten: number;
  calories_burned: number;
  water_ml: number;
  workouts: any[];
  foods: any[];
  weight?: number;
}

export default function CalendarScreen() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [markedDates, setMarkedDates] = useState<any>({});
  const [dayData, setDayData] = useState<DayData | null>(null);
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('day');
  const [weekData, setWeekData] = useState<DayData[]>([]);
  const [monthSummary, setMonthSummary] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadUser();
  }, []);

  useEffect(() => {
    if (user && !isGuest) {
      loadCalendarData();
    }
  }, [user, selectedDate, viewMode, isGuest]);

  const loadUser = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      const guestMode = await AsyncStorage.getItem('guest_mode');
      if (userData) {
        const parsedUser = JSON.parse(userData);
        setUser(parsedUser);
        setIsGuest(parsedUser.is_guest === true || guestMode === 'true');
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const promptSignUp = () => {
    Alert.alert(
      'Sign Up Required',
      'Create a free account to track and view your history. Your data will be saved automatically!',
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

  const getAuthToken = async () => {
    return await AsyncStorage.getItem('session_token');
  };

  const loadCalendarData = async () => {
    if (!user || user.is_guest) return;
    
    setLoading(true);
    const userId = user.user_id || user.id;
    const token = await getAuthToken();

    try {
      // Load data for selected date
      const response = await axios.get(`${API_URL}/calendar/${userId}/day/${selectedDate}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDayData(response.data);

      // Load marked dates for the month
      const month = selectedDate.substring(0, 7);
      const markedResponse = await axios.get(`${API_URL}/calendar/${userId}/month/${month}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const marks: any = {};
      markedResponse.data.days.forEach((day: any) => {
        marks[day.date] = {
          marked: true,
          dotColor: day.calories_eaten > 0 ? '#4CAF50' : '#ccc',
          selected: day.date === selectedDate,
          selectedColor: '#2196F3',
        };
      });
      marks[selectedDate] = { ...marks[selectedDate], selected: true, selectedColor: '#2196F3' };
      setMarkedDates(marks);
      setMonthSummary(markedResponse.data.summary);

      // Load week data if in week view
      if (viewMode === 'week') {
        const weekResponse = await axios.get(`${API_URL}/calendar/${userId}/week/${selectedDate}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setWeekData(weekResponse.data);
      }
    } catch (error) {
      console.error('Error loading calendar data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  };

  const getDayOfWeek = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { weekday: 'long' });
  };

  const renderDayView = () => (
    <View style={styles.dayContainer}>
      <Text style={styles.dateTitle}>{formatDate(selectedDate)}</Text>
      <Text style={styles.dayOfWeek}>{getDayOfWeek(selectedDate)}</Text>

      {dayData && (
        <>
          {/* Summary Cards */}
          <View style={styles.summaryRow}>
            <View style={[styles.summaryCard, { backgroundColor: '#E3F2FD' }]}>
              <Ionicons name="restaurant" size={24} color="#2196F3" />
              <Text style={styles.summaryNumber}>{dayData.calories_eaten}</Text>
              <Text style={styles.summaryLabel}>Calories Eaten</Text>
            </View>
            <View style={[styles.summaryCard, { backgroundColor: '#FFF3E0' }]}>
              <Ionicons name="flame" size={24} color="#FF5722" />
              <Text style={styles.summaryNumber}>{dayData.calories_burned}</Text>
              <Text style={styles.summaryLabel}>Burned</Text>
            </View>
            <View style={[styles.summaryCard, { backgroundColor: '#E0F7FA' }]}>
              <Ionicons name="water" size={24} color="#00BCD4" />
              <Text style={styles.summaryNumber}>{dayData.water_ml}</Text>
              <Text style={styles.summaryLabel}>Water (ml)</Text>
            </View>
          </View>

          {/* Net Calories */}
          <View style={styles.netCaloriesCard}>
            <Text style={styles.netLabel}>Net Calories</Text>
            <Text style={[
              styles.netNumber,
              { color: dayData.calories_eaten - dayData.calories_burned > 2000 ? '#f44336' : '#4CAF50' }
            ]}>
              {dayData.calories_eaten - dayData.calories_burned}
            </Text>
          </View>

          {/* Food Log */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              <Ionicons name="restaurant-outline" size={18} color="#333" /> Foods Eaten
            </Text>
            {dayData.foods.length === 0 ? (
              <Text style={styles.emptyText}>No foods logged</Text>
            ) : (
              dayData.foods.map((food: any, index: number) => (
                <View key={index} style={styles.logItem}>
                  <View style={styles.logInfo}>
                    <Text style={styles.logName}>{food.food_name}</Text>
                    <Text style={styles.logTime}>{formatTime(food.logged_at)}</Text>
                  </View>
                  <Text style={styles.logCalories}>{food.calories} cal</Text>
                </View>
              ))
            )}
          </View>

          {/* Workout Log */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              <Ionicons name="fitness-outline" size={18} color="#333" /> Workouts
            </Text>
            {dayData.workouts.length === 0 ? (
              <Text style={styles.emptyText}>No workouts logged</Text>
            ) : (
              dayData.workouts.map((workout: any, index: number) => (
                <View key={index} style={styles.logItem}>
                  <View style={styles.logInfo}>
                    <Text style={styles.logName}>{workout.exercise_name}</Text>
                    <Text style={styles.logTime}>
                      {workout.duration_minutes} min • {formatTime(workout.logged_at)}
                    </Text>
                  </View>
                  <Text style={[styles.logCalories, { color: '#FF5722' }]}>
                    -{workout.calories_burned} cal
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      )}
    </View>
  );

  const renderWeekView = () => (
    <View style={styles.weekContainer}>
      <Text style={styles.weekTitle}>Week Overview</Text>
      {weekData.map((day, index) => (
        <TouchableOpacity 
          key={index} 
          style={[styles.weekDay, day.date === selectedDate && styles.weekDaySelected]}
          onPress={() => setSelectedDate(day.date)}
        >
          <Text style={styles.weekDayName}>{getDayOfWeek(day.date).substring(0, 3)}</Text>
          <Text style={styles.weekDayDate}>{day.date.split('-')[2]}</Text>
          <View style={styles.weekDayStats}>
            <Text style={styles.weekDayCal}>🍽️ {day.calories_eaten}</Text>
            <Text style={styles.weekDayCal}>🔥 {day.calories_burned}</Text>
            <Text style={styles.weekDayCal}>💧 {day.water_ml}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderMonthView = () => (
    <View style={styles.monthContainer}>
      {monthSummary && (
        <>
          <Text style={styles.monthTitle}>Month Summary</Text>
          <View style={styles.monthStats}>
            <View style={styles.monthStatItem}>
              <Text style={styles.monthStatNumber}>{monthSummary.total_calories_eaten}</Text>
              <Text style={styles.monthStatLabel}>Total Calories Eaten</Text>
            </View>
            <View style={styles.monthStatItem}>
              <Text style={styles.monthStatNumber}>{monthSummary.total_calories_burned}</Text>
              <Text style={styles.monthStatLabel}>Total Burned</Text>
            </View>
            <View style={styles.monthStatItem}>
              <Text style={styles.monthStatNumber}>{monthSummary.total_water}</Text>
              <Text style={styles.monthStatLabel}>Total Water (ml)</Text>
            </View>
            <View style={styles.monthStatItem}>
              <Text style={styles.monthStatNumber}>{monthSummary.workout_count}</Text>
              <Text style={styles.monthStatLabel}>Workouts</Text>
            </View>
            <View style={styles.monthStatItem}>
              <Text style={styles.monthStatNumber}>{monthSummary.avg_daily_calories}</Text>
              <Text style={styles.monthStatLabel}>Avg Daily Cal</Text>
            </View>
            <View style={styles.monthStatItem}>
              <Text style={styles.monthStatNumber}>{monthSummary.active_days}</Text>
              <Text style={styles.monthStatLabel}>Active Days</Text>
            </View>
          </View>
        </>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Calendar</Text>
          <Text style={styles.headerSubtitle}>Track your progress</Text>
        </View>

        {/* Guest Banner */}
        {isGuest && (
          <TouchableOpacity style={styles.guestBanner} onPress={promptSignUp}>
            <Ionicons name="lock-closed" size={20} color="#fff" />
            <Text style={styles.guestBannerText}>Sign up to save and view your history</Text>
            <View style={styles.signUpBadge}>
              <Text style={styles.signUpBadgeText}>Free</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* View Mode Tabs */}
        <View style={styles.tabContainer}>
          {(['day', 'week', 'month'] as const).map((mode) => (
            <TouchableOpacity
              key={mode}
              style={[styles.tab, viewMode === mode && styles.tabActive]}
              onPress={() => {
                if (isGuest) {
                  promptSignUp();
                } else {
                  setViewMode(mode);
                }
              }}
            >
              <Text style={[styles.tabText, viewMode === mode && styles.tabTextActive]}>
                {mode.charAt(0).toUpperCase() + mode.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Calendar */}
        <Calendar
          current={selectedDate}
          onDayPress={(day: any) => {
            if (isGuest) {
              promptSignUp();
            } else {
              setSelectedDate(day.dateString);
            }
          }}
          markedDates={isGuest ? { [selectedDate]: { selected: true, selectedColor: '#2196F3' } } : markedDates}
          theme={{
            backgroundColor: '#ffffff',
            calendarBackground: '#ffffff',
            textSectionTitleColor: '#b6c1cd',
            selectedDayBackgroundColor: '#2196F3',
            selectedDayTextColor: '#ffffff',
            todayTextColor: '#2196F3',
            dayTextColor: '#2d4150',
            textDisabledColor: '#d9e1e8',
            dotColor: '#4CAF50',
            selectedDotColor: '#ffffff',
            arrowColor: '#2196F3',
            monthTextColor: '#333',
            indicatorColor: '#2196F3',
          }}
          style={styles.calendar}
        />

        {/* Content based on view mode */}
        {isGuest ? (
          <View style={styles.guestContent}>
            <Ionicons name="calendar-outline" size={60} color="#ccc" />
            <Text style={styles.guestTitle}>Your History Awaits</Text>
            <Text style={styles.guestDescription}>
              Sign up to track your calories, workouts, and water intake. 
              All your data will be saved and you can view it by day, week, or month!
            </Text>
            <TouchableOpacity style={styles.signUpButton} onPress={promptSignUp}>
              <Text style={styles.signUpButtonText}>Create Free Account</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {viewMode === 'day' && renderDayView()}
            {viewMode === 'week' && renderWeekView()}
            {viewMode === 'month' && renderMonthView()}
          </>
        )}
      </ScrollView>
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
    paddingBottom: 15,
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
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    padding: 5,
    margin: 15,
    borderRadius: 10,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: '#2196F3',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  tabTextActive: {
    color: '#fff',
  },
  calendar: {
    marginHorizontal: 15,
    borderRadius: 10,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  dayContainer: {
    padding: 15,
  },
  dateTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
  },
  dayOfWeek: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  summaryCard: {
    flex: 1,
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  summaryNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 8,
  },
  summaryLabel: {
    fontSize: 11,
    color: '#666',
    marginTop: 2,
  },
  netCaloriesCard: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  netLabel: {
    fontSize: 14,
    color: '#666',
  },
  netNumber: {
    fontSize: 36,
    fontWeight: 'bold',
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    padding: 20,
  },
  logItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  logInfo: {
    flex: 1,
  },
  logName: {
    fontSize: 15,
    color: '#333',
    fontWeight: '500',
  },
  logTime: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  logCalories: {
    fontSize: 15,
    fontWeight: '600',
    color: '#4CAF50',
  },
  weekContainer: {
    padding: 15,
  },
  weekTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  weekDay: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  weekDaySelected: {
    backgroundColor: '#E3F2FD',
    borderColor: '#2196F3',
    borderWidth: 1,
  },
  weekDayName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    width: 40,
  },
  weekDayDate: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    width: 40,
  },
  weekDayStats: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 15,
  },
  weekDayCal: {
    fontSize: 13,
    color: '#666',
  },
  monthContainer: {
    padding: 15,
  },
  monthTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  monthStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  monthStatItem: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    alignItems: 'center',
  },
  monthStatNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2196F3',
  },
  monthStatLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
    textAlign: 'center',
  },
  guestBanner: {
    backgroundColor: '#FF9800',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    marginHorizontal: 15,
    marginTop: 15,
    borderRadius: 10,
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
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  signUpBadgeText: {
    color: '#FF9800',
    fontWeight: '600',
    fontSize: 12,
  },
  guestContent: {
    alignItems: 'center',
    padding: 30,
    marginTop: 20,
  },
  guestTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 15,
    marginBottom: 10,
  },
  guestDescription: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 25,
  },
  signUpButton: {
    backgroundColor: '#2196F3',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 25,
  },
  signUpButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
