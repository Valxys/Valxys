import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';

type ChatType = 'general' | 'meal_plan' | 'workout' | 'nutrition';

interface Message {
  id: string;
  type: 'user' | 'assistant';
  text: string;
  timestamp: Date;
}

export default function AIChat() {
  const router = useRouter();
  const scrollViewRef = useRef<ScrollView>(null);
  const [user, setUser] = useState<any>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [isPremium, setIsPremium] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [chatType, setChatType] = useState<ChatType>('general');
  const [queriesRemaining, setQueriesRemaining] = useState<number | null>(null);

  useEffect(() => {
    loadUser();
  }, []);

  useEffect(() => {
    // Scroll to bottom when new messages arrive
    if (scrollViewRef.current) {
      scrollViewRef.current.scrollToEnd({ animated: true });
    }
  }, [messages]);

  const loadUser = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      const guestMode = await AsyncStorage.getItem('guest_mode');
      if (userData) {
        const parsedUser = JSON.parse(userData);
        setUser(parsedUser);
        setIsGuest(parsedUser.is_guest === true || guestMode === 'true');
        setIsPremium(['premium', 'premium_yearly', 'trial'].includes(parsedUser.subscription_type));
        
        if (!parsedUser.is_guest && guestMode !== 'true') {
          loadChatHistory(parsedUser.user_id || parsedUser.id);
        }
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const getAuthToken = async () => {
    return await AsyncStorage.getItem('session_token');
  };

  const loadChatHistory = async (userId: string) => {
    try {
      const token = await getAuthToken();
      const response = await axios.get(`${API_URL}/ai-assistant/${userId}/history?limit=20`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      // Convert history to messages
      const loadedMessages: Message[] = [];
      response.data.forEach((item: any) => {
        loadedMessages.push({
          id: `${item.id}_user`,
          type: 'user',
          text: item.message,
          timestamp: new Date(item.created_at)
        });
        loadedMessages.push({
          id: `${item.id}_assistant`,
          type: 'assistant',
          text: item.response,
          timestamp: new Date(item.created_at)
        });
      });
      
      setMessages(loadedMessages);
    } catch (error) {
      console.error('Error loading chat history:', error);
    }
  };

  const promptSignUp = () => {
    Alert.alert(
      'Sign Up Required',
      'Create a free account to chat with the AI assistant!',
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

  const handleSend = async () => {
    if (!inputText.trim() || loading) return;
    
    if (isGuest) {
      promptSignUp();
      return;
    }

    const userMessage: Message = {
      id: `user_${Date.now()}`,
      type: 'user',
      text: inputText.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputText('');
    setLoading(true);

    try {
      const token = await getAuthToken();
      const response = await axios.post(`${API_URL}/ai-assistant`, {
        user_id: user.user_id || user.id,
        message: userMessage.text,
        chat_type: chatType
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000
      });

      const assistantMessage: Message = {
        id: `assistant_${Date.now()}`,
        type: 'assistant',
        text: response.data.response,
        timestamp: new Date()
      };

      setMessages(prev => [...prev, assistantMessage]);
      
      if (response.data.queries_remaining_today !== undefined) {
        setQueriesRemaining(response.data.queries_remaining_today);
      }
    } catch (error: any) {
      if (error.response?.status === 403) {
        Alert.alert(
          'Daily Limit Reached',
          error.response.data.detail || 'Free users have limited daily queries. Upgrade to Premium for unlimited access!',
          [
            { text: 'OK', style: 'cancel' },
            { text: 'Upgrade', onPress: () => router.push('/(tabs)/profile') }
          ]
        );
      } else {
        Alert.alert('Error', error.response?.data?.detail || 'Failed to get response');
      }
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts: { [key in ChatType]: string[] } = {
    general: [
      "How many calories in a banana?",
      "Tips for losing weight",
      "Best time to eat dinner"
    ],
    meal_plan: [
      "Create a 1500 cal meal plan",
      "High protein breakfast ideas",
      "Healthy lunch under 400 cal"
    ],
    workout: [
      "20 min home workout",
      "Exercises for weight loss",
      "Beginner strength routine"
    ],
    nutrition: [
      "How much protein do I need?",
      "Healthy snack alternatives",
      "Foods to avoid for weight loss"
    ]
  };

  const chatTypeInfo: { [key in ChatType]: { icon: string; label: string; color: string } } = {
    general: { icon: 'chatbubbles', label: 'General', color: '#2196F3' },
    meal_plan: { icon: 'restaurant', label: 'Meal Plans', color: '#4CAF50' },
    workout: { icon: 'fitness', label: 'Workouts', color: '#FF5722' },
    nutrition: { icon: 'nutrition', label: 'Nutrition', color: '#9C27B0' }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🤖 AI Assistant</Text>
        <Text style={styles.headerSubtitle}>
          {isPremium ? 'Unlimited access' : `${queriesRemaining !== null ? queriesRemaining : 3} queries left today`}
        </Text>
      </View>

      {/* Chat Type Selector */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chatTypeContainer}>
        {(Object.keys(chatTypeInfo) as ChatType[]).map((type) => (
          <TouchableOpacity
            key={type}
            style={[
              styles.chatTypeButton,
              chatType === type && { backgroundColor: chatTypeInfo[type].color }
            ]}
            onPress={() => setChatType(type)}
          >
            <Ionicons 
              name={chatTypeInfo[type].icon as any} 
              size={18} 
              color={chatType === type ? '#fff' : '#666'} 
            />
            <Text style={[
              styles.chatTypeText,
              chatType === type && styles.chatTypeTextActive
            ]}>
              {chatTypeInfo[type].label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Guest Banner */}
      {isGuest && (
        <TouchableOpacity style={styles.guestBanner} onPress={promptSignUp}>
          <Ionicons name="lock-closed" size={18} color="#fff" />
          <Text style={styles.guestBannerText}>Sign up to use AI Assistant</Text>
        </TouchableOpacity>
      )}

      {/* Messages */}
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.chatContainer}
        keyboardVerticalOffset={100}
      >
        <ScrollView 
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={styles.messagesContent}
        >
          {messages.length === 0 ? (
            <View style={styles.welcomeContainer}>
              <Ionicons name="sparkles" size={60} color="#2196F3" />
              <Text style={styles.welcomeTitle}>How can I help you today?</Text>
              <Text style={styles.welcomeSubtitle}>
                Ask me about nutrition, meal plans, workouts, or any health-related questions!
              </Text>
              
              {/* Quick Prompts */}
              <View style={styles.quickPromptsContainer}>
                <Text style={styles.quickPromptsTitle}>Try asking:</Text>
                {quickPrompts[chatType].map((prompt, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.quickPrompt}
                    onPress={() => setInputText(prompt)}
                  >
                    <Ionicons name="arrow-forward-circle" size={18} color="#2196F3" />
                    <Text style={styles.quickPromptText}>{prompt}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              
              {/* Premium Features */}
              {!isPremium && (
                <View style={styles.premiumInfo}>
                  <Text style={styles.premiumInfoTitle}>🌟 Premium Benefits:</Text>
                  <Text style={styles.premiumInfoItem}>• Unlimited AI queries</Text>
                  <Text style={styles.premiumInfoItem}>• Personalized meal plans</Text>
                  <Text style={styles.premiumInfoItem}>• Custom workout routines</Text>
                  <Text style={styles.premiumInfoItem}>• Detailed nutrition analysis</Text>
                </View>
              )}
            </View>
          ) : (
            messages.map((message) => (
              <View
                key={message.id}
                style={[
                  styles.messageBubble,
                  message.type === 'user' ? styles.userBubble : styles.assistantBubble
                ]}
              >
                {message.type === 'assistant' && (
                  <View style={styles.assistantHeader}>
                    <Ionicons name="sparkles" size={16} color="#2196F3" />
                    <Text style={styles.assistantLabel}>AI Assistant</Text>
                  </View>
                )}
                <Text style={[
                  styles.messageText,
                  message.type === 'user' && styles.userMessageText
                ]}>
                  {message.text}
                </Text>
              </View>
            ))
          )}
          
          {loading && (
            <View style={styles.loadingBubble}>
              <ActivityIndicator size="small" color="#2196F3" />
              <Text style={styles.loadingText}>Thinking...</Text>
            </View>
          )}
        </ScrollView>

        {/* Input Area */}
        <View style={styles.inputContainer}>
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.input}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Ask about food, workouts, or health..."
              placeholderTextColor="#999"
              multiline
              maxLength={500}
              editable={!isGuest}
            />
            <TouchableOpacity
              style={[styles.sendButton, (!inputText.trim() || loading) && styles.sendButtonDisabled]}
              onPress={handleSend}
              disabled={!inputText.trim() || loading}
            >
              <Ionicons 
                name="send" 
                size={22} 
                color={inputText.trim() && !loading ? '#fff' : '#999'} 
              />
            </TouchableOpacity>
          </View>
          
          {!isPremium && queriesRemaining !== null && queriesRemaining <= 1 && (
            <Text style={styles.limitWarning}>
              ⚠️ {queriesRemaining} query remaining today
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>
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
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 3,
  },
  chatTypeContainer: {
    backgroundColor: '#fff',
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  chatTypeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 8,
    marginRight: 10,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    gap: 6,
  },
  chatTypeText: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
  },
  chatTypeTextActive: {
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
  chatContainer: {
    flex: 1,
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 15,
    paddingBottom: 20,
  },
  welcomeContainer: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  welcomeTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 15,
    marginBottom: 10,
  },
  welcomeSubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    paddingHorizontal: 20,
    lineHeight: 22,
  },
  quickPromptsContainer: {
    width: '100%',
    marginTop: 25,
    paddingHorizontal: 10,
  },
  quickPromptsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 12,
  },
  quickPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    marginBottom: 10,
    gap: 12,
  },
  quickPromptText: {
    fontSize: 14,
    color: '#333',
    flex: 1,
  },
  premiumInfo: {
    backgroundColor: '#FFF3E0',
    padding: 20,
    borderRadius: 15,
    marginTop: 25,
    width: '100%',
  },
  premiumInfoTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#E65100',
    marginBottom: 12,
  },
  premiumInfoItem: {
    fontSize: 14,
    color: '#666',
    marginTop: 6,
  },
  messageBubble: {
    maxWidth: '85%',
    padding: 15,
    borderRadius: 18,
    marginBottom: 12,
  },
  userBubble: {
    backgroundColor: '#2196F3',
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    backgroundColor: '#fff',
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
  },
  assistantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 6,
  },
  assistantLabel: {
    fontSize: 12,
    color: '#2196F3',
    fontWeight: '600',
  },
  messageText: {
    fontSize: 15,
    color: '#333',
    lineHeight: 22,
  },
  userMessageText: {
    color: '#fff',
  },
  loadingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    alignSelf: 'flex-start',
    padding: 15,
    borderRadius: 18,
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    color: '#666',
  },
  inputContainer: {
    padding: 15,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#f5f5f5',
    borderRadius: 25,
    paddingLeft: 18,
    paddingRight: 5,
    paddingVertical: 5,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    maxHeight: 100,
    paddingVertical: 10,
  },
  sendButton: {
    backgroundColor: '#2196F3',
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#e0e0e0',
  },
  limitWarning: {
    fontSize: 12,
    color: '#FF9800',
    textAlign: 'center',
    marginTop: 8,
  },
});
