#!/usr/bin/env python3
"""
Backend API Testing for Calorie Tracker App
Tests weight tracking, profile management, progress photos, and steps/miles tracking
"""

import requests
import json
import base64
import uuid
from datetime import datetime, timezone
import time

# Configuration
BASE_URL = "https://health-buddy-145.preview.emergentagent.com/api"
TEST_EMAIL = "testuser@example.com"
TEST_PASSWORD = "testpassword123"
TEST_NAME = "Test User"

class CalorieTrackerTester:
    def __init__(self):
        self.session_token = None
        self.user_id = None
        self.test_results = []
        
    def log_result(self, test_name, success, message, details=None):
        """Log test result"""
        result = {
            "test": test_name,
            "success": success,
            "message": message,
            "details": details,
            "timestamp": datetime.now().isoformat()
        }
        self.test_results.append(result)
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name} - {message}")
        if details and not success:
            print(f"   Details: {details}")
    
    def register_and_login(self):
        """Register a test user and login to get session token"""
        print("\n=== AUTHENTICATION TESTS ===")
        
        # Register user
        try:
            register_data = {
                "email": TEST_EMAIL,
                "password": TEST_PASSWORD,
                "name": TEST_NAME
            }
            
            response = requests.post(f"{BASE_URL}/auth/register", json=register_data)
            
            if response.status_code == 200:
                user_data = response.json()
                self.session_token = user_data.get("session_token")
                self.user_id = user_data.get("user_id")
                self.log_result("User Registration", True, "User registered successfully")
                return True
            elif response.status_code == 400 and "already registered" in response.text:
                # User already exists, try login
                self.log_result("User Registration", True, "User already exists, proceeding to login")
                return self.login_existing_user()
            else:
                self.log_result("User Registration", False, f"Registration failed: {response.status_code}", response.text)
                return False
                
        except Exception as e:
            self.log_result("User Registration", False, f"Registration error: {str(e)}")
            return False
    
    def login_existing_user(self):
        """Login with existing user"""
        try:
            login_data = {
                "email": TEST_EMAIL,
                "password": TEST_PASSWORD
            }
            
            response = requests.post(f"{BASE_URL}/auth/login", json=login_data)
            
            if response.status_code == 200:
                user_data = response.json()
                self.session_token = user_data.get("session_token")
                self.user_id = user_data.get("user_id")
                self.log_result("User Login", True, "Login successful")
                return True
            else:
                self.log_result("User Login", False, f"Login failed: {response.status_code}", response.text)
                return False
                
        except Exception as e:
            self.log_result("User Login", False, f"Login error: {str(e)}")
            return False
    
    def get_headers(self):
        """Get authorization headers"""
        return {"Authorization": f"Bearer {self.session_token}"}
    
    def test_weight_tracking_apis(self):
        """Test weight tracking APIs with BMI calculation"""
        print("\n=== WEIGHT TRACKING TESTS ===")
        
        if not self.session_token:
            self.log_result("Weight Tracking Setup", False, "No session token available")
            return
        
        # Test 1: Create weight log with BMI calculation
        try:
            weight_data = {
                "user_id": self.user_id,
                "weight_kg": 70.5,
                "height_cm": 175.0,
                "notes": "Test weight log"
            }
            
            response = requests.post(
                f"{BASE_URL}/weight-logs",
                json=weight_data,
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                weight_log = response.json()
                # Check if BMI is calculated (BMI = weight_kg / (height_m^2))
                expected_bmi = 70.5 / ((175/100) ** 2)  # Should be around 23.0
                actual_bmi = weight_log.get("bmi")
                
                if actual_bmi and abs(actual_bmi - expected_bmi) < 0.1:
                    self.log_result("Weight Log Creation", True, f"Weight logged with correct BMI: {actual_bmi:.1f}")
                else:
                    self.log_result("Weight Log Creation", False, f"BMI calculation incorrect. Expected: {expected_bmi:.1f}, Got: {actual_bmi}")
            else:
                self.log_result("Weight Log Creation", False, f"Failed to create weight log: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Weight Log Creation", False, f"Error creating weight log: {str(e)}")
        
        # Test 2: Get weight history
        try:
            response = requests.get(
                f"{BASE_URL}/weight-logs/{self.user_id}",
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                weight_logs = response.json()
                if isinstance(weight_logs, list) and len(weight_logs) > 0:
                    self.log_result("Weight History Retrieval", True, f"Retrieved {len(weight_logs)} weight logs")
                else:
                    self.log_result("Weight History Retrieval", False, "No weight logs found")
            else:
                self.log_result("Weight History Retrieval", False, f"Failed to get weight history: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Weight History Retrieval", False, f"Error getting weight history: {str(e)}")
        
        # Test 3: Get weight loss summary
        try:
            response = requests.get(
                f"{BASE_URL}/weight-logs/{self.user_id}/summary",
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                summary = response.json()
                required_fields = ["current_weight", "total_lost", "to_goal", "progress_percentage", "trend"]
                
                if all(field in summary for field in required_fields):
                    self.log_result("Weight Summary", True, f"Weight summary retrieved with all required fields")
                else:
                    missing = [f for f in required_fields if f not in summary]
                    self.log_result("Weight Summary", False, f"Missing fields in summary: {missing}")
            else:
                self.log_result("Weight Summary", False, f"Failed to get weight summary: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Weight Summary", False, f"Error getting weight summary: {str(e)}")
    
    def test_profile_management_apis(self):
        """Test profile management APIs"""
        print("\n=== PROFILE MANAGEMENT TESTS ===")
        
        if not self.session_token:
            self.log_result("Profile Management Setup", False, "No session token available")
            return
        
        # Test 1: Get user profile
        try:
            response = requests.get(
                f"{BASE_URL}/profile/{self.user_id}",
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                profile = response.json()
                self.log_result("Profile Retrieval", True, "Profile retrieved successfully")
            else:
                self.log_result("Profile Retrieval", False, f"Failed to get profile: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Profile Retrieval", False, f"Error getting profile: {str(e)}")
        
        # Test 2: Update profile with height, starting weight, goal weight
        try:
            profile_data = {
                "height_cm": 175.0,
                "starting_weight_kg": 80.0,
                "goal_weight_kg": 70.0,
                "birth_date": "1990-01-01",
                "gender": "male"
            }
            
            response = requests.put(
                f"{BASE_URL}/profile/{self.user_id}",
                json=profile_data,
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                result = response.json()
                self.log_result("Profile Update", True, "Profile updated successfully")
            else:
                self.log_result("Profile Update", False, f"Failed to update profile: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Profile Update", False, f"Error updating profile: {str(e)}")
        
        # Test 3: Upload profile picture
        try:
            # Create a small base64 encoded test image (1x1 pixel PNG)
            test_image_b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
            
            picture_data = {
                "user_id": self.user_id,
                "picture_base64": test_image_b64
            }
            
            response = requests.post(
                f"{BASE_URL}/profile/picture",
                json=picture_data,
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                self.log_result("Profile Picture Upload", True, "Profile picture uploaded successfully")
            else:
                self.log_result("Profile Picture Upload", False, f"Failed to upload profile picture: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Profile Picture Upload", False, f"Error uploading profile picture: {str(e)}")
    
    def test_progress_photos_apis(self):
        """Test progress photos APIs"""
        print("\n=== PROGRESS PHOTOS TESTS ===")
        
        if not self.session_token:
            self.log_result("Progress Photos Setup", False, "No session token available")
            return
        
        photo_id = None
        
        # Test 1: Upload progress photo
        try:
            # Create a small base64 encoded test image
            test_image_b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
            
            photo_data = {
                "user_id": self.user_id,
                "photo_type": "progress",
                "image_base64": test_image_b64,
                "weight_at_photo": 72.5,
                "notes": "Test progress photo"
            }
            
            response = requests.post(
                f"{BASE_URL}/progress-photos",
                json=photo_data,
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                photo_result = response.json()
                photo_id = photo_result.get("id")
                self.log_result("Progress Photo Upload", True, "Progress photo uploaded successfully")
            else:
                self.log_result("Progress Photo Upload", False, f"Failed to upload progress photo: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Progress Photo Upload", False, f"Error uploading progress photo: {str(e)}")
        
        # Test 2: Get all progress photos
        try:
            response = requests.get(
                f"{BASE_URL}/progress-photos/{self.user_id}",
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                photos = response.json()
                if isinstance(photos, list):
                    self.log_result("Progress Photos Retrieval", True, f"Retrieved {len(photos)} progress photos")
                else:
                    self.log_result("Progress Photos Retrieval", False, "Invalid response format for progress photos")
            else:
                self.log_result("Progress Photos Retrieval", False, f"Failed to get progress photos: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Progress Photos Retrieval", False, f"Error getting progress photos: {str(e)}")
        
        # Test 3: Delete a progress photo (if we have one)
        if photo_id:
            try:
                response = requests.delete(
                    f"{BASE_URL}/progress-photos/{self.user_id}/{photo_id}",
                    headers=self.get_headers()
                )
                
                if response.status_code == 200:
                    self.log_result("Progress Photo Deletion", True, "Progress photo deleted successfully")
                else:
                    self.log_result("Progress Photo Deletion", False, f"Failed to delete progress photo: {response.status_code}", response.text)
                    
            except Exception as e:
                self.log_result("Progress Photo Deletion", False, f"Error deleting progress photo: {str(e)}")
    
    def test_steps_miles_tracking_apis(self):
        """Test steps and miles tracking APIs"""
        print("\n=== STEPS & MILES TRACKING TESTS ===")
        
        if not self.session_token:
            self.log_result("Steps/Miles Setup", False, "No session token available")
            return
        
        # Test 1: Log steps
        try:
            steps_data = {
                "user_id": self.user_id,
                "steps": 5000
            }
            
            response = requests.post(
                f"{BASE_URL}/steps",
                json=steps_data,
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                result = response.json()
                self.log_result("Steps Logging", True, f"Steps logged successfully: {result.get('total_today', 'N/A')} total today")
            else:
                self.log_result("Steps Logging", False, f"Failed to log steps: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Steps Logging", False, f"Error logging steps: {str(e)}")
        
        # Test 2: Get today's steps
        try:
            response = requests.get(
                f"{BASE_URL}/steps/{self.user_id}/today",
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                steps_data = response.json()
                steps_count = steps_data.get("steps", 0)
                self.log_result("Today's Steps Retrieval", True, f"Retrieved today's steps: {steps_count}")
            else:
                self.log_result("Today's Steps Retrieval", False, f"Failed to get today's steps: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Today's Steps Retrieval", False, f"Error getting today's steps: {str(e)}")
        
        # Test 3: Log miles
        try:
            miles_data = {
                "user_id": self.user_id,
                "miles": 2.5,
                "activity_type": "run",
                "duration_minutes": 25
            }
            
            response = requests.post(
                f"{BASE_URL}/miles",
                json=miles_data,
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                result = response.json()
                self.log_result("Miles Logging", True, f"Miles logged successfully: {result.get('total_today', 'N/A')} total today")
            else:
                self.log_result("Miles Logging", False, f"Failed to log miles: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Miles Logging", False, f"Error logging miles: {str(e)}")
        
        # Test 4: Get today's miles
        try:
            response = requests.get(
                f"{BASE_URL}/miles/{self.user_id}/today",
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                miles_data = response.json()
                miles_count = miles_data.get("miles", 0)
                self.log_result("Today's Miles Retrieval", True, f"Retrieved today's miles: {miles_count}")
            else:
                self.log_result("Today's Miles Retrieval", False, f"Failed to get today's miles: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Today's Miles Retrieval", False, f"Error getting today's miles: {str(e)}")
        
        # Test 5: Get personal records
        try:
            response = requests.get(
                f"{BASE_URL}/records/{self.user_id}",
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                records = response.json()
                self.log_result("Personal Records Retrieval", True, f"Retrieved personal records successfully")
            else:
                self.log_result("Personal Records Retrieval", False, f"Failed to get personal records: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_result("Personal Records Retrieval", False, f"Error getting personal records: {str(e)}")
    
    def run_all_tests(self):
        """Run all backend API tests"""
        print("🚀 Starting Backend API Tests for Calorie Tracker App")
        print("=" * 60)
        
        # Step 1: Authentication
        if not self.register_and_login():
            print("\n❌ Authentication failed. Cannot proceed with other tests.")
            return
        
        # Step 2: Test all API groups
        self.test_weight_tracking_apis()
        self.test_profile_management_apis()
        self.test_progress_photos_apis()
        self.test_steps_miles_tracking_apis()
        
        # Step 3: Summary
        self.print_summary()
    
    def print_summary(self):
        """Print test summary"""
        print("\n" + "=" * 60)
        print("📊 TEST SUMMARY")
        print("=" * 60)
        
        total_tests = len(self.test_results)
        passed_tests = len([r for r in self.test_results if r["success"]])
        failed_tests = total_tests - passed_tests
        
        print(f"Total Tests: {total_tests}")
        print(f"✅ Passed: {passed_tests}")
        print(f"❌ Failed: {failed_tests}")
        print(f"Success Rate: {(passed_tests/total_tests)*100:.1f}%")
        
        if failed_tests > 0:
            print("\n🔍 FAILED TESTS:")
            for result in self.test_results:
                if not result["success"]:
                    print(f"  • {result['test']}: {result['message']}")
        
        print("\n" + "=" * 60)

if __name__ == "__main__":
    tester = CalorieTrackerTester()
    tester.run_all_tests()