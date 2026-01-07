#!/usr/bin/env python3
"""
AI-Powered Backend API Testing for Calorie Tracker App
Tests the new meal scanning, barcode scanning, and AI assistant APIs
"""

import asyncio
import httpx
import json
import base64
import os
from datetime import datetime

# Get backend URL from environment
BACKEND_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', 'https://health-buddy-145.preview.emergentagent.com')
API_BASE = f"{BACKEND_URL}/api"

class AITestResults:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.results = []
    
    def add_result(self, test_name, passed, details=""):
        self.results.append({
            "test": test_name,
            "passed": passed,
            "details": details,
            "timestamp": datetime.now().isoformat()
        })
        if passed:
            self.passed += 1
        else:
            self.failed += 1
        
        status = "✅ PASS" if passed else "❌ FAIL"
        print(f"{status}: {test_name}")
        if details:
            print(f"   Details: {details}")
    
    def summary(self):
        total = self.passed + self.failed
        print(f"\n=== AI FEATURES TEST SUMMARY ===")
        print(f"Total Tests: {total}")
        print(f"Passed: {self.passed}")
        print(f"Failed: {self.failed}")
        print(f"Success Rate: {(self.passed/total*100):.1f}%" if total > 0 else "No tests run")
        return self.passed, self.failed

