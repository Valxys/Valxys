import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';

const api = axios.create({
  baseURL: API_URL,
  timeout: 10000,
});

// Add request interceptor to include auth token
api.interceptors.request.use(
  async (config) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (error) {
      console.error('Error getting auth token:', error);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export const authAPI = {
  register: async (name: string, email: string, password: string) => {
    const response = await api.post('/auth/register', { name, email, password });
    return response.data;
  },
  login: async (email: string, password: string) => {
    const response = await api.post('/auth/login', { email, password });
    return response.data;
  },
  getUser: async (userId: string) => {
    const response = await api.get(`/users/${userId}`);
    return response.data;
  },
};

export const subscriptionAPI = {
  updateSubscription: async (userId: string, subscriptionType: string) => {
    const response = await api.post('/subscription/update', {
      user_id: userId,
      subscription_type: subscriptionType,
    });
    return response.data;
  },
};

export const foodAPI = {
  searchFoods: async (query: string) => {
    const response = await api.get('/foods/search', { params: { query } });
    return response.data;
  },
  getFoodByBarcode: async (barcode: string) => {
    const response = await api.get(`/foods/barcode/${barcode}`);
    return response.data;
  },
  getRestaurants: async () => {
    const response = await api.get('/foods/restaurants');
    return response.data;
  },
  getRestaurantFoods: async (restaurantName: string) => {
    const response = await api.get(`/foods/restaurant/${restaurantName}`);
    return response.data;
  },
};

export const foodLogAPI = {
  createLog: async (logData: any) => {
    const response = await api.post('/food-logs', logData);
    return response.data;
  },
  getLogs: async (userId: string, date?: string) => {
    const params = date ? { date } : {};
    const response = await api.get(`/food-logs/${userId}`, { params });
    return response.data;
  },
  getDailySummary: async (userId: string, date?: string) => {
    const params = date ? { date } : {};
    const response = await api.get(`/food-logs/${userId}/summary`, { params });
    return response.data;
  },
  deleteLog: async (logId: string) => {
    const response = await api.delete(`/food-logs/${logId}`);
    return response.data;
  },
  resetTodayCalories: async (userId: string) => {
    const response = await api.delete(`/food-logs/${userId}/reset-today`);
    return response.data;
  },
};

export const streakAPI = {
  getStreaks: async (userId: string) => {
    const response = await api.get(`/streaks/${userId}`);
    return response.data;
  },
  checkIn: async (userId: string, checkInType: string) => {
    const response = await api.post(`/streaks/${userId}/check-in?check_in_type=${checkInType}`);
    return response.data;
  },
};

export const workoutAPI = {
  getRecommendations: async (userId: string) => {
    const response = await api.get(`/workouts/recommendations/${userId}`);
    return response.data;
  },
};

export default api;
