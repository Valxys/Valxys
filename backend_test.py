#!/usr/bin/env python3
"""
Comprehensive Backend API Testing for Calorie Tracker App
Tests all authentication, food search, barcode lookup, restaurant, food logging, and subscription APIs
"""

import requests
import json
import sys
from datetime import datetime, timedelta
import os
from pathlib import Path

# Load environment variables to get the correct backend URL
def load_env_file(file_path):
    env_vars = {}
    if os.path.exists(file_path):
        with open(file_path, 'r') as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#') and '=' in line:
                    key, value = line.split('=', 1)
                    env_vars[key] = value.strip('"')
    return env_vars

# Get backend URL from frontend .env file
frontend_env = load_env_file('/app/frontend/.env')
BACKEND_URL = frontend_env.get('EXPO_PUBLIC_BACKEND_URL', 'http://localhost:8001')
API_BASE = f"{BACKEND_URL}/api"

print(f"Testing backend at: {API_BASE}")

class CalorieTrackerTester:
    def __init__(self):
        self.test_results = {
            'authentication': {'passed': 0, 'failed': 0, 'details': []},
            'food_search': {'passed': 0, 'failed': 0, 'details': []},
            'barcode_lookup': {'passed': 0, 'failed': 0, 'details': []},
            'restaurant_apis': {'passed': 0, 'failed': 0, 'details': []},
            'food_logging': {'passed': 0, 'failed': 0, 'details': []},
            'subscription': {'passed': 0, 'failed': 0, 'details': []}
        }
        self.test_user_id = None
        
    def log_result(self, category, test_name, passed, details=""):
        if passed:
            self.test_results[category]['passed'] += 1
            status = "✅ PASS"
        else:
            self.test_results[category]['failed'] += 1
            status = "❌ FAIL"
        
        result = f"{status}: {test_name}"
        if details:
            result += f" - {details}"
        
        self.test_results[category]['details'].append(result)
        print(result)
    
    def test_authentication(self):
        print("\n=== TESTING AUTHENTICATION APIs ===")
        
        # Test 1: Register new user with valid data
        import time
        unique_email = f"user{int(time.time())}@example.com"
        register_data = {
            "email": unique_email,
            "password": "SecurePass123!",
            "name": "Test User"
        }
        
        try:
            response = requests.post(f"{API_BASE}/auth/register", json=register_data)
            if response.status_code == 200:
                user_data = response.json()
                self.test_user_id = user_data.get('id')
                self.log_result('authentication', 'Register new user', True, 
                              f"User created with ID: {self.test_user_id}")
            else:
                self.log_result('authentication', 'Register new user', False, 
                              f"Status: {response.status_code}, Response: {response.text}")
        except Exception as e:
            self.log_result('authentication', 'Register new user', False, f"Exception: {str(e)}")
        
        # Test 2: Try registering with duplicate email (should fail)
        try:
            response = requests.post(f"{API_BASE}/auth/register", json=register_data)
            if response.status_code == 400:
                self.log_result('authentication', 'Duplicate email registration', True, 
                              "Correctly rejected duplicate email")
            else:
                self.log_result('authentication', 'Duplicate email registration', False, 
                              f"Expected 400, got {response.status_code}")
        except Exception as e:
            self.log_result('authentication', 'Duplicate email registration', False, f"Exception: {str(e)}")
        
        # Test 3: Login with valid credentials
        login_data = {
            "email": "sarah.johnson@example.com",
            "password": "SecurePass123!"
        }
        
        try:
            response = requests.post(f"{API_BASE}/auth/login", json=login_data)
            if response.status_code == 200:
                user_data = response.json()
                expected_fields = ['id', 'email', 'name', 'subscription_type']
                has_all_fields = all(field in user_data for field in expected_fields)
                self.log_result('authentication', 'Login with valid credentials', has_all_fields,
                              f"User data structure: {list(user_data.keys())}")
            else:
                self.log_result('authentication', 'Login with valid credentials', False,
                              f"Status: {response.status_code}, Response: {response.text}")
        except Exception as e:
            self.log_result('authentication', 'Login with valid credentials', False, f"Exception: {str(e)}")
        
        # Test 4: Login with invalid credentials (should fail)
        invalid_login = {
            "email": "sarah.johnson@example.com",
            "password": "WrongPassword"
        }
        
        try:
            response = requests.post(f"{API_BASE}/auth/login", json=invalid_login)
            if response.status_code == 401:
                self.log_result('authentication', 'Login with invalid credentials', True,
                              "Correctly rejected invalid credentials")
            else:
                self.log_result('authentication', 'Login with invalid credentials', False,
                              f"Expected 401, got {response.status_code}")
        except Exception as e:
            self.log_result('authentication', 'Login with invalid credentials', False, f"Exception: {str(e)}")
    
    def test_food_search(self):
        print("\n=== TESTING FOOD SEARCH API ===")
        
        # Test 1: Search for general foods
        search_terms = ["chicken", "apple", "rice"]
        
        for term in search_terms:
            try:
                response = requests.get(f"{API_BASE}/foods/search", params={"query": term})
                if response.status_code == 200:
                    foods = response.json()
                    if foods and len(foods) > 0:
                        # Check if response includes required nutrition data
                        first_food = foods[0]
                        required_fields = ['name', 'calories', 'protein', 'carbs', 'fat', 'serving_size']
                        has_nutrition = all(field in first_food for field in required_fields)
                        self.log_result('food_search', f'Search for "{term}"', has_nutrition,
                                      f"Found {len(foods)} results with nutrition data")
                    else:
                        self.log_result('food_search', f'Search for "{term}"', False, "No results returned")
                else:
                    self.log_result('food_search', f'Search for "{term}"', False,
                                  f"Status: {response.status_code}")
            except Exception as e:
                self.log_result('food_search', f'Search for "{term}"', False, f"Exception: {str(e)}")
        
        # Test 2: Search for restaurant items
        restaurant_terms = ["McDonald's", "Big Mac", "Subway"]
        
        for term in restaurant_terms:
            try:
                response = requests.get(f"{API_BASE}/foods/search", params={"query": term})
                if response.status_code == 200:
                    foods = response.json()
                    restaurant_items = [f for f in foods if f.get('category') == 'restaurant']
                    self.log_result('food_search', f'Restaurant search "{term}"', len(restaurant_items) > 0,
                                  f"Found {len(restaurant_items)} restaurant items")
                else:
                    self.log_result('food_search', f'Restaurant search "{term}"', False,
                                  f"Status: {response.status_code}")
            except Exception as e:
                self.log_result('food_search', f'Restaurant search "{term}"', False, f"Exception: {str(e)}")
    
    def test_barcode_lookup(self):
        print("\n=== TESTING BARCODE LOOKUP API ===")
        
        # Test with valid barcodes from mock database
        valid_barcodes = [
            ("049000042566", "Coca-Cola"),
            ("028400056212", "Lay's Classic Chips"),
            ("040000516538", "Snickers Bar")
        ]
        
        for barcode, expected_name in valid_barcodes:
            try:
                response = requests.get(f"{API_BASE}/foods/barcode/{barcode}")
                if response.status_code == 200:
                    food = response.json()
                    name_matches = expected_name.lower() in food.get('name', '').lower()
                    has_nutrition = all(field in food for field in ['calories', 'protein', 'carbs', 'fat'])
                    success = name_matches and has_nutrition
                    self.log_result('barcode_lookup', f'Valid barcode {barcode}', success,
                                  f"Found: {food.get('name', 'Unknown')}")
                else:
                    self.log_result('barcode_lookup', f'Valid barcode {barcode}', False,
                                  f"Status: {response.status_code}")
            except Exception as e:
                self.log_result('barcode_lookup', f'Valid barcode {barcode}', False, f"Exception: {str(e)}")
        
        # Test with invalid barcode (should return 404)
        try:
            response = requests.get(f"{API_BASE}/foods/barcode/999999999999")
            if response.status_code == 404:
                self.log_result('barcode_lookup', 'Invalid barcode', True, "Correctly returned 404")
            else:
                self.log_result('barcode_lookup', 'Invalid barcode', False,
                              f"Expected 404, got {response.status_code}")
        except Exception as e:
            self.log_result('barcode_lookup', 'Invalid barcode', False, f"Exception: {str(e)}")
    
    def test_restaurant_apis(self):
        print("\n=== TESTING RESTAURANT APIs ===")
        
        # Test 1: Get list of all restaurants
        try:
            response = requests.get(f"{API_BASE}/foods/restaurants")
            if response.status_code == 200:
                restaurants = response.json()
                expected_restaurants = ["McDonald's", "Subway", "Starbucks", "Pizza Hut", "Chipotle"]
                found_restaurants = [r for r in expected_restaurants if r in restaurants]
                success = len(found_restaurants) >= 3  # At least 3 expected restaurants
                self.log_result('restaurant_apis', 'Get restaurants list', success,
                              f"Found {len(restaurants)} restaurants: {restaurants}")
            else:
                self.log_result('restaurant_apis', 'Get restaurants list', False,
                              f"Status: {response.status_code}")
        except Exception as e:
            self.log_result('restaurant_apis', 'Get restaurants list', False, f"Exception: {str(e)}")
        
        # Test 2: Get menu items for specific restaurants
        test_restaurants = ["McDonald's", "Subway", "Chipotle"]
        
        for restaurant in test_restaurants:
            try:
                response = requests.get(f"{API_BASE}/foods/restaurant/{restaurant}")
                if response.status_code == 200:
                    menu_items = response.json()
                    if menu_items and len(menu_items) > 0:
                        # Check nutrition data completeness
                        first_item = menu_items[0]
                        has_nutrition = all(field in first_item for field in ['calories', 'protein', 'carbs', 'fat'])
                        self.log_result('restaurant_apis', f'{restaurant} menu items', has_nutrition,
                                      f"Found {len(menu_items)} items with nutrition data")
                    else:
                        self.log_result('restaurant_apis', f'{restaurant} menu items', False, "No menu items found")
                else:
                    self.log_result('restaurant_apis', f'{restaurant} menu items', False,
                                  f"Status: {response.status_code}")
            except Exception as e:
                self.log_result('restaurant_apis', f'{restaurant} menu items', False, f"Exception: {str(e)}")
    
    def test_food_logging(self):
        print("\n=== TESTING FOOD LOGGING APIs ===")
        
        if not self.test_user_id:
            self.log_result('food_logging', 'All food logging tests', False, "No test user ID available")
            return
        
        # Test 1: Create food log entry
        log_data = {
            "user_id": self.test_user_id,
            "food_name": "Grilled Chicken Breast",
            "calories": 165,
            "protein": 31,
            "carbs": 0,
            "fat": 3.6,
            "serving_size": "100g",
            "quantity": 1.5,
            "meal_type": "lunch"
        }
        
        created_log_id = None
        try:
            response = requests.post(f"{API_BASE}/food-logs", json=log_data)
            if response.status_code == 200:
                log_result = response.json()
                created_log_id = log_result.get('id')
                has_required_fields = all(field in log_result for field in ['id', 'user_id', 'food_name', 'calories'])
                self.log_result('food_logging', 'Create food log entry', has_required_fields,
                              f"Created log with ID: {created_log_id}")
            else:
                self.log_result('food_logging', 'Create food log entry', False,
                              f"Status: {response.status_code}, Response: {response.text}")
        except Exception as e:
            self.log_result('food_logging', 'Create food log entry', False, f"Exception: {str(e)}")
        
        # Test 2: Get food logs for today
        try:
            response = requests.get(f"{API_BASE}/food-logs/{self.test_user_id}")
            if response.status_code == 200:
                logs = response.json()
                self.log_result('food_logging', 'Get food logs for today', True,
                              f"Retrieved {len(logs)} logs for today")
            else:
                self.log_result('food_logging', 'Get food logs for today', False,
                              f"Status: {response.status_code}")
        except Exception as e:
            self.log_result('food_logging', 'Get food logs for today', False, f"Exception: {str(e)}")
        
        # Test 3: Get food logs for specific date
        specific_date = datetime.now().strftime("%Y-%m-%d")
        try:
            response = requests.get(f"{API_BASE}/food-logs/{self.test_user_id}", params={"date": specific_date})
            if response.status_code == 200:
                logs = response.json()
                self.log_result('food_logging', 'Get food logs for specific date', True,
                              f"Retrieved {len(logs)} logs for {specific_date}")
            else:
                self.log_result('food_logging', 'Get food logs for specific date', False,
                              f"Status: {response.status_code}")
        except Exception as e:
            self.log_result('food_logging', 'Get food logs for specific date', False, f"Exception: {str(e)}")
        
        # Test 4: Get daily summary
        try:
            response = requests.get(f"{API_BASE}/food-logs/{self.test_user_id}/summary")
            if response.status_code == 200:
                summary = response.json()
                required_fields = ['total_calories', 'total_protein', 'total_carbs', 'total_fat', 'meals_count']
                has_all_fields = all(field in summary for field in required_fields)
                # Verify calculations (should include our test entry: 165 * 1.5 = 247.5 calories)
                calories_correct = summary.get('total_calories', 0) >= 247
                self.log_result('food_logging', 'Get daily summary', has_all_fields and calories_correct,
                              f"Summary: {summary}")
            else:
                self.log_result('food_logging', 'Get daily summary', False,
                              f"Status: {response.status_code}")
        except Exception as e:
            self.log_result('food_logging', 'Get daily summary', False, f"Exception: {str(e)}")
        
        # Test 5: Delete food log entry
        if created_log_id:
            try:
                response = requests.delete(f"{API_BASE}/food-logs/{created_log_id}")
                if response.status_code == 200:
                    self.log_result('food_logging', 'Delete food log entry', True, "Successfully deleted log entry")
                else:
                    self.log_result('food_logging', 'Delete food log entry', False,
                                  f"Status: {response.status_code}")
            except Exception as e:
                self.log_result('food_logging', 'Delete food log entry', False, f"Exception: {str(e)}")
    
    def test_subscription(self):
        print("\n=== TESTING SUBSCRIPTION API ===")
        
        if not self.test_user_id:
            self.log_result('subscription', 'All subscription tests', False, "No test user ID available")
            return
        
        # Test 1: Update user to trial subscription
        trial_data = {
            "user_id": self.test_user_id,
            "subscription_type": "trial"
        }
        
        try:
            response = requests.post(f"{API_BASE}/subscription/update", json=trial_data)
            if response.status_code == 200:
                result = response.json()
                self.log_result('subscription', 'Update to trial subscription', True,
                              f"Updated to trial: {result}")
            else:
                self.log_result('subscription', 'Update to trial subscription', False,
                              f"Status: {response.status_code}, Response: {response.text}")
        except Exception as e:
            self.log_result('subscription', 'Update to trial subscription', False, f"Exception: {str(e)}")
        
        # Test 2: Update user to monthly subscription ($9.99)
        monthly_data = {
            "user_id": self.test_user_id,
            "subscription_type": "monthly"
        }
        
        try:
            response = requests.post(f"{API_BASE}/subscription/update", json=monthly_data)
            if response.status_code == 200:
                result = response.json()
                self.log_result('subscription', 'Update to monthly subscription', True,
                              f"Updated to monthly: {result}")
            else:
                self.log_result('subscription', 'Update to monthly subscription', False,
                              f"Status: {response.status_code}")
        except Exception as e:
            self.log_result('subscription', 'Update to monthly subscription', False, f"Exception: {str(e)}")
        
        # Test 3: Update user to yearly subscription ($79.99)
        yearly_data = {
            "user_id": self.test_user_id,
            "subscription_type": "yearly"
        }
        
        try:
            response = requests.post(f"{API_BASE}/subscription/update", json=yearly_data)
            if response.status_code == 200:
                result = response.json()
                self.log_result('subscription', 'Update to yearly subscription', True,
                              f"Updated to yearly: {result}")
            else:
                self.log_result('subscription', 'Update to yearly subscription', False,
                              f"Status: {response.status_code}")
        except Exception as e:
            self.log_result('subscription', 'Update to yearly subscription', False, f"Exception: {str(e)}")
        
        # Test 4: Verify subscription dates are set correctly
        try:
            response = requests.get(f"{API_BASE}/users/{self.test_user_id}")
            if response.status_code == 200:
                user = response.json()
                has_subscription_fields = all(field in user for field in ['subscription_type', 'subscription_start', 'subscription_end'])
                subscription_type_correct = user.get('subscription_type') == 'yearly'
                self.log_result('subscription', 'Verify subscription dates', has_subscription_fields and subscription_type_correct,
                              f"User subscription: {user.get('subscription_type')}, Start: {user.get('subscription_start')}, End: {user.get('subscription_end')}")
            else:
                self.log_result('subscription', 'Verify subscription dates', False,
                              f"Status: {response.status_code}")
        except Exception as e:
            self.log_result('subscription', 'Verify subscription dates', False, f"Exception: {str(e)}")
    
    def run_all_tests(self):
        print("🚀 Starting Comprehensive Backend API Testing...")
        print(f"Backend URL: {API_BASE}")
        
        self.test_authentication()
        self.test_food_search()
        self.test_barcode_lookup()
        self.test_restaurant_apis()
        self.test_food_logging()
        self.test_subscription()
        
        self.print_summary()
    
    def print_summary(self):
        print("\n" + "="*60)
        print("📊 TEST RESULTS SUMMARY")
        print("="*60)
        
        total_passed = 0
        total_failed = 0
        
        for category, results in self.test_results.items():
            passed = results['passed']
            failed = results['failed']
            total_passed += passed
            total_failed += failed
            
            status = "✅" if failed == 0 else "❌" if passed == 0 else "⚠️"
            print(f"{status} {category.upper().replace('_', ' ')}: {passed} passed, {failed} failed")
            
            # Show failed tests details
            if failed > 0:
                failed_tests = [detail for detail in results['details'] if detail.startswith("❌")]
                for failed_test in failed_tests:
                    print(f"    {failed_test}")
        
        print("-" * 60)
        print(f"OVERALL: {total_passed} passed, {total_failed} failed")
        
        if total_failed == 0:
            print("🎉 ALL TESTS PASSED! Backend APIs are working correctly.")
        else:
            print(f"⚠️  {total_failed} tests failed. Please check the issues above.")
        
        return total_failed == 0

if __name__ == "__main__":
    tester = CalorieTrackerTester()
    success = tester.run_all_tests()
    sys.exit(0 if success else 1)