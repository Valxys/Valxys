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
import { foodAPI, foodLogAPI } from '../../utils/api';
import Modal from 'react-native-modal';

export default function Restaurants() {
  const [user, setUser] = useState<any>(null);
  const [restaurants, setRestaurants] = useState<string[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState<string | null>(null);
  const [restaurantFoods, setRestaurantFoods] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [selectedFood, setSelectedFood] = useState<any>(null);

  useEffect(() => {
    loadUser();
    loadRestaurants();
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

  const loadRestaurants = async () => {
    try {
      const data = await foodAPI.getRestaurants();
      setRestaurants(data);
    } catch (error) {
      console.error('Error loading restaurants:', error);
    }
  };

  const handleRestaurantPress = async (restaurant: string) => {
    setSelectedRestaurant(restaurant);
    try {
      const foods = await foodAPI.getRestaurantFoods(restaurant);
      setRestaurantFoods(foods);
    } catch (error) {
      Alert.alert('Error', 'Failed to load restaurant menu');
    }
  };

  const handleFoodPress = (food: any) => {
    setSelectedFood(food);
    setShowModal(true);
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
        quantity: 1,
        meal_type: 'snack',
      });

      setShowModal(false);
      Alert.alert('Success', 'Food added to your log!');
    } catch (error) {
      Alert.alert('Error', 'Failed to add food');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Restaurants</Text>
        <Text style={styles.headerSubtitle}>
          Browse menu items from popular chains
        </Text>
      </View>

      {!selectedRestaurant ? (
        <ScrollView style={styles.content}>
          <View style={styles.restaurantGrid}>
            {restaurants.map((restaurant, index) => (
              <TouchableOpacity
                key={index}
                style={styles.restaurantCard}
                onPress={() => handleRestaurantPress(restaurant)}
              >
                <Ionicons name="restaurant" size={40} color="#2196F3" />
                <Text style={styles.restaurantName}>{restaurant}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      ) : (
        <View style={styles.menuContainer}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => setSelectedRestaurant(null)}
          >
            <Ionicons name="arrow-back" size={24} color="#2196F3" />
            <Text style={styles.backText}>Back to Restaurants</Text>
          </TouchableOpacity>

          <Text style={styles.menuTitle}>{selectedRestaurant} Menu</Text>

          <ScrollView style={styles.menuList}>
            {restaurantFoods.map((food, index) => (
              <TouchableOpacity
                key={index}
                style={styles.foodItem}
                onPress={() => handleFoodPress(food)}
              >
                <View style={styles.foodInfo}>
                  <Text style={styles.foodName}>{food.name}</Text>
                  <Text style={styles.foodDetail}>
                    {food.calories} cal • {food.serving_size}
                  </Text>
                  <Text style={styles.foodMacros}>
                    P: {food.protein}g • C: {food.carbs}g • F: {food.fat}g
                  </Text>
                </View>
                <Ionicons name="add-circle" size={28} color="#2196F3" />
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Food Detail Modal */}
      <Modal
        isVisible={showModal}
        onBackdropPress={() => setShowModal(false)}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Add to Log</Text>
          {selectedFood && (
            <>
              <Text style={styles.modalFoodName}>{selectedFood.name}</Text>
              <Text style={styles.modalRestaurant}>{selectedFood.restaurant}</Text>

              <View style={styles.nutritionContainer}>
                <View style={styles.nutritionRow}>
                  <Text style={styles.nutritionLabel}>Calories:</Text>
                  <Text style={styles.nutritionValue}>{selectedFood.calories}</Text>
                </View>
                <View style={styles.nutritionRow}>
                  <Text style={styles.nutritionLabel}>Protein:</Text>
                  <Text style={styles.nutritionValue}>{selectedFood.protein}g</Text>
                </View>
                <View style={styles.nutritionRow}>
                  <Text style={styles.nutritionLabel}>Carbs:</Text>
                  <Text style={styles.nutritionValue}>{selectedFood.carbs}g</Text>
                </View>
                <View style={styles.nutritionRow}>
                  <Text style={styles.nutritionLabel}>Fat:</Text>
                  <Text style={styles.nutritionValue}>{selectedFood.fat}g</Text>
                </View>
                <View style={styles.nutritionRow}>
                  <Text style={styles.nutritionLabel}>Serving:</Text>
                  <Text style={styles.nutritionValue}>{selectedFood.serving_size}</Text>
                </View>
              </View>

              <TouchableOpacity style={styles.addButton} onPress={handleAddFood}>
                <Text style={styles.addButtonText}>Add to Log</Text>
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
  header: {
    backgroundColor: '#2196F3',
    padding: 20,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 5,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
  },
  content: {
    flex: 1,
  },
  restaurantGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 10,
  },
  restaurantCard: {
    width: '47%',
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    margin: '1.5%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  restaurantName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginTop: 10,
    textAlign: 'center',
  },
  menuContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  backText: {
    fontSize: 16,
    color: '#2196F3',
    marginLeft: 10,
    fontWeight: '600',
  },
  menuTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
    padding: 20,
    paddingBottom: 10,
  },
  menuList: {
    flex: 1,
  },
  foodItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    backgroundColor: '#fff',
  },
  foodInfo: {
    flex: 1,
  },
  foodName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  foodDetail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 3,
  },
  foodMacros: {
    fontSize: 12,
    color: '#999',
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
  modalRestaurant: {
    fontSize: 16,
    color: '#2196F3',
    marginBottom: 20,
  },
  nutritionContainer: {
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    padding: 15,
    marginBottom: 20,
  },
  nutritionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  nutritionLabel: {
    fontSize: 16,
    color: '#666',
  },
  nutritionValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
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
});