async def test_ai_powered_apis():
    """Test the new AI-powered backend APIs"""
    results = AITestResults()
    
    async with httpx.AsyncClient(timeout=30.0) as client:
        # Step 1: Register/Login a test user
        print("=== STEP 1: User Authentication ===")
        
        # Register test user
        register_data = {
            "email": "aitest@example.com",
            "password": "testpass123",
            "name": "AI Test User"
        }
        
        try:
            response = await client.post(f"{API_BASE}/auth/register", json=register_data)
            if response.status_code == 200:
                user_data = response.json()
                user_id = user_data["user_id"]
                session_token = user_data["session_token"]
                results.add_result("User Registration", True, f"User ID: {user_id}")
            elif response.status_code == 400 and "already registered" in response.text:
                # User exists, try login
                login_data = {"email": register_data["email"], "password": register_data["password"]}
                response = await client.post(f"{API_BASE}/auth/login", json=login_data)
                if response.status_code == 200:
                    user_data = response.json()
                    user_id = user_data["user_id"]
                    session_token = user_data["session_token"]
                    results.add_result("User Login", True, f"User ID: {user_id}")
                else:
                    results.add_result("User Authentication", False, f"Login failed: {response.status_code}")
                    return results
            else:
                results.add_result("User Authentication", False, f"Registration failed: {response.status_code}")
                return results
        except Exception as e:
            results.add_result("User Authentication", False, f"Exception: {str(e)}")
            return results
        
        # Set auth headers
        headers = {"Authorization": f"Bearer {session_token}"}
        
        # Step 2: Test Barcode Scanning API
        print("\n=== STEP 2: Barcode Scanning API ===")
        
        # Test with valid barcode (Kellogg's Frosted Flakes)
        barcode_data = {
            "user_id": user_id,
            "barcode": "038000845109"
        }
        
        try:
            response = await client.post(f"{API_BASE}/scan-barcode", json=barcode_data, headers=headers)
            if response.status_code == 200:
                barcode_result = response.json()
                if barcode_result.get("found") and "Frosted Flakes" in barcode_result.get("name", ""):
                    results.add_result("Barcode Scan - Valid Product", True, 
                                     f"Found: {barcode_result['name']} ({barcode_result['calories']} cal)")
                else:
                    results.add_result("Barcode Scan - Valid Product", False, 
                                     f"Unexpected result: {barcode_result}")
            else:
                results.add_result("Barcode Scan - Valid Product", False, 
                                 f"HTTP {response.status_code}: {response.text}")
        except Exception as e:
            results.add_result("Barcode Scan - Valid Product", False, f"Exception: {str(e)}")
        
        # Test with invalid barcode
        invalid_barcode_data = {
            "user_id": user_id,
            "barcode": "999999999999"
        }
        
        try:
            response = await client.post(f"{API_BASE}/scan-barcode", json=invalid_barcode_data, headers=headers)
            if response.status_code == 200:
                barcode_result = response.json()
                if not barcode_result.get("found"):
                    results.add_result("Barcode Scan - Invalid Product", True, 
                                     "Correctly returned 'not found'")
                else:
                    results.add_result("Barcode Scan - Invalid Product", False, 
                                     "Should not have found invalid barcode")
            else:
                results.add_result("Barcode Scan - Invalid Product", False, 
                                 f"HTTP {response.status_code}: {response.text}")
        except Exception as e:
            results.add_result("Barcode Scan - Invalid Product", False, f"Exception: {str(e)}")
        
        # Step 3: Test AI Assistant API
        print("\n=== STEP 3: AI Assistant API ===")
        
        # Test simple nutrition question
        ai_data = {
            "user_id": user_id,
            "message": "How many calories are in an apple?",
            "chat_type": "nutrition"
        }
        
        try:
            response = await client.post(f"{API_BASE}/ai-assistant", json=ai_data, headers=headers)
            if response.status_code == 200:
                ai_result = response.json()
                if ai_result.get("response") and len(ai_result["response"]) > 10:
                    results.add_result("AI Assistant - Nutrition Query", True, 
                                     f"Response length: {len(ai_result['response'])} chars")
                    
                    # Check if free user limit is working
                    if "queries_remaining_today" in ai_result:
                        remaining = ai_result["queries_remaining_today"]
                        results.add_result("AI Assistant - Free User Limit Tracking", True, 
                                         f"Queries remaining: {remaining}")
                    else:
                        results.add_result("AI Assistant - Free User Limit Tracking", False, 
                                         "No limit tracking found")
                else:
                    results.add_result("AI Assistant - Nutrition Query", False, 
                                     f"Invalid response: {ai_result}")
            else:
                results.add_result("AI Assistant - Nutrition Query", False, 
                                 f"HTTP {response.status_code}: {response.text}")
        except Exception as e:
            results.add_result("AI Assistant - Nutrition Query", False, f"Exception: {str(e)}")
        
        # Test daily query limit for free users
        print("\n=== STEP 4: Testing Daily Query Limit ===")
        
        # Make additional queries to test the 3-query limit
        for i in range(2, 5):  # Queries 2, 3, 4
            query_data = {
                "user_id": user_id,
                "message": f"Test query {i}: What are good protein sources?",
                "chat_type": "general"
            }
            
            try:
                response = await client.post(f"{API_BASE}/ai-assistant", json=query_data, headers=headers)
                if i <= 3:  # Should succeed for queries 2 and 3
                    if response.status_code == 200:
                        results.add_result(f"AI Assistant - Query {i} (within limit)", True, 
                                         "Query successful")
                    else:
                        results.add_result(f"AI Assistant - Query {i} (within limit)", False, 
                                         f"HTTP {response.status_code}")
                else:  # Query 4 should fail (exceed limit)
                    if response.status_code == 403:
                        results.add_result("AI Assistant - Query Limit Enforcement", True, 
                                         "Correctly blocked 4th query")
                    else:
                        results.add_result("AI Assistant - Query Limit Enforcement", False, 
                                         f"Should have blocked query, got HTTP {response.status_code}")
            except Exception as e:
                results.add_result(f"AI Assistant - Query {i}", False, f"Exception: {str(e)}")
        
        # Step 5: Test AI Assistant History
        print("\n=== STEP 5: AI Assistant History ===")
        
        try:
            response = await client.get(f"{API_BASE}/ai-assistant/{user_id}/history", headers=headers)
            if response.status_code == 200:
                history = response.json()
                if isinstance(history, list) and len(history) >= 3:
                    results.add_result("AI Assistant - Chat History", True, 
                                     f"Retrieved {len(history)} chat records")
                else:
                    results.add_result("AI Assistant - Chat History", False, 
                                     f"Expected at least 3 records, got {len(history) if isinstance(history, list) else 'invalid'}")
            else:
                results.add_result("AI Assistant - Chat History", False, 
                                 f"HTTP {response.status_code}: {response.text}")
        except Exception as e:
            results.add_result("AI Assistant - Chat History", False, f"Exception: {str(e)}")
        
        # Step 6: Test Meal Scanning API (endpoint validation only)
        print("\n=== STEP 6: Meal Scanning API Validation ===")
        
        # Create a simple test image (1x1 pixel PNG in base64)
        test_image_b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
        
        meal_data = {
            "user_id": user_id,
            "image_base64": test_image_b64,
            "meal_type": "lunch"
        }
        
        try:
            response = await client.post(f"{API_BASE}/scan-meal", json=meal_data, headers=headers)
            if response.status_code == 200:
                meal_result = response.json()
                # Check if response has expected structure
                if "food_items" in meal_result or "total_calories" in meal_result:
                    results.add_result("Meal Scanning - Endpoint Response", True, 
                                     "Endpoint accepts requests and returns structured data")
                else:
                    results.add_result("Meal Scanning - Endpoint Response", False, 
                                     f"Unexpected response structure: {meal_result}")
            else:
                results.add_result("Meal Scanning - Endpoint Response", False, 
                                 f"HTTP {response.status_code}: {response.text}")
        except Exception as e:
            results.add_result("Meal Scanning - Endpoint Response", False, f"Exception: {str(e)}")
        
        # Step 7: Test Meal Scanning History
        print("\n=== STEP 7: Meal Scanning History ===")
        
        try:
            response = await client.get(f"{API_BASE}/scan-meal/{user_id}/history", headers=headers)
            if response.status_code == 200:
                scan_history = response.json()
                if isinstance(scan_history, list):
                    results.add_result("Meal Scanning - History Retrieval", True, 
                                     f"Retrieved {len(scan_history)} scan records")
                else:
                    results.add_result("Meal Scanning - History Retrieval", False, 
                                     f"Expected list, got {type(scan_history)}")
            else:
                results.add_result("Meal Scanning - History Retrieval", False, 
                                 f"HTTP {response.status_code}: {response.text}")
        except Exception as e:
            results.add_result("Meal Scanning - History Retrieval", False, f"Exception: {str(e)}")
        
        # Step 8: Test Authentication Requirements
        print("\n=== STEP 8: Authentication Requirements ===")
        
        # Test without auth headers
        try:
            response = await client.post(f"{API_BASE}/ai-assistant", json=ai_data)
            if response.status_code == 401:
                results.add_result("Authentication - Unauthorized Access Block", True, 
                                 "Correctly blocked unauthenticated request")
            else:
                results.add_result("Authentication - Unauthorized Access Block", False, 
                                 f"Should have returned 401, got {response.status_code}")
        except Exception as e:
            results.add_result("Authentication - Unauthorized Access Block", False, f"Exception: {str(e)}")
    
    return results

async def main():
    """Main test runner"""
    print("🧪 Testing AI-Powered Backend APIs")
    print("=" * 50)
    
    results = await test_ai_powered_apis()
    
    print("\n" + "=" * 50)
    passed, failed = results.summary()
    
    # Save detailed results
    with open("/app/ai_test_results.json", "w") as f:
        json.dump({
            "summary": {"passed": passed, "failed": failed, "total": passed + failed},
            "results": results.results,
            "timestamp": datetime.now().isoformat()
        }, f, indent=2)
    
    print(f"\nDetailed results saved to: /app/ai_test_results.json")
    
    if failed == 0:
        print("🎉 All tests passed!")
        return 0
    else:
        print(f"⚠️  {failed} test(s) failed")
        return 1

if __name__ == "__main__":
    exit_code = asyncio.run(main())
    exit(exit_code)