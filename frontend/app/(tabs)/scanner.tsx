import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Dimensions,
  ScrollView,
  Image,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import Modal from 'react-native-modal';
import axios from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';
const { width, height } = Dimensions.get('window');

export default function Scanner() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanMode, setScanMode] = useState<'barcode' | 'meal'>('meal');
  const [scanned, setScanned] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // Barcode results
  const [scannedFood, setScannedFood] = useState<any>(null);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  
  // Meal scan results
  const [mealResult, setMealResult] = useState<any>(null);
  const [showMealModal, setShowMealModal] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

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
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const getAuthToken = async () => {
    return await AsyncStorage.getItem('session_token');
  };

  const promptSignUp = () => {
    Alert.alert(
      'Sign Up Required',
      'Create a free account to use the scanner features!',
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

  const handleBarCodeScanned = async ({ type, data }: { type: string; data: string }) => {
    if (scanMode !== 'barcode' || scanned || isGuest) {
      if (isGuest) promptSignUp();
      return;
    }
    
    setScanned(true);
    setLoading(true);

    try {
      const token = await getAuthToken();
      const userId = user?.user_id || user?.id;
      
      const response = await axios.post(`${API_URL}/scan-barcode`, {
        user_id: userId,
        barcode: data
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setScannedFood(response.data);
      setShowBarcodeModal(true);
    } catch (error: any) {
      Alert.alert(
        'Scan Error',
        error.response?.data?.detail || 'Failed to scan barcode',
        [{ text: 'OK', onPress: () => setScanned(false) }]
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTakeMealPhoto = async () => {
    if (isGuest) {
      promptSignUp();
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      setCapturedImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
      await analyzeMealPhoto(result.assets[0].base64);
    }
  };

  const handlePickMealPhoto = async () => {
    if (isGuest) {
      promptSignUp();
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      setCapturedImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
      await analyzeMealPhoto(result.assets[0].base64);
    }
  };

  const analyzeMealPhoto = async (base64: string) => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      const userId = user?.user_id || user?.id;
      
      const response = await axios.post(`${API_URL}/scan-meal`, {
        user_id: userId,
        image_base64: `data:image/jpeg;base64,${base64}`,
        meal_type: 'meal'
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000 // 60 second timeout for AI processing
      });
      
      setMealResult(response.data);
      setShowMealModal(true);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to analyze meal');
    } finally {
      setLoading(false);
    }
  };

  const handleAddBarcodeFood = async () => {
    if (!user || !scannedFood) return;
    
    setLoading(true);
    try {
      const token = await getAuthToken();
      const userId = user?.user_id || user?.id;
      
      await axios.post(`${API_URL}/food-logs`, {
        user_id: userId,
        food_name: scannedFood.name,
        calories: scannedFood.calories,
        protein: scannedFood.protein,
        carbs: scannedFood.carbs,
        fat: scannedFood.fat,
        serving_size: scannedFood.serving_size,
        quantity: 1,
        meal_type: 'snack'
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setShowBarcodeModal(false);
      setScanned(false);
      Alert.alert('Success', 'Food added to your log!');
    } catch (error) {
      Alert.alert('Error', 'Failed to add food');
    } finally {
      setLoading(false);
    }
  };

  const handleAddMealFoods = async () => {
    if (!user || !mealResult?.food_items) return;
    
    setLoading(true);
    try {
      const token = await getAuthToken();
      const userId = user?.user_id || user?.id;
      
      // Add each food item
      for (const item of mealResult.food_items) {
        await axios.post(`${API_URL}/food-logs`, {
          user_id: userId,
          food_name: item.name,
          calories: item.calories,
          protein: item.protein || 0,
          carbs: item.carbs || 0,
          fat: item.fat || 0,
          serving_size: item.portion || '1 serving',
          quantity: 1,
          meal_type: 'meal'
        }, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }

      setShowMealModal(false);
      setCapturedImage(null);
      setMealResult(null);
      Alert.alert('Success', 'Meal added to your log!');
    } catch (error) {
      Alert.alert('Error', 'Failed to add foods');
    } finally {
      setLoading(false);
    }
  };

  if (!permission) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color="#2196F3" />
        <Text style={styles.loadingText}>Requesting permissions...</Text>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.permissionContainer}>
          <Ionicons name="camera-off" size={80} color="#999" />
          <Text style={styles.permissionText}>
            Camera permission is required to scan food
          </Text>
          <TouchableOpacity style={styles.button} onPress={requestPermission}>
            <Text style={styles.buttonText}>Grant Permission</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {scanMode === 'meal' ? '📸 Scan Meal' : '📊 Scan Barcode'}
        </Text>
        <Text style={styles.headerSubtitle}>
          {scanMode === 'meal' 
            ? 'Take a photo to analyze calories & macros' 
            : 'Scan product barcode for nutrition info'}
        </Text>
      </View>

      {/* Mode Toggle */}
      <View style={styles.modeToggle}>
        <TouchableOpacity 
          style={[styles.modeButton, scanMode === 'meal' && styles.modeButtonActive]}
          onPress={() => { setScanMode('meal'); setScanned(false); }}
        >
          <Ionicons name="restaurant" size={20} color={scanMode === 'meal' ? '#fff' : '#666'} />
          <Text style={[styles.modeText, scanMode === 'meal' && styles.modeTextActive]}>Meal Photo</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.modeButton, scanMode === 'barcode' && styles.modeButtonActive]}
          onPress={() => { setScanMode('barcode'); setScanned(false); }}
        >
          <Ionicons name="barcode" size={20} color={scanMode === 'barcode' ? '#fff' : '#666'} />
          <Text style={[styles.modeText, scanMode === 'barcode' && styles.modeTextActive]}>Barcode</Text>
        </TouchableOpacity>
      </View>

      {/* Guest Banner */}
      {isGuest && (
        <TouchableOpacity style={styles.guestBanner} onPress={promptSignUp}>
          <Ionicons name="lock-closed" size={18} color="#fff" />
          <Text style={styles.guestBannerText}>Sign up to use scanner features</Text>
        </TouchableOpacity>
      )}

      {/* Scanner View */}
      {scanMode === 'barcode' ? (
        <View style={styles.scannerContainer}>
          <CameraView
            style={styles.scanner}
            facing="back"
            barcodeScannerSettings={{
              barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39'],
            }}
            onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
          />
          <View style={styles.overlay}>
            <View style={styles.scanFrame}>
              <Text style={styles.scanHint}>Position barcode here</Text>
            </View>
          </View>
          
          {loading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingOverlayText}>Looking up product...</Text>
            </View>
          )}
          
          {scanned && !loading && (
            <TouchableOpacity 
              style={styles.rescanButton}
              onPress={() => setScanned(false)}
            >
              <Ionicons name="refresh" size={24} color="#fff" />
              <Text style={styles.rescanText}>Scan Again</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <View style={styles.mealScanContainer}>
          {capturedImage ? (
            <Image source={{ uri: capturedImage }} style={styles.capturedImage} />
          ) : (
            <View style={styles.mealPlaceholder}>
              <Ionicons name="camera" size={80} color="#ccc" />
              <Text style={styles.mealPlaceholderText}>Take a photo of your meal</Text>
              <Text style={styles.mealPlaceholderSubtext}>AI will analyze the calories & macros</Text>
            </View>
          )}
          
          {loading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingOverlayText}>Analyzing meal with AI...</Text>
              <Text style={styles.loadingSubtext}>This may take a few seconds</Text>
            </View>
          )}
          
          <View style={styles.mealActions}>
            <TouchableOpacity 
              style={styles.mealActionButton}
              onPress={handleTakeMealPhoto}
              disabled={loading}
            >
              <Ionicons name="camera" size={32} color="#2196F3" />
              <Text style={styles.mealActionText}>Take Photo</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.mealActionButton}
              onPress={handlePickMealPhoto}
              disabled={loading}
            >
              <Ionicons name="images" size={32} color="#9C27B0" />
              <Text style={styles.mealActionText}>From Gallery</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Premium Banner */}
      {!isGuest && user?.subscription_type === 'free' && (
        <View style={styles.premiumBanner}>
          <Ionicons name="star" size={18} color="#FFD700" />
          <Text style={styles.premiumBannerText}>
            Premium: Get healthier alternatives & detailed analysis
          </Text>
        </View>
      )}

      {/* Barcode Result Modal */}
      <Modal
        isVisible={showBarcodeModal}
        onBackdropPress={() => { setShowBarcodeModal(false); setScanned(false); }}
        style={styles.modal}
      >
        <View style={styles.modalContent}>
          {scannedFood?.found === false ? (
            <>
              <Ionicons name="help-circle" size={60} color="#FF9800" />
              <Text style={styles.modalTitle}>Product Not Found</Text>
              <Text style={styles.modalSubtext}>{scannedFood?.message}</Text>
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => { setShowBarcodeModal(false); setScanned(false); }}
              >
                <Text style={styles.closeButtonText}>Try Again</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Ionicons name="checkmark-circle" size={60} color="#4CAF50" />
              <Text style={styles.modalTitle}>Product Found!</Text>
              <Text style={styles.modalFoodName}>{scannedFood?.name}</Text>
              {scannedFood?.brand && (
                <Text style={styles.brandText}>{scannedFood.brand}</Text>
              )}
              
              <View style={styles.nutritionInfo}>
                <View style={styles.nutritionItem}>
                  <Text style={styles.nutritionValue}>{scannedFood?.calories}</Text>
                  <Text style={styles.nutritionLabel}>Calories</Text>
                </View>
                <View style={styles.nutritionItem}>
                  <Text style={styles.nutritionValue}>{scannedFood?.protein}g</Text>
                  <Text style={styles.nutritionLabel}>Protein</Text>
                </View>
                <View style={styles.nutritionItem}>
                  <Text style={styles.nutritionValue}>{scannedFood?.carbs}g</Text>
                  <Text style={styles.nutritionLabel}>Carbs</Text>
                </View>
                <View style={styles.nutritionItem}>
                  <Text style={styles.nutritionValue}>{scannedFood?.fat}g</Text>
                  <Text style={styles.nutritionLabel}>Fat</Text>
                </View>
              </View>
              
              <Text style={styles.servingSize}>Serving: {scannedFood?.serving_size}</Text>
              
              {/* Premium healthier alternatives */}
              {scannedFood?.healthier_alternatives && (
                <View style={styles.alternativesSection}>
                  <Text style={styles.alternativesTitle}>💡 Healthier Alternatives</Text>
                  {scannedFood.healthier_alternatives.map((alt: any, idx: number) => (
                    <View key={idx} style={styles.alternativeItem}>
                      <Text style={styles.alternativeName}>{alt.name}</Text>
                      <Text style={styles.alternativeWhy}>{alt.why}</Text>
                    </View>
                  ))}
                </View>
              )}
              
              {scannedFood?.premium_features_available && (
                <View style={styles.premiumPrompt}>
                  <Text style={styles.premiumPromptTitle}>🌟 Premium Features:</Text>
                  {scannedFood.premium_features_available.map((f: string, i: number) => (
                    <Text key={i} style={styles.premiumFeatureItem}>• {f}</Text>
                  ))}
                </View>
              )}

              <TouchableOpacity 
                style={styles.addButton} 
                onPress={handleAddBarcodeFood}
                disabled={loading}
              >
                <Text style={styles.addButtonText}>
                  {loading ? 'Adding...' : 'Add to Log'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </Modal>

      {/* Meal Scan Result Modal */}
      <Modal
        isVisible={showMealModal}
        onBackdropPress={() => { setShowMealModal(false); setCapturedImage(null); }}
        style={styles.modal}
      >
        <ScrollView style={styles.modalContent}>
          <Text style={styles.modalTitle}>🍽️ Meal Analysis</Text>
          
          {mealResult?.error ? (
            <Text style={styles.errorText}>{mealResult.error}</Text>
          ) : (
            <>
              {/* Total Summary */}
              <View style={styles.totalSummary}>
                <View style={styles.totalItem}>
                  <Text style={styles.totalValue}>{mealResult?.total_calories || 0}</Text>
                  <Text style={styles.totalLabel}>Total Cal</Text>
                </View>
                <View style={styles.totalItem}>
                  <Text style={styles.totalValue}>{mealResult?.total_protein || 0}g</Text>
                  <Text style={styles.totalLabel}>Protein</Text>
                </View>
                <View style={styles.totalItem}>
                  <Text style={styles.totalValue}>{mealResult?.total_carbs || 0}g</Text>
                  <Text style={styles.totalLabel}>Carbs</Text>
                </View>
                <View style={styles.totalItem}>
                  <Text style={styles.totalValue}>{mealResult?.total_fat || 0}g</Text>
                  <Text style={styles.totalLabel}>Fat</Text>
                </View>
              </View>
              
              {/* Food Items */}
              <Text style={styles.sectionTitle}>Detected Foods</Text>
              {mealResult?.food_items?.map((item: any, idx: number) => (
                <View key={idx} style={styles.foodItem}>
                  <View style={styles.foodItemHeader}>
                    <Text style={styles.foodItemName}>{item.name}</Text>
                    <Text style={styles.foodItemCal}>{item.calories} cal</Text>
                  </View>
                  <Text style={styles.foodItemMacros}>
                    P: {item.protein}g | C: {item.carbs}g | F: {item.fat}g
                  </Text>
                  {item.portion && (
                    <Text style={styles.foodItemPortion}>{item.portion}</Text>
                  )}
                </View>
              ))}
              
              {/* Analysis */}
              {mealResult?.analysis && (
                <View style={styles.analysisSection}>
                  <Text style={styles.analysisTitle}>📊 Analysis</Text>
                  <Text style={styles.analysisText}>{mealResult.analysis}</Text>
                </View>
              )}
              
              {/* Premium: Meal quality score */}
              {mealResult?.meal_quality_score && (
                <View style={styles.qualityScore}>
                  <Text style={styles.qualityLabel}>Meal Quality Score</Text>
                  <Text style={[
                    styles.qualityValue,
                    { color: mealResult.meal_quality_score >= 7 ? '#4CAF50' : 
                             mealResult.meal_quality_score >= 5 ? '#FF9800' : '#f44336' }
                  ]}>
                    {mealResult.meal_quality_score}/10
                  </Text>
                </View>
              )}
              
              {/* Premium: Healthier alternatives */}
              {mealResult?.healthier_alternatives && mealResult.healthier_alternatives.length > 0 && (
                <View style={styles.alternativesSection}>
                  <Text style={styles.alternativesTitle}>💡 Healthier Swaps</Text>
                  {mealResult.healthier_alternatives.map((alt: any, idx: number) => (
                    <View key={idx} style={styles.alternativeItem}>
                      <Text style={styles.alternativeSwap}>
                        {alt.original} → {alt.alternative}
                      </Text>
                      <Text style={styles.caloriesSaved}>
                        Save {alt.calories_saved} cal
                      </Text>
                    </View>
                  ))}
                </View>
              )}
              
              {/* Premium features prompt */}
              {mealResult?.premium_features_available && (
                <View style={styles.premiumPrompt}>
                  <Text style={styles.premiumPromptTitle}>🌟 Upgrade for:</Text>
                  {mealResult.premium_features_available.map((f: string, i: number) => (
                    <Text key={i} style={styles.premiumFeatureItem}>• {f}</Text>
                  ))}
                </View>
              )}

              <TouchableOpacity 
                style={styles.addButton} 
                onPress={handleAddMealFoods}
                disabled={loading}
              >
                <Text style={styles.addButtonText}>
                  {loading ? 'Adding...' : 'Add All to Log'}
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.cancelButton}
                onPress={() => { setShowMealModal(false); setCapturedImage(null); }}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            </>
          )}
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
    padding: 20,
    backgroundColor: '#2196F3',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 5,
  },
  modeToggle: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    margin: 15,
    borderRadius: 12,
    padding: 5,
  },
  modeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
  },
  modeButtonActive: {
    backgroundColor: '#2196F3',
  },
  modeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  modeTextActive: {
    color: '#fff',
  },
  guestBanner: {
    backgroundColor: '#FF9800',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    gap: 8,
  },
  guestBannerText: {
    color: '#fff',
    fontWeight: '500',
  },
  scannerContainer: {
    flex: 1,
    position: 'relative',
  },
  scanner: {
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  scanFrame: {
    width: width * 0.75,
    height: 150,
    borderWidth: 3,
    borderColor: '#2196F3',
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 10,
  },
  scanHint: {
    color: '#fff',
    fontSize: 14,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingOverlayText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 15,
  },
  loadingSubtext: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    marginTop: 5,
  },
  rescanButton: {
    position: 'absolute',
    bottom: 30,
    alignSelf: 'center',
    backgroundColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 25,
    paddingVertical: 12,
    borderRadius: 25,
    gap: 8,
  },
  rescanText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  mealScanContainer: {
    flex: 1,
    position: 'relative',
  },
  mealPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#e0e0e0',
  },
  mealPlaceholderText: {
    fontSize: 18,
    color: '#666',
    marginTop: 15,
  },
  mealPlaceholderSubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 5,
  },
  capturedImage: {
    flex: 1,
    width: '100%',
  },
  mealActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 20,
    paddingHorizontal: 30,
    backgroundColor: '#fff',
  },
  mealActionButton: {
    alignItems: 'center',
    padding: 15,
  },
  mealActionText: {
    fontSize: 14,
    color: '#333',
    marginTop: 8,
    fontWeight: '500',
  },
  premiumBanner: {
    backgroundColor: '#E3F2FD',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    gap: 8,
  },
  premiumBannerText: {
    color: '#1976D2',
    fontSize: 13,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  permissionText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginVertical: 20,
  },
  button: {
    backgroundColor: '#2196F3',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 10,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  loadingText: {
    marginTop: 15,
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
    padding: 25,
    maxHeight: height * 0.85,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 15,
  },
  modalSubtext: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
  },
  modalFoodName: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    textAlign: 'center',
  },
  brandText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 5,
    marginBottom: 15,
  },
  nutritionInfo: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginVertical: 20,
    paddingVertical: 15,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
  },
  nutritionItem: {
    alignItems: 'center',
  },
  nutritionValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2196F3',
  },
  nutritionLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
  },
  servingSize: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 15,
  },
  alternativesSection: {
    backgroundColor: '#E8F5E9',
    padding: 15,
    borderRadius: 12,
    marginVertical: 15,
  },
  alternativesTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2E7D32',
    marginBottom: 10,
  },
  alternativeItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  alternativeName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  alternativeWhy: {
    fontSize: 12,
    color: '#666',
    marginTop: 3,
  },
  alternativeSwap: {
    fontSize: 14,
    color: '#333',
  },
  caloriesSaved: {
    fontSize: 12,
    color: '#4CAF50',
    fontWeight: '600',
    marginTop: 3,
  },
  premiumPrompt: {
    backgroundColor: '#FFF3E0',
    padding: 15,
    borderRadius: 12,
    marginVertical: 15,
  },
  premiumPromptTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E65100',
    marginBottom: 8,
  },
  premiumFeatureItem: {
    fontSize: 13,
    color: '#666',
    marginTop: 4,
  },
  addButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 15,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  closeButton: {
    backgroundColor: '#2196F3',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 15,
  },
  closeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  cancelButton: {
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 20,
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
  },
  totalSummary: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: '#E3F2FD',
    padding: 15,
    borderRadius: 12,
    marginBottom: 20,
  },
  totalItem: {
    alignItems: 'center',
  },
  totalValue: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1976D2',
  },
  totalLabel: {
    fontSize: 11,
    color: '#666',
    marginTop: 3,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  foodItem: {
    backgroundColor: '#f9f9f9',
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
  },
  foodItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  foodItemName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  foodItemCal: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#2196F3',
  },
  foodItemMacros: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
  },
  foodItemPortion: {
    fontSize: 11,
    color: '#999',
    marginTop: 3,
  },
  analysisSection: {
    backgroundColor: '#F3E5F5',
    padding: 15,
    borderRadius: 12,
    marginTop: 15,
  },
  analysisTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#7B1FA2',
    marginBottom: 8,
  },
  analysisText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 20,
  },
  qualityScore: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    marginTop: 15,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  qualityLabel: {
    fontSize: 14,
    color: '#666',
  },
  qualityValue: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  errorText: {
    color: '#f44336',
    textAlign: 'center',
    marginVertical: 20,
  },
});
