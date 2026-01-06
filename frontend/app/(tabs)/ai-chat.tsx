import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';

export default function AIChat() {
  const router = useRouter();
  const scrollViewRef = useRef<ScrollView>(null);
  const [user, setUser] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      if (userData) {
        const parsedUser = JSON.parse(userData);
        setUser(parsedUser);
        
        // Check if premium
        if (parsedUser.subscription_type === 'free' || !parsedUser.subscription_type) {
          setShowPaywall(true);
        } else {
          loadChatHistory(parsedUser.user_id || parsedUser.id);
        }
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const loadChatHistory = async (userId: string) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      const response = await axios.get(`${API_URL}/chat/${userId}/history`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const formattedMessages = response.data.flatMap((chat: any) => [
        { id: chat.id + '_user', text: chat.message, isUser: true },
        { id: chat.id + '_ai', text: chat.response, isUser: false },
      ]);
      
      setMessages(formattedMessages);
    } catch (error) {
      console.error('Error loading chat history:', error);
    }
  };

  const sendMessage = async () => {
    if (!inputText.trim() || !user || loading) return;

    const userMessage = {
      id: Date.now() + '_user',
      text: inputText,
      isUser: true,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputText('');
    setLoading(true);

    try {
      const token = await AsyncStorage.getItem('session_token');
      const response = await axios.post(
        `${API_URL}/chat`,
        {
          user_id: user.user_id || user.id,
          message: inputText,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const aiMessage = {
        id: Date.now() + '_ai',
        text: response.data.response,
        isUser: false,
      };

      setMessages((prev) => [...prev, aiMessage]);
      
      // Scroll to bottom
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    } catch (error: any) {
      if (error.response?.status === 403) {
        setShowPaywall(true);
        Alert.alert('Premium Feature', 'AI Calorie Chat requires a premium subscription. Upgrade now to get instant calorie estimates!');
      } else {
        Alert.alert('Error', 'Failed to send message. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUpgrade = () => {
    router.push('/(tabs)/profile');
  };

  if (showPaywall) {
    return (
      <LinearGradient colors={['#9C27B0', '#7B1FA2', '#6A1B9A']} style={styles.gradient}>
        <SafeAreaView style={styles.container} edges={['top']}>
          <View style={styles.paywallContainer}>
            <Ionicons name="sparkles" size={80} color="#FFD700" />
            <Text style={styles.paywallTitle}>AI Calorie Chat</Text>
            <Text style={styles.paywallSubtitle}>Premium Feature</Text>

            <View style={styles.featuresList}>
              <View style={styles.featureItem}>
                <Ionicons name="chatbubbles" size={24} color="#FFD700" />
                <Text style={styles.featureText}>
                  Ask about any food's calories
                </Text>
              </View>
              <View style={styles.featureItem}>
                <Ionicons name="restaurant" size={24} color="#FFD700" />
                <Text style={styles.featureText}>
                  Get personalized meal plans
                </Text>
              </View>
              <View style={styles.featureItem}>
                <Ionicons name="barbell" size={24} color="#FFD700" />
                <Text style={styles.featureText}>
                  Receive workout recommendations
                </Text>
              </View>
              <View style={styles.featureItem}>
                <Ionicons name="nutrition" size={24} color="#FFD700" />
                <Text style={styles.featureText}>
                  Complete nutrition breakdowns
                </Text>
              </View>
            </View>

            <Text style={styles.exampleTitle}>Example Questions:</Text>
            <Text style={styles.exampleText}>• "How many calories in a burger?"</Text>
            <Text style={styles.exampleText}>• "Suggest a 1500 calorie meal plan"</Text>
            <Text style={styles.exampleText}>• "Best exercises to burn 500 calories?"</Text>

            <TouchableOpacity style={styles.upgradeButton} onPress={handleUpgrade}>
              <Text style={styles.upgradeButtonText}>Upgrade to Premium</Text>
              <Ionicons name="arrow-forward" size={20} color="#9C27B0" />
            </TouchableOpacity>

            <Text style={styles.pricingText}>$9.99/month or $79.99/year (Save $40!)</Text>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#9C27B0', '#7B1FA2', '#6A1B9A']} style={styles.gradient}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardView}
        >
          {/* Header */}
          <View style={styles.header}>
            <Ionicons name="sparkles" size={28} color="#FFD700" />
            <Text style={styles.headerTitle}>AI Calorie Chat</Text>
          </View>

          {/* Messages */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.messagesContainer}
            contentContainerStyle={styles.messagesContent}
          >
            {messages.length === 0 && (
              <View style={styles.emptyState}>
                <Ionicons name="chatbubbles-outline" size={60} color="rgba(255,255,255,0.5)" />
                <Text style={styles.emptyText}>Start a conversation!</Text>
                <Text style={styles.emptySubtext}>Ask me anything about:</Text>
                <Text style={styles.sugestionText}>• Food calories & nutrition</Text>
                <Text style={styles.sugestionText}>• Meal planning & recipes</Text>
                <Text style={styles.sugestionText}>• Workout recommendations</Text>
              </View>
            )}

            {messages.map((message) => (
              <View
                key={message.id}
                style={[
                  styles.messageBubble,
                  message.isUser ? styles.userBubble : styles.aiBubble,
                ]}
              >
                {!message.isUser && (
                  <Ionicons name="sparkles" size={16} color="#FFD700" style={styles.aiIcon} />
                )}
                <Text style={message.isUser ? styles.userText : styles.aiText}>
                  {message.text}
                </Text>
              </View>
            ))}

            {loading && (
              <View style={[styles.messageBubble, styles.aiBubble]}>
                <ActivityIndicator color="#9C27B0" size="small" />
              </View>
            )}
          </ScrollView>

          {/* Input */}
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Ask about calories, meals, workouts..."
              placeholderTextColor="rgba(156, 39, 176, 0.5)"
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={500}
            />
            <TouchableOpacity
              style={[styles.sendButton, !inputText.trim() && styles.sendButtonDisabled]}
              onPress={sendMessage}
              disabled={!inputText.trim() || loading}
            >
              <Ionicons name="send" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginLeft: 10,
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 20,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 20,
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 16,
    color: '#fff',
    opacity: 0.8,
    marginBottom: 15,
  },
  sugestionText: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
    marginVertical: 3,
  },
  messageBubble: {
    maxWidth: '80%',
    padding: 15,
    borderRadius: 20,
    marginBottom: 10,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#fff',
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  aiIcon: {
    marginBottom: 5,
  },
  userText: {
    color: '#9C27B0',
    fontSize: 16,
  },
  aiText: {
    color: '#fff',
    fontSize: 16,
    lineHeight: 22,
  },
  inputContainer: {
    flexDirection: 'row',
    padding: 15,
    backgroundColor: '#fff',
    alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderRadius: 25,
    paddingHorizontal: 20,
    paddingVertical: 12,
    fontSize: 16,
    maxHeight: 100,
    marginRight: 10,
  },
  sendButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#9C27B0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  // Paywall styles
  paywallContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  paywallTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 20,
  },
  paywallSubtitle: {
    fontSize: 18,
    color: '#FFD700',
    marginBottom: 40,
  },
  featuresList: {
    width: '100%',
    marginBottom: 30,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
    backgroundColor: 'rgba(255,255,255,0.1)',
    padding: 15,
    borderRadius: 12,
  },
  featureText: {
    marginLeft: 15,
    fontSize: 16,
    color: '#fff',
    flex: 1,
  },
  exampleTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  exampleText: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
    marginBottom: 5,
    alignSelf: 'flex-start',
  },
  upgradeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 40,
    paddingVertical: 18,
    borderRadius: 30,
    marginTop: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  upgradeButtonText: {
    color: '#9C27B0',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 10,
  },
  pricingText: {
    fontSize: 14,
    color: '#fff',
    marginTop: 15,
    opacity: 0.9,
  },
});
