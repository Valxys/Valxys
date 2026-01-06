import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Modal from 'react-native-modal';
import { Ionicons } from '@expo/vector-icons';

interface AdModalProps {
  visible: boolean;
  onClose: () => void;
  subscriptionType: string;
}

const AdModal: React.FC<AdModalProps> = ({ visible, onClose, subscriptionType }) => {
  const [countdown, setCountdown] = React.useState(5);
  
  useEffect(() => {
    if (visible) {
      setCountdown(5);
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      
      return () => clearInterval(timer);
    }
  }, [visible]);
  
  const adMessage = subscriptionType === 'trial' 
    ? "Free Trial - Ad every 5 minutes" 
    : "Free Version - Ad every 3 minutes";
  
  return (
    <Modal
      isVisible={visible}
      animationIn="zoomIn"
      animationOut="zoomOut"
      backdropOpacity={0.8}
      onBackdropPress={countdown === 0 ? onClose : undefined}
    >
      <View style={styles.container}>
        <View style={styles.adBox}>
          <Ionicons name="warning" size={60} color="#FF9800" />
          <Text style={styles.title}>Advertisement</Text>
          <Text style={styles.message}>{adMessage}</Text>
          
          <View style={styles.mockAd}>
            <Text style={styles.adText}>🎯 Sample Advertisement</Text>
            <Text style={styles.adSubtext}>Upgrade to Premium for ad-free experience!</Text>
          </View>
          
          {countdown > 0 ? (
            <View style={styles.countdown}>
              <Text style={styles.countdownText}>Close in {countdown}s</Text>
            </View>
          ) : (
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Text style={styles.closeButtonText}>Close Ad</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  adBox: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 30,
    width: '90%',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 15,
    marginBottom: 10,
  },
  message: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
    textAlign: 'center',
  },
  mockAd: {
    backgroundColor: '#f0f0f0',
    borderRadius: 10,
    padding: 40,
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: '#ddd',
  },
  adText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  adSubtext: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  countdown: {
    padding: 15,
    backgroundColor: '#f0f0f0',
    borderRadius: 10,
  },
  countdownText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '600',
  },
  closeButton: {
    backgroundColor: '#2196F3',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 10,
  },
  closeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default AdModal;
