// Mock Ad Manager for demonstration
// In production, integrate with Google AdMob

type AdFrequency = {
  intervalMinutes: number;
  lastShown: number;
};

const AD_FREQUENCIES = {
  free: 3, // 3 minutes
  trial: 5, // 5 minutes
};

class AdManager {
  private lastAdShown: number = 0;
  
  shouldShowAd(subscriptionType: string): boolean {
    if (subscriptionType === 'monthly' || subscriptionType === 'yearly') {
      return false; // No ads for paid subscribers
    }
    
    const now = Date.now();
    const interval = subscriptionType === 'trial' ? AD_FREQUENCIES.trial : AD_FREQUENCIES.free;
    const timeSinceLastAd = (now - this.lastAdShown) / 1000 / 60; // in minutes
    
    if (timeSinceLastAd >= interval) {
      this.lastAdShown = now;
      return true;
    }
    
    return false;
  }
  
  resetTimer() {
    this.lastAdShown = Date.now();
  }
}

export default new AdManager();
