from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header, Request
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timedelta, timezone
import httpx
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Stripe Configuration (Test Mode)
STRIPE_SECRET_KEY = os.environ.get('STRIPE_SECRET_KEY', 'sk_test_demo')
STRIPE_PUBLISHABLE_KEY = os.environ.get('STRIPE_PUBLISHABLE_KEY', 'pk_test_demo')
STRIPE_WEBHOOK_SECRET = os.environ.get('STRIPE_WEBHOOK_SECRET', 'whsec_demo')

# Subscription Plans
SUBSCRIPTION_PLANS = {
    "monthly": {
        "name": "Premium Monthly",
        "price": 999,  # $9.99 in cents
        "interval": "month",
        "trial_days": 7
    },
    "yearly": {
        "name": "Premium Yearly",
        "price": 7999,  # $79.99 in cents
        "interval": "year",
        "trial_days": 7,
        "savings": 4000  # Saves $40
    }
}

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# ==================== MODELS ====================

class User(BaseModel):
    user_id: str
    email: EmailStr
    name: str
    picture: Optional[str] = None
    subscription_type: str = "free"  # free, trial, monthly, yearly
    subscription_start: Optional[datetime] = None
    subscription_end: Optional[datetime] = None
    daily_food_limit: int = 10  # free users limited to 10 foods/day
    calorie_goal: Optional[int] = 2000
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserSession(BaseModel):
    user_id: str
    session_token: str
    expires_at: datetime
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SessionDataRequest(BaseModel):
    session_id: str

class SessionDataResponse(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str]
    session_token: str

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class FoodItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    calories: float
    protein: float = 0
    carbs: float = 0
    fat: float = 0
    serving_size: str = "1 serving"
    barcode: Optional[str] = None
    category: str = "general"
    restaurant: Optional[str] = None

class FoodLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    food_name: str
    calories: float
    protein: float = 0
    carbs: float = 0
    fat: float = 0
    serving_size: str
    quantity: float = 1
    meal_type: str = "snack"
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))

class FoodLogCreate(BaseModel):
    user_id: str
    food_name: str
    calories: float
    protein: float = 0
    carbs: float = 0
    fat: float = 0
    serving_size: str = "1 serving"
    quantity: float = 1
    meal_type: str = "snack"

class SubscriptionUpdate(BaseModel):
    user_id: str
    subscription_type: str

class AISearchRequest(BaseModel):
    query: str
    user_id: str

class Notification(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    title: str
    body: str
    read: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class PasswordResetRequest(BaseModel):
    email: EmailStr

class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str

class ProfilePictureUpdate(BaseModel):
    user_id: str
    picture_base64: str

class StepLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    steps: int
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class MilesLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    miles: float
    activity_type: str = "walk"  # walk, run, other
    duration_minutes: int = 0
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class PersonalRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    record_type: str  # steps, miles, calories_burned
    value: float
    date: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class StepLogCreate(BaseModel):
    user_id: str
    steps: int

class MilesLogCreate(BaseModel):
    user_id: str
    miles: float
    activity_type: str = "walk"
    duration_minutes: int = 0


class Exercise(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    calories_per_minute: float
    category: str  # cardio, strength, sports, flexibility, daily
    intensity: str  # low, moderate, high

class ExerciseLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    exercise_name: str
    duration_minutes: float
    calories_burned: float
    category: str
    intensity: str
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))

class ExerciseLogCreate(BaseModel):
    user_id: str
    exercise_name: str
    duration_minutes: float
    calories_per_minute: float
    category: str
    intensity: str

class WeightLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    weight_kg: float
    weight_lbs: float
    bmi: Optional[float] = None
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))

class WeightLogCreate(BaseModel):
    user_id: str
    weight_kg: Optional[float] = None
    weight_lbs: Optional[float] = None
    height_cm: Optional[float] = None
    notes: Optional[str] = None

class UserProfileUpdate(BaseModel):
    height_cm: Optional[float] = None
    height_ft: Optional[float] = None
    height_in: Optional[float] = None
    starting_weight_kg: Optional[float] = None
    goal_weight_kg: Optional[float] = None
    birth_date: Optional[str] = None
    gender: Optional[str] = None

class ProgressPhoto(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    photo_type: str  # before, after, progress
    image_base64: str
    weight_at_photo: Optional[float] = None
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    notes: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ProgressPhotoCreate(BaseModel):
    user_id: str
    photo_type: str
    image_base64: str
    weight_at_photo: Optional[float] = None
    notes: Optional[str] = None

class WaterLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    glasses: int
    ml: float
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))

class WaterLogCreate(BaseModel):
    user_id: str
    glasses: int = 1

class Goal(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    goal_type: str  # calorie, weight, water, exercise
    target_value: float
    current_value: float = 0
    deadline: Optional[datetime] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    achieved: bool = False

class GoalCreate(BaseModel):
    user_id: str
    goal_type: str
    target_value: float
    deadline: Optional[str] = None

class ChatMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    message: str
    response: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ChatRequest(BaseModel):
    user_id: str
    message: str
    chat_type: str = "general"  # general, meal_plan, workout, nutrition

class MealScanRequest(BaseModel):
    user_id: str
    image_base64: str
    meal_type: str = "meal"  # breakfast, lunch, dinner, snack, meal

class MealScanResponse(BaseModel):
    food_items: List[dict]
    total_calories: int
    total_protein: float
    total_carbs: float
    total_fat: float
    meal_suggestions: Optional[List[str]] = None
    healthier_alternatives: Optional[List[dict]] = None

class BarcodeScanRequest(BaseModel):
    user_id: str
    barcode: str

# ==================== AUTH HELPERS ====================

async def get_current_user(authorization: Optional[str] = Header(None)) -> Optional[User]:
    if not authorization:
        return None
    
    token = authorization.replace("Bearer ", "")
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    
    if not session:
        return None
    
    # Check expiry
    expires_at = session["expires_at"]
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    
    if expires_at <= datetime.now(timezone.utc):
        return None
    
    user_doc = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if user_doc:
        return User(**user_doc)
    return None

async def require_user(current_user: Optional[User] = Depends(get_current_user)) -> User:
    if not current_user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return current_user

# ==================== EXPANDED FOOD DATABASE ====================

MOCK_FOOD_DATABASE = [
    # Common Foods
    {"name": "Apple", "calories": 95, "protein": 0.5, "carbs": 25, "fat": 0.3, "serving_size": "1 medium", "category": "general"},
    {"name": "Banana", "calories": 105, "protein": 1.3, "carbs": 27, "fat": 0.4, "serving_size": "1 medium", "category": "general"},
    {"name": "Orange", "calories": 62, "protein": 1.2, "carbs": 15, "fat": 0.2, "serving_size": "1 medium", "category": "general"},
    {"name": "Strawberries", "calories": 49, "protein": 1, "carbs": 12, "fat": 0.5, "serving_size": "1 cup", "category": "general"},
    {"name": "Grapes", "calories": 104, "protein": 1.1, "carbs": 27, "fat": 0.2, "serving_size": "1 cup", "category": "general"},
    {"name": "Watermelon", "calories": 46, "protein": 0.9, "carbs": 11, "fat": 0.2, "serving_size": "1 cup", "category": "general"},
    {"name": "Chicken Breast", "calories": 165, "protein": 31, "carbs": 0, "fat": 3.6, "serving_size": "100g", "category": "general"},
    {"name": "Ground Beef", "calories": 250, "protein": 26, "carbs": 0, "fat": 17, "serving_size": "100g", "category": "general"},
    {"name": "Salmon", "calories": 206, "protein": 22, "carbs": 0, "fat": 13, "serving_size": "100g", "category": "general"},
    {"name": "Tuna", "calories": 132, "protein": 28, "carbs": 0, "fat": 1.3, "serving_size": "100g", "category": "general"},
    {"name": "Shrimp", "calories": 99, "protein": 24, "carbs": 0.2, "fat": 0.3, "serving_size": "100g", "category": "general"},
    {"name": "Rice", "calories": 130, "protein": 2.7, "carbs": 28, "fat": 0.3, "serving_size": "1 cup cooked", "category": "general"},
    {"name": "Pasta", "calories": 200, "protein": 7, "carbs": 40, "fat": 1.3, "serving_size": "1 cup cooked", "category": "general"},
    {"name": "Bread", "calories": 79, "protein": 2.7, "carbs": 15, "fat": 1, "serving_size": "1 slice", "category": "general"},
    {"name": "Oatmeal", "calories": 150, "protein": 5, "carbs": 27, "fat": 3, "serving_size": "1 cup cooked", "category": "general"},
    {"name": "Egg", "calories": 78, "protein": 6.3, "carbs": 0.6, "fat": 5.3, "serving_size": "1 large", "category": "general"},
    {"name": "Milk", "calories": 149, "protein": 8, "carbs": 12, "fat": 8, "serving_size": "1 cup", "category": "general"},
    {"name": "Yogurt", "calories": 100, "protein": 10, "carbs": 13, "fat": 0.4, "serving_size": "1 cup", "category": "general"},
    {"name": "Cheese", "calories": 113, "protein": 7, "carbs": 0.9, "fat": 9, "serving_size": "1 oz", "category": "general"},
    {"name": "Broccoli", "calories": 55, "protein": 3.7, "carbs": 11, "fat": 0.6, "serving_size": "1 cup", "category": "general"},
    {"name": "Carrots", "calories": 52, "protein": 1.2, "carbs": 12, "fat": 0.3, "serving_size": "1 cup", "category": "general"},
    {"name": "Spinach", "calories": 7, "protein": 0.9, "carbs": 1.1, "fat": 0.1, "serving_size": "1 cup", "category": "general"},
    {"name": "Potato", "calories": 163, "protein": 4.3, "carbs": 37, "fat": 0.2, "serving_size": "1 medium", "category": "general"},
    {"name": "Sweet Potato", "calories": 112, "protein": 2, "carbs": 26, "fat": 0.1, "serving_size": "1 medium", "category": "general"},
    {"name": "Avocado", "calories": 234, "protein": 3, "carbs": 12, "fat": 21, "serving_size": "1 whole", "category": "general"},
    {"name": "Almonds", "calories": 164, "protein": 6, "carbs": 6, "fat": 14, "serving_size": "1 oz", "category": "general"},
    {"name": "Peanut Butter", "calories": 188, "protein": 8, "carbs": 7, "fat": 16, "serving_size": "2 tbsp", "category": "general"},
    
    # McDonald's (Expanded)
    {"name": "Big Mac", "calories": 563, "protein": 26, "carbs": 46, "fat": 33, "serving_size": "1 burger", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Quarter Pounder with Cheese", "calories": 520, "protein": 26, "carbs": 42, "fat": 26, "serving_size": "1 burger", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "McChicken", "calories": 400, "protein": 14, "carbs": 39, "fat": 21, "serving_size": "1 sandwich", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Filet-O-Fish", "calories": 390, "protein": 16, "carbs": 39, "fat": 19, "serving_size": "1 sandwich", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Chicken McNuggets", "calories": 170, "protein": 9, "carbs": 10, "fat": 10, "serving_size": "4 pieces", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "French Fries Small", "calories": 230, "protein": 3, "carbs": 29, "fat": 11, "serving_size": "Small", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "French Fries Medium", "calories": 320, "protein": 4, "carbs": 43, "fat": 15, "serving_size": "Medium", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "French Fries Large", "calories": 490, "protein": 7, "carbs": 66, "fat": 23, "serving_size": "Large", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "McFlurry with Oreo", "calories": 510, "protein": 13, "carbs": 80, "fat": 16, "serving_size": "Regular", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "McFlurry with M&M's", "calories": 640, "protein": 16, "carbs": 96, "fat": 21, "serving_size": "Regular", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Egg McMuffin", "calories": 310, "protein": 17, "carbs": 31, "fat": 13, "serving_size": "1 sandwich", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Sausage McMuffin with Egg", "calories": 480, "protein": 21, "carbs": 31, "fat": 30, "serving_size": "1 sandwich", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Hotcakes", "calories": 580, "protein": 9, "carbs": 102, "fat": 15, "serving_size": "3 cakes", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Hash Browns", "calories": 140, "protein": 1, "carbs": 15, "fat": 9, "serving_size": "1 serving", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Apple Pie", "calories": 230, "protein": 2, "carbs": 33, "fat": 10, "serving_size": "1 pie", "category": "restaurant", "restaurant": "McDonald's"},
    
    # Subway (Expanded)
    {"name": "Turkey Breast Sub", "calories": 280, "protein": 18, "carbs": 46, "fat": 3.5, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Italian BMT", "calories": 390, "protein": 19, "carbs": 45, "fat": 14, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Veggie Delite", "calories": 230, "protein": 9, "carbs": 44, "fat": 2.5, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Meatball Marinara", "calories": 480, "protein": 21, "carbs": 59, "fat": 17, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Spicy Italian", "calories": 480, "protein": 20, "carbs": 46, "fat": 24, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Tuna Sub", "calories": 470, "protein": 19, "carbs": 45, "fat": 23, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Chicken Teriyaki", "calories": 340, "protein": 21, "carbs": 52, "fat": 4.5, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Steak & Cheese", "calories": 360, "protein": 23, "carbs": 46, "fat": 9, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Subway Club", "calories": 310, "protein": 23, "carbs": 46, "fat": 4.5, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Black Forest Ham", "calories": 290, "protein": 18, "carbs": 47, "fat": 4.5, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    
    # Starbucks (Expanded)
    {"name": "Caffe Latte Grande", "calories": 190, "protein": 13, "carbs": 19, "fat": 7, "serving_size": "Grande", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Caramel Frappuccino", "calories": 370, "protein": 5, "carbs": 54, "fat": 15, "serving_size": "Grande", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Pumpkin Spice Latte", "calories": 380, "protein": 14, "carbs": 52, "fat": 14, "serving_size": "Grande", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "White Chocolate Mocha", "calories": 430, "protein": 12, "carbs": 54, "fat": 18, "serving_size": "Grande", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Iced Coffee", "calories": 60, "protein": 0, "carbs": 14, "fat": 0, "serving_size": "Grande", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Cold Brew", "calories": 5, "protein": 0, "carbs": 0, "fat": 0, "serving_size": "Grande", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Cappuccino", "calories": 120, "protein": 8, "carbs": 12, "fat": 4, "serving_size": "Grande", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Blueberry Muffin", "calories": 380, "protein": 6, "carbs": 54, "fat": 16, "serving_size": "1 muffin", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Chocolate Chip Cookie", "calories": 240, "protein": 3, "carbs": 32, "fat": 11, "serving_size": "1 cookie", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Bacon Egg Bites", "calories": 310, "protein": 19, "carbs": 9, "fat": 22, "serving_size": "2 bites", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Everything Bagel", "calories": 280, "protein": 11, "carbs": 55, "fat": 2, "serving_size": "1 bagel", "category": "restaurant", "restaurant": "Starbucks"},
    
    # Pizza Hut (Expanded)
    {"name": "Pepperoni Pizza", "calories": 300, "protein": 13, "carbs": 30, "fat": 13, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "Cheese Pizza", "calories": 240, "protein": 11, "carbs": 29, "fat": 9, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "Supreme Pizza", "calories": 320, "protein": 13, "carbs": 31, "fat": 15, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "Meat Lovers Pizza", "calories": 350, "protein": 16, "carbs": 29, "fat": 19, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "Veggie Lovers Pizza", "calories": 220, "protein": 9, "carbs": 30, "fat": 7, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "BBQ Chicken Pizza", "calories": 270, "protein": 14, "carbs": 32, "fat": 9, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "Hawaiian Pizza", "calories": 260, "protein": 12, "carbs": 31, "fat": 9, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "Buffalo Wings", "calories": 80, "protein": 8, "carbs": 1, "fat": 5, "serving_size": "1 wing", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "Breadsticks", "calories": 140, "protein": 4, "carbs": 20, "fat": 5, "serving_size": "1 stick", "category": "restaurant", "restaurant": "Pizza Hut"},
    
    # Chipotle (Expanded)
    {"name": "Chicken Bowl", "calories": 540, "protein": 40, "carbs": 53, "fat": 16, "serving_size": "1 bowl", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Steak Burrito", "calories": 810, "protein": 45, "carbs": 82, "fat": 30, "serving_size": "1 burrito", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Carnitas Bowl", "calories": 580, "protein": 32, "carbs": 53, "fat": 24, "serving_size": "1 bowl", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Barbacoa Burrito", "calories": 830, "protein": 47, "carbs": 82, "fat": 31, "serving_size": "1 burrito", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Sofritas Bowl", "calories": 495, "protein": 16, "carbs": 56, "fat": 22, "serving_size": "1 bowl", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Chicken Tacos", "calories": 490, "protein": 38, "carbs": 47, "fat": 14, "serving_size": "3 tacos", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Chips & Guacamole", "calories": 770, "protein": 10, "carbs": 74, "fat": 50, "serving_size": "1 serving", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Chips & Queso", "calories": 780, "protein": 16, "carbs": 80, "fat": 43, "serving_size": "1 serving", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Black Beans", "calories": 120, "protein": 8, "carbs": 23, "fat": 1, "serving_size": "1 serving", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Brown Rice", "calories": 210, "protein": 5, "carbs": 36, "fat": 6, "serving_size": "1 serving", "category": "restaurant", "restaurant": "Chipotle"},
    
    # Burger King
    {"name": "Whopper", "calories": 657, "protein": 28, "carbs": 49, "fat": 40, "serving_size": "1 burger", "category": "restaurant", "restaurant": "Burger King"},
    {"name": "Whopper Jr", "calories": 310, "protein": 13, "carbs": 27, "fat": 18, "serving_size": "1 burger", "category": "restaurant", "restaurant": "Burger King"},
    {"name": "Chicken Fries", "calories": 280, "protein": 13, "carbs": 20, "fat": 17, "serving_size": "9 pieces", "category": "restaurant", "restaurant": "Burger King"},
    {"name": "Impossible Whopper", "calories": 630, "protein": 25, "carbs": 58, "fat": 34, "serving_size": "1 burger", "category": "restaurant", "restaurant": "Burger King"},
    {"name": "Onion Rings", "calories": 410, "protein": 5, "carbs": 53, "fat": 20, "serving_size": "Medium", "category": "restaurant", "restaurant": "Burger King"},
    {"name": "Chicken Nuggets", "calories": 190, "protein": 9, "carbs": 12, "fat": 12, "serving_size": "4 pieces", "category": "restaurant", "restaurant": "Burger King"},
    {"name": "Bacon King", "calories": 1190, "protein": 61, "carbs": 49, "fat": 84, "serving_size": "1 burger", "category": "restaurant", "restaurant": "Burger King"},
    
    # Taco Bell
    {"name": "Crunchy Taco", "calories": 170, "protein": 8, "carbs": 13, "fat": 10, "serving_size": "1 taco", "category": "restaurant", "restaurant": "Taco Bell"},
    {"name": "Soft Taco", "calories": 180, "protein": 9, "carbs": 18, "fat": 9, "serving_size": "1 taco", "category": "restaurant", "restaurant": "Taco Bell"},
    {"name": "Beef Burrito", "calories": 430, "protein": 16, "carbs": 50, "fat": 17, "serving_size": "1 burrito", "category": "restaurant", "restaurant": "Taco Bell"},
    {"name": "Chicken Quesadilla", "calories": 510, "protein": 27, "carbs": 38, "fat": 27, "serving_size": "1 quesadilla", "category": "restaurant", "restaurant": "Taco Bell"},
    {"name": "Nachos Supreme", "calories": 440, "protein": 13, "carbs": 41, "fat": 24, "serving_size": "1 serving", "category": "restaurant", "restaurant": "Taco Bell"},
    {"name": "Crunchwrap Supreme", "calories": 530, "protein": 16, "carbs": 71, "fat": 21, "serving_size": "1 wrap", "category": "restaurant", "restaurant": "Taco Bell"},
    {"name": "Chalupa Supreme", "calories": 350, "protein": 13, "carbs": 30, "fat": 20, "serving_size": "1 chalupa", "category": "restaurant", "restaurant": "Taco Bell"},
    
    # Wendy's
    {"name": "Dave's Single", "calories": 570, "protein": 29, "carbs": 39, "fat": 34, "serving_size": "1 burger", "category": "restaurant", "restaurant": "Wendy's"},
    {"name": "Spicy Chicken Sandwich", "calories": 490, "protein": 30, "carbs": 49, "fat": 19, "serving_size": "1 sandwich", "category": "restaurant", "restaurant": "Wendy's"},
    {"name": "Baconator", "calories": 950, "protein": 58, "carbs": 37, "fat": 62, "serving_size": "1 burger", "category": "restaurant", "restaurant": "Wendy's"},
    {"name": "Chili Small", "calories": 240, "protein": 19, "carbs": 23, "fat": 7, "serving_size": "Small", "category": "restaurant", "restaurant": "Wendy's"},
    {"name": "Baked Potato", "calories": 270, "protein": 7, "carbs": 61, "fat": 0, "serving_size": "1 potato", "category": "restaurant", "restaurant": "Wendy's"},
    {"name": "Frosty Small", "calories": 350, "protein": 9, "carbs": 56, "fat": 9, "serving_size": "Small", "category": "restaurant", "restaurant": "Wendy's"},
    {"name": "Chicken Nuggets", "calories": 190, "protein": 9, "carbs": 11, "fat": 12, "serving_size": "4 pieces", "category": "restaurant", "restaurant": "Wendy's"},
    
    # Dunkin'
    {"name": "Glazed Donut", "calories": 260, "protein": 4, "carbs": 31, "fat": 14, "serving_size": "1 donut", "category": "restaurant", "restaurant": "Dunkin'"},
    {"name": "Chocolate Frosted Donut", "calories": 280, "protein": 4, "carbs": 34, "fat": 16, "serving_size": "1 donut", "category": "restaurant", "restaurant": "Dunkin'"},
    {"name": "Boston Kreme Donut", "calories": 300, "protein": 4, "carbs": 39, "fat": 15, "serving_size": "1 donut", "category": "restaurant", "restaurant": "Dunkin'"},
    {"name": "Hash Browns", "calories": 140, "protein": 1, "carbs": 14, "fat": 9, "serving_size": "1 serving", "category": "restaurant", "restaurant": "Dunkin'"},
    {"name": "Bacon Egg Cheese Croissant", "calories": 520, "protein": 19, "carbs": 40, "fat": 31, "serving_size": "1 sandwich", "category": "restaurant", "restaurant": "Dunkin'"},
    {"name": "Iced Coffee Medium", "calories": 15, "protein": 2, "carbs": 2, "fat": 0, "serving_size": "Medium", "category": "restaurant", "restaurant": "Dunkin'"},
    {"name": "Frozen Chocolate", "calories": 400, "protein": 4, "carbs": 65, "fat": 15, "serving_size": "Medium", "category": "restaurant", "restaurant": "Dunkin'"},
    
    # Packaged Foods with Barcodes
    {"name": "Coca-Cola", "calories": 140, "protein": 0, "carbs": 39, "fat": 0, "serving_size": "12 oz", "category": "packaged", "barcode": "049000042566"},
    {"name": "Lay's Classic Chips", "calories": 160, "protein": 2, "carbs": 15, "fat": 10, "serving_size": "1 oz", "category": "packaged", "barcode": "028400056212"},
    {"name": "Snickers Bar", "calories": 250, "protein": 4, "carbs": 33, "fat": 12, "serving_size": "1 bar", "category": "packaged", "barcode": "040000516538"},
    {"name": "Pop-Tarts Strawberry", "calories": 200, "protein": 2, "carbs": 37, "fat": 5, "serving_size": "1 pastry", "category": "packaged", "barcode": "038000358524"},
    {"name": "Doritos Nacho Cheese", "calories": 150, "protein": 2, "carbs": 18, "fat": 8, "serving_size": "1 oz", "category": "packaged", "barcode": "028400315050"},
    {"name": "Nature Valley Granola Bar", "calories": 190, "protein": 4, "carbs": 29, "fat": 7, "serving_size": "2 bars", "category": "packaged", "barcode": "016000264335"},
    {"name": "Oreo Cookies", "calories": 160, "protein": 2, "carbs": 25, "fat": 7, "serving_size": "3 cookies", "category": "packaged", "barcode": "044000032326"},
]

# ==================== EXERCISE DATABASE ====================

EXERCISE_DATABASE = [
    # Cardio
    {"name": "Running (6 mph)", "calories_per_minute": 10, "category": "cardio", "intensity": "high"},
    {"name": "Running (5 mph)", "calories_per_minute": 8, "category": "cardio", "intensity": "moderate"},
    {"name": "Jogging", "calories_per_minute": 7, "category": "cardio", "intensity": "moderate"},
    {"name": "Walking (4 mph)", "calories_per_minute": 5, "category": "cardio", "intensity": "low"},
    {"name": "Walking (3 mph)", "calories_per_minute": 3.5, "category": "cardio", "intensity": "low"},
    {"name": "Cycling (moderate)", "calories_per_minute": 8, "category": "cardio", "intensity": "moderate"},
    {"name": "Cycling (vigorous)", "calories_per_minute": 12, "category": "cardio", "intensity": "high"},
    {"name": "Swimming (moderate)", "calories_per_minute": 9, "category": "cardio", "intensity": "moderate"},
    {"name": "Swimming (vigorous)", "calories_per_minute": 13, "category": "cardio", "intensity": "high"},
    {"name": "Jump Rope", "calories_per_minute": 12, "category": "cardio", "intensity": "high"},
    {"name": "Rowing Machine", "calories_per_minute": 10, "category": "cardio", "intensity": "high"},
    {"name": "Elliptical", "calories_per_minute": 8, "category": "cardio", "intensity": "moderate"},
    {"name": "Stair Climbing", "calories_per_minute": 9, "category": "cardio", "intensity": "high"},
    {"name": "Dancing", "calories_per_minute": 6, "category": "cardio", "intensity": "moderate"},
    {"name": "Aerobics", "calories_per_minute": 7, "category": "cardio", "intensity": "moderate"},
    
    # Strength Training
    {"name": "Weight Lifting (moderate)", "calories_per_minute": 4, "category": "strength", "intensity": "moderate"},
    {"name": "Weight Lifting (vigorous)", "calories_per_minute": 6, "category": "strength", "intensity": "high"},
    {"name": "Push-ups", "calories_per_minute": 7, "category": "strength", "intensity": "moderate"},
    {"name": "Pull-ups", "calories_per_minute": 8, "category": "strength", "intensity": "high"},
    {"name": "Squats", "calories_per_minute": 5, "category": "strength", "intensity": "moderate"},
    {"name": "Lunges", "calories_per_minute": 5, "category": "strength", "intensity": "moderate"},
    {"name": "Planks", "calories_per_minute": 4, "category": "strength", "intensity": "moderate"},
    {"name": "Burpees", "calories_per_minute": 10, "category": "strength", "intensity": "high"},
    {"name": "Mountain Climbers", "calories_per_minute": 8, "category": "strength", "intensity": "high"},
    {"name": "Deadlifts", "calories_per_minute": 6, "category": "strength", "intensity": "high"},
    
    # Sports
    {"name": "Basketball", "calories_per_minute": 8, "category": "sports", "intensity": "high"},
    {"name": "Soccer", "calories_per_minute": 9, "category": "sports", "intensity": "high"},
    {"name": "Tennis", "calories_per_minute": 7, "category": "sports", "intensity": "moderate"},
    {"name": "Golf (walking)", "calories_per_minute": 4, "category": "sports", "intensity": "low"},
    {"name": "Volleyball", "calories_per_minute": 6, "category": "sports", "intensity": "moderate"},
    {"name": "Baseball", "calories_per_minute": 5, "category": "sports", "intensity": "moderate"},
    {"name": "Football", "calories_per_minute": 8, "category": "sports", "intensity": "high"},
    {"name": "Hockey", "calories_per_minute": 10, "category": "sports", "intensity": "high"},
    {"name": "Martial Arts", "calories_per_minute": 10, "category": "sports", "intensity": "high"},
    {"name": "Boxing", "calories_per_minute": 12, "category": "sports", "intensity": "high"},
    
    # Flexibility
    {"name": "Yoga", "calories_per_minute": 3, "category": "flexibility", "intensity": "low"},
    {"name": "Pilates", "calories_per_minute": 4, "category": "flexibility", "intensity": "low"},
    {"name": "Stretching", "calories_per_minute": 2, "category": "flexibility", "intensity": "low"},
    {"name": "Tai Chi", "calories_per_minute": 3, "category": "flexibility", "intensity": "low"},
    
    # Daily Activities
    {"name": "Cleaning House", "calories_per_minute": 3.5, "category": "daily", "intensity": "low"},
    {"name": "Gardening", "calories_per_minute": 4, "category": "daily", "intensity": "moderate"},
    {"name": "Mowing Lawn", "calories_per_minute": 5, "category": "daily", "intensity": "moderate"},
    {"name": "Playing with Kids", "calories_per_minute": 4, "category": "daily", "intensity": "moderate"},
    {"name": "Shopping", "calories_per_minute": 2.5, "category": "daily", "intensity": "low"},
    {"name": "Cooking", "calories_per_minute": 2, "category": "daily", "intensity": "low"},
]

# ==================== AI FOOD SEARCH HELPER ====================

async def ai_search_food(query: str) -> dict:
    """Use AI to analyze food query and return calorie information"""
    try:
        llm_key = os.environ.get('EMERGENT_LLM_KEY')
        chat = LlmChat(
            api_key=llm_key,
            session_id=f"food_search_{uuid.uuid4().hex[:8]}",
            system_message="""You are a nutrition expert. When given a food description, provide detailed calorie and nutrition information.
            
Return ONLY a JSON object with this exact structure:
{
  "food_name": "string",
  "calories": number,
  "protein": number,
  "carbs": number,
  "fat": number,
  "serving_size": "string",
  "confidence": "high/medium/low",
  "notes": "string"
}

Be accurate and comprehensive. If uncertain, indicate lower confidence."""
        ).with_model("openai", "gpt-4o")
        
        user_message = UserMessage(text=f"Analyze this food and provide nutrition info: {query}")
        response = await chat.send_message(user_message)
        
        # Parse JSON from response
        import json
        # Extract JSON from response (handles markdown code blocks)
        response_text = response.strip()
        if "```json" in response_text:
            response_text = response_text.split("```json")[1].split("```")[0].strip()
        elif "```" in response_text:
            response_text = response_text.split("```")[1].split("```")[0].strip()
        
        nutrition_data = json.loads(response_text)
        return nutrition_data
        
    except Exception as e:
        logging.error(f"AI search error: {e}")
        return {
            "food_name": query,
            "calories": 0,
            "protein": 0,
            "carbs": 0,
            "fat": 0,
            "serving_size": "unknown",
            "confidence": "low",
            "notes": "AI analysis failed, please try manual search"
        }

# ==================== ROUTES ====================

@api_router.get("/")
async def root():
    return {"message": "Lyfe: Calorie Counter API", "version": "3.0", "tagline": "Your personal health companion"}

# Emergent Auth Routes
@api_router.post("/auth/session")
async def exchange_session_id(request: SessionDataRequest):
    """Exchange session_id for user data and session_token"""
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": request.session_id},
                timeout=10.0
            )
            
            if response.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session ID")
            
            user_data = response.json()
            
            # Check if user exists
            existing_user = await db.users.find_one({"email": user_data["email"]}, {"_id": 0})
            
            if not existing_user:
                # Create new user
                user_id = f"user_{uuid.uuid4().hex[:12]}"
                new_user = {
                    "user_id": user_id,
                    "email": user_data["email"],
                    "name": user_data["name"],
                    "picture": user_data.get("picture"),
                    "subscription_type": "free",
                    "subscription_start": None,
                    "subscription_end": None,
                    "daily_food_limit": 10,
                    "calorie_goal": 2000,
                    "created_at": datetime.now(timezone.utc)
                }
                await db.users.insert_one(new_user)
                user_id = new_user["user_id"]
            else:
                user_id = existing_user["user_id"]
            
            # Create session
            session_token = user_data["session_token"]
            session = {
                "user_id": user_id,
                "session_token": session_token,
                "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
                "created_at": datetime.now(timezone.utc)
            }
            await db.user_sessions.insert_one(session)
            
            return SessionDataResponse(
                user_id=user_id,
                email=user_data["email"],
                name=user_data["name"],
                picture=user_data.get("picture"),
                session_token=session_token
            )
            
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Authentication service unavailable")
    except Exception as e:
        logging.error(f"Session exchange error: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

# Legacy Email/Password Auth (for backward compatibility)
@api_router.post("/auth/register")
async def register_with_email(user: UserCreate):
    """Register with email and password"""
    existing = await db.users.find_one({"email": user.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    import hashlib
    password_hash = hashlib.sha256(user.password.encode()).hexdigest()
    
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    created_at = datetime.now(timezone.utc)
    new_user = {
        "user_id": user_id,
        "id": user_id,  # Alias for compatibility
        "email": user.email,
        "password_hash": password_hash,
        "name": user.name,
        "subscription_type": "free",
        "subscription_start": None,
        "subscription_end": None,
        "daily_food_limit": 10,
        "calorie_goal": 2000,
        "created_at": created_at
    }
    await db.users.insert_one(new_user)
    
    # Create session token for new user
    session_token = f"session_{uuid.uuid4().hex}"
    session = {
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc)
    }
    await db.user_sessions.insert_one(session)
    
    # Return user with session token
    return_user = {
        "user_id": user_id,
        "id": user_id,
        "email": user.email,
        "name": user.name,
        "subscription_type": "free",
        "subscription_start": None,
        "subscription_end": None,
        "daily_food_limit": 10,
        "calorie_goal": 2000,
        "created_at": created_at.isoformat(),
        "session_token": session_token
    }
    return return_user

@api_router.post("/auth/login")
async def login_with_email(credentials: UserLogin):
    """Login with email and password"""
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    import hashlib
    password_hash = hashlib.sha256(credentials.password.encode()).hexdigest()
    
    if user.get("password_hash") != password_hash:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Create session token for email/password login
    session_token = f"session_{uuid.uuid4().hex}"
    session = {
        "user_id": user["user_id"],
        "session_token": session_token,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc)
    }
    await db.user_sessions.insert_one(session)
    
    # Return user with session token
    return_user = {
        "user_id": user["user_id"],
        "id": user.get("id", user["user_id"]),
        "email": user["email"],
        "name": user["name"],
        "subscription_type": user.get("subscription_type", "free"),
        "subscription_start": user.get("subscription_start"),
        "subscription_end": user.get("subscription_end"),
        "daily_food_limit": user.get("daily_food_limit", 10),
        "calorie_goal": user.get("calorie_goal", 2000),
        "created_at": user["created_at"].isoformat() if user.get("created_at") else None,
        "session_token": session_token
    }
    return return_user

@api_router.get("/auth/me")
async def get_me(current_user: User = Depends(require_user)):
    return current_user

@api_router.post("/auth/logout")
async def logout(current_user: User = Depends(require_user), authorization: Optional[str] = Header(None)):
    if authorization:
        token = authorization.replace("Bearer ", "")
        await db.user_sessions.delete_one({"session_token": token})
    return {"message": "Logged out successfully"}

@api_router.post("/subscription/cancel")
async def cancel_subscription(current_user: User = Depends(require_user)):
    """Cancel user's premium subscription and send confirmation email"""
    if current_user.subscription_type == "free":
        raise HTTPException(status_code=400, detail="No active subscription to cancel")
    
    await db.users.update_one(
        {"user_id": current_user.user_id},
        {"$set": {
            "subscription_type": "free",
            "subscription_start": None,
            "subscription_end": None
        }}
    )
    
    # Log the cancellation email (in production, send actual email)
    await db.email_logs.insert_one({
        "user_id": current_user.user_id,
        "email": current_user.email,
        "type": "membership_cancelled",
        "subject": "Lyfe - Membership Cancelled",
        "body": f"Hi {current_user.name},\n\nYour Lyfe premium membership has been cancelled. You will retain access until the end of your billing period.\n\nWe're sorry to see you go! If you change your mind, you can resubscribe anytime.\n\nBest,\nThe Lyfe Team",
        "sent_at": datetime.now(timezone.utc)
    })
    
    return {
        "message": "Subscription cancelled successfully. A confirmation email has been sent.",
        "email_sent_to": current_user.email
    }

@api_router.delete("/account/delete")
async def delete_account(current_user: User = Depends(require_user)):
    """Permanently delete user account and all associated data, send confirmation email"""
    user_id = current_user.user_id
    user_email = current_user.email
    user_name = current_user.name
    
    # Log the deletion email before deleting (in production, send actual email)
    await db.email_logs.insert_one({
        "user_id": user_id,
        "email": user_email,
        "type": "account_deleted",
        "subject": "Lyfe - Account Deleted",
        "body": f"Hi {user_name},\n\nYour Lyfe account and all associated data have been permanently deleted as requested.\n\nIf you didn't request this deletion, please contact us immediately at lyfecalorie@gmail.com.\n\nBest,\nThe Lyfe Team",
        "sent_at": datetime.now(timezone.utc)
    })
    
    # Delete all user data
    await db.food_logs.delete_many({"user_id": user_id})
    await db.exercise_logs.delete_many({"user_id": user_id})
    await db.water_logs.delete_many({"user_id": user_id})
    await db.weight_logs.delete_many({"user_id": user_id})
    await db.goals.delete_many({"user_id": user_id})
    await db.notifications.delete_many({"user_id": user_id})
    await db.user_sessions.delete_many({"user_id": user_id})
    await db.user_streaks.delete_many({"user_id": user_id})
    await db.step_logs.delete_many({"user_id": user_id})
    await db.miles_logs.delete_many({"user_id": user_id})
    await db.personal_records.delete_many({"user_id": user_id})
    
    # Delete user account
    await db.users.delete_one({"user_id": user_id})
    
    return {
        "message": "Account deleted successfully. A confirmation email has been sent.",
        "email_sent_to": user_email
    }

# Password Reset Routes
@api_router.post("/auth/password-reset/request")
async def request_password_reset(request: PasswordResetRequest):
    """Request a password reset token"""
    user = await db.users.find_one({"email": request.email}, {"_id": 0})
    
    # Always return success to prevent email enumeration
    if not user:
        return {"message": "If an account exists with this email, a reset link has been sent."}
    
    # Generate reset token
    reset_token = f"reset_{uuid.uuid4().hex}"
    expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
    
    # Store reset token
    await db.password_resets.insert_one({
        "user_id": user["user_id"],
        "email": request.email,
        "token": reset_token,
        "expires_at": expires_at,
        "created_at": datetime.now(timezone.utc),
        "used": False
    })
    
    # Log the reset email
    await db.email_logs.insert_one({
        "user_id": user["user_id"],
        "email": request.email,
        "type": "password_reset",
        "subject": "Lyfe - Password Reset Request",
        "body": f"Hi {user.get('name', 'User')},\n\nYou requested a password reset. Your reset code is: {reset_token}\n\nThis code expires in 1 hour.\n\nIf you didn't request this, please ignore this email.\n\nBest,\nThe Lyfe Team",
        "token": reset_token,
        "sent_at": datetime.now(timezone.utc)
    })
    
    return {
        "message": "If an account exists with this email, a reset link has been sent.",
        "token": reset_token  # In production, this would be sent via email only
    }

@api_router.post("/auth/password-reset/confirm")
async def confirm_password_reset(request: PasswordResetConfirm):
    """Confirm password reset with token"""
    reset_request = await db.password_resets.find_one({
        "token": request.token,
        "used": False,
        "expires_at": {"$gt": datetime.now(timezone.utc)}
    }, {"_id": 0})
    
    if not reset_request:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    
    # Hash new password
    import hashlib
    password_hash = hashlib.sha256(request.new_password.encode()).hexdigest()
    
    # Update password
    await db.users.update_one(
        {"user_id": reset_request["user_id"]},
        {"$set": {"password_hash": password_hash}}
    )
    
    # Mark token as used
    await db.password_resets.update_one(
        {"token": request.token},
        {"$set": {"used": True}}
    )
    
    return {"message": "Password reset successfully. You can now login with your new password."}

# Profile Picture Routes
@api_router.post("/profile/picture")
async def update_profile_picture(request: ProfilePictureUpdate, current_user: User = Depends(require_user)):
    """Update user profile picture (base64 encoded)"""
    if current_user.user_id != request.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    await db.users.update_one(
        {"user_id": request.user_id},
        {"$set": {"picture": request.picture_base64}}
    )
    
    return {"message": "Profile picture updated successfully"}

# Step Tracking Routes
@api_router.post("/steps")
async def log_steps(request: StepLogCreate, current_user: User = Depends(require_user)):
    """Log daily steps"""
    if current_user.user_id != request.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Update or create today's step log
    existing = await db.step_logs.find_one({"user_id": request.user_id, "date": today})
    
    if existing:
        new_total = existing.get("steps", 0) + request.steps
        await db.step_logs.update_one(
            {"user_id": request.user_id, "date": today},
            {"$set": {"steps": new_total, "logged_at": datetime.now(timezone.utc)}}
        )
        total_steps = new_total
    else:
        await db.step_logs.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": request.user_id,
            "steps": request.steps,
            "date": today,
            "logged_at": datetime.now(timezone.utc)
        })
        total_steps = request.steps
    
    # Check for personal record
    await check_and_update_record(request.user_id, "steps", total_steps, today)
    
    # Update streak
    await update_daily_streak(request.user_id, "steps")
    
    return {"message": "Steps logged", "total_today": total_steps}

@api_router.get("/steps/{user_id}/today")
async def get_today_steps(user_id: str, current_user: User = Depends(require_user)):
    """Get today's step count"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    step_log = await db.step_logs.find_one({"user_id": user_id, "date": today}, {"_id": 0})
    
    return {"steps": step_log.get("steps", 0) if step_log else 0, "date": today}

@api_router.get("/steps/{user_id}/history")
async def get_steps_history(user_id: str, days: int = 7, current_user: User = Depends(require_user)):
    """Get step history for past days"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    history = await db.step_logs.find(
        {"user_id": user_id},
        {"_id": 0}
    ).sort("date", -1).limit(days).to_list(days)
    
    return history

# Miles Tracking Routes
@api_router.post("/miles")
async def log_miles(request: MilesLogCreate, current_user: User = Depends(require_user)):
    """Log miles walked/ran"""
    if current_user.user_id != request.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    miles_log = {
        "id": str(uuid.uuid4()),
        "user_id": request.user_id,
        "miles": request.miles,
        "activity_type": request.activity_type,
        "duration_minutes": request.duration_minutes,
        "date": today,
        "logged_at": datetime.now(timezone.utc)
    }
    await db.miles_logs.insert_one(miles_log)
    
    # Get total miles for today
    today_logs = await db.miles_logs.find({"user_id": request.user_id, "date": today}, {"_id": 0}).to_list(100)
    total_miles = sum(log.get("miles", 0) for log in today_logs)
    
    # Check for personal record
    await check_and_update_record(request.user_id, "miles", total_miles, today)
    
    return {"message": "Miles logged", "total_today": total_miles}

@api_router.get("/miles/{user_id}/today")
async def get_today_miles(user_id: str, current_user: User = Depends(require_user)):
    """Get today's miles"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    miles_logs = await db.miles_logs.find({"user_id": user_id, "date": today}, {"_id": 0}).to_list(100)
    
    total_miles = sum(log.get("miles", 0) for log in miles_logs)
    total_duration = sum(log.get("duration_minutes", 0) for log in miles_logs)
    
    return {
        "miles": round(total_miles, 2),
        "duration_minutes": total_duration,
        "date": today,
        "activities": miles_logs
    }

@api_router.get("/miles/{user_id}/history")
async def get_miles_history(user_id: str, days: int = 7, current_user: User = Depends(require_user)):
    """Get miles history"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    history = await db.miles_logs.find(
        {"user_id": user_id},
        {"_id": 0}
    ).sort("date", -1).limit(days * 10).to_list(days * 10)
    
    return history

# Personal Records Routes
@api_router.get("/records/{user_id}")
async def get_personal_records(user_id: str, current_user: User = Depends(require_user)):
    """Get all personal records for a user"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    records = await db.personal_records.find({"user_id": user_id}, {"_id": 0}).to_list(100)
    
    # Organize by type
    records_by_type = {}
    for record in records:
        record_type = record.get("record_type")
        if record_type not in records_by_type:
            records_by_type[record_type] = record
        elif record.get("value", 0) > records_by_type[record_type].get("value", 0):
            records_by_type[record_type] = record
    
    return {
        "records": records_by_type,
        "all_records": records
    }

async def check_and_update_record(user_id: str, record_type: str, value: float, date: str):
    """Check if value is a new personal record and update if so"""
    current_record = await db.personal_records.find_one(
        {"user_id": user_id, "record_type": record_type},
        {"_id": 0},
        sort=[("value", -1)]
    )
    
    if not current_record or value > current_record.get("value", 0):
        await db.personal_records.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "record_type": record_type,
            "value": value,
            "date": date,
            "created_at": datetime.now(timezone.utc)
        })
        return True
    return False

async def update_daily_streak(user_id: str, activity_type: str):
    """Update daily activity streak"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    streak_data = await db.user_streaks.find_one({"user_id": user_id}, {"_id": 0})
    
    if not streak_data:
        streak_data = {
            "user_id": user_id,
            "steps_streak": 0,
            "last_steps_log": None,
            "longest_steps_streak": 0,
        }
    
    if activity_type == "steps":
        last_log = streak_data.get("last_steps_log")
        if last_log != today:
            yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
            if last_log == yesterday:
                streak_data["steps_streak"] = streak_data.get("steps_streak", 0) + 1
            else:
                streak_data["steps_streak"] = 1
            
            streak_data["last_steps_log"] = today
            if streak_data["steps_streak"] > streak_data.get("longest_steps_streak", 0):
                streak_data["longest_steps_streak"] = streak_data["steps_streak"]
            
            await db.user_streaks.update_one(
                {"user_id": user_id},
                {"$set": streak_data},
                upsert=True
            )

# Food Search Routes
@api_router.get("/foods/search")
async def search_foods(query: str):
    query_lower = query.lower()
    results = [
        food for food in MOCK_FOOD_DATABASE
        if query_lower in food["name"].lower() or 
           (food.get("restaurant") and query_lower in food["restaurant"].lower())
    ]
    return results[:30]

@api_router.post("/foods/ai-search")
async def ai_food_search(request: AISearchRequest, current_user: User = Depends(require_user)):
    """AI-powered food search - Premium feature"""
    if current_user.subscription_type == "free":
        raise HTTPException(status_code=403, detail="AI search is a premium feature. Please upgrade your subscription.")
    
    result = await ai_search_food(request.query)
    return result

@api_router.get("/foods/barcode/{barcode}")
async def get_food_by_barcode(barcode: str):
    for food in MOCK_FOOD_DATABASE:
        if food.get("barcode") == barcode:
            return food
    raise HTTPException(status_code=404, detail="Food not found for barcode")

@api_router.get("/foods/restaurants")
async def get_restaurants():
    restaurants = list(set([food["restaurant"] for food in MOCK_FOOD_DATABASE if food.get("restaurant")]))
    return sorted(restaurants)

@api_router.get("/foods/restaurant/{restaurant_name}")
async def get_restaurant_foods(restaurant_name: str):
    foods = [food for food in MOCK_FOOD_DATABASE if food.get("restaurant") == restaurant_name]
    return foods

# Food Log Routes
@api_router.post("/food-logs")
async def create_food_log(log: FoodLogCreate, current_user: User = Depends(require_user)):
    # Check daily limit for free users
    if current_user.subscription_type == "free":
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        today_logs = await db.food_logs.find({"user_id": current_user.user_id, "date": today}, {"_id": 0}).to_list(1000)
        
        if len(today_logs) >= current_user.daily_food_limit:
            raise HTTPException(
                status_code=403, 
                detail=f"Daily limit reached ({current_user.daily_food_limit} foods/day). Upgrade to Premium for unlimited logging!"
            )
    
    log_obj = FoodLog(**log.dict())
    await db.food_logs.insert_one(log_obj.dict())
    
    # Create notification
    notification = {
        "id": str(uuid.uuid4()),
        "user_id": current_user.user_id,
        "title": "Food Logged",
        "body": f"Added {log.food_name} ({log.calories} calories)",
        "read": False,
        "created_at": datetime.now(timezone.utc)
    }
    await db.notifications.insert_one(notification)
    
    return log_obj

@api_router.get("/food-logs/{user_id}")
async def get_food_logs(user_id: str, date: Optional[str] = None, current_user: User = Depends(require_user)):
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    query = {"user_id": user_id}
    if date:
        query["date"] = date
    else:
        query["date"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    logs = await db.food_logs.find(query, {"_id": 0}).sort("logged_at", -1).to_list(1000)
    return logs

@api_router.get("/food-logs/{user_id}/summary")
async def get_daily_summary(user_id: str, date: Optional[str] = None, current_user: User = Depends(require_user)):
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if not date:
        date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    logs = await db.food_logs.find({"user_id": user_id, "date": date}, {"_id": 0}).to_list(1000)
    
    total_calories = sum(log["calories"] * log.get("quantity", 1) for log in logs)
    total_protein = sum(log.get("protein", 0) * log.get("quantity", 1) for log in logs)
    total_carbs = sum(log.get("carbs", 0) * log.get("quantity", 1) for log in logs)
    total_fat = sum(log.get("fat", 0) * log.get("quantity", 1) for log in logs)
    
    # Get exercise data
    exercise_logs = await db.exercise_logs.find({"user_id": user_id, "date": date}, {"_id": 0}).to_list(1000)
    total_calories_burned = sum(log["calories_burned"] for log in exercise_logs)
    
    # Calculate net calories
    net_calories = total_calories - total_calories_burned
    
    return {
        "date": date,
        "total_calories": round(total_calories, 1),
        "total_protein": round(total_protein, 1),
        "total_carbs": round(total_carbs, 1),
        "total_fat": round(total_fat, 1),
        "meals_count": len(logs),
        "calorie_goal": current_user.calorie_goal,
        "remaining_calories": max(0, current_user.calorie_goal - total_calories),
        "calories_burned": round(total_calories_burned, 1),
        "net_calories": round(net_calories, 1),
        "exercises_count": len(exercise_logs)
    }

@api_router.get("/food-logs/{user_id}/history")
async def get_food_history(user_id: str, days: int = 7, current_user: User = Depends(require_user)):
    """Get calorie history for charts - Premium feature"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if current_user.subscription_type == "free" and days > 7:
        raise HTTPException(status_code=403, detail="Historical data beyond 7 days is a premium feature")
    
    history = []
    for i in range(days):
        date = (datetime.now(timezone.utc) - timedelta(days=i)).strftime("%Y-%m-%d")
        logs = await db.food_logs.find({"user_id": user_id, "date": date}, {"_id": 0}).to_list(1000)
        total_calories = sum(log["calories"] * log.get("quantity", 1) for log in logs)
        
        history.append({
            "date": date,
            "calories": round(total_calories, 1)
        })
    
    return list(reversed(history))

@api_router.delete("/food-logs/{log_id}")
async def delete_food_log(log_id: str, current_user: User = Depends(require_user)):
    log = await db.food_logs.find_one({"id": log_id}, {"_id": 0})
    if not log:
        raise HTTPException(status_code=404, detail="Food log not found")
    
    if log["user_id"] != current_user.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    await db.food_logs.delete_one({"id": log_id})
    return {"message": "Food log deleted"}

@api_router.delete("/food-logs/{user_id}/reset-today")
async def reset_today_calories(user_id: str, current_user: User = Depends(require_user)):
    """Reset all food logs for today"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    result = await db.food_logs.delete_many({"user_id": user_id, "date": today})
    
    return {"message": f"Reset {result.deleted_count} food entries for today"}

# Streak Routes
@api_router.get("/streaks/{user_id}")
async def get_user_streaks(user_id: str, current_user: User = Depends(require_user)):
    """Get user's streaks for weight loss and workout"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    streak_data = await db.user_streaks.find_one({"user_id": user_id}, {"_id": 0})
    
    if not streak_data:
        # Initialize streak data
        streak_data = {
            "user_id": user_id,
            "weight_loss_streak": 0,
            "workout_streak": 0,
            "last_weight_log": None,
            "last_workout_log": None,
            "longest_weight_streak": 0,
            "longest_workout_streak": 0,
        }
        await db.user_streaks.insert_one(streak_data)
    
    return streak_data

@api_router.post("/streaks/{user_id}/check-in")
async def daily_check_in(user_id: str, check_in_type: str, current_user: User = Depends(require_user)):
    """Daily check-in for streaks (weight or workout)"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    streak_data = await db.user_streaks.find_one({"user_id": user_id}, {"_id": 0})
    
    if not streak_data:
        streak_data = {
            "user_id": user_id,
            "weight_loss_streak": 0,
            "workout_streak": 0,
            "last_weight_log": None,
            "last_workout_log": None,
            "longest_weight_streak": 0,
            "longest_workout_streak": 0,
        }
    
    if check_in_type == "weight":
        last_log = streak_data.get("last_weight_log")
        if last_log == today:
            return {"message": "Already checked in today", "streak": streak_data["weight_loss_streak"]}
        
        yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
        if last_log == yesterday:
            streak_data["weight_loss_streak"] += 1
        else:
            streak_data["weight_loss_streak"] = 1
        
        streak_data["last_weight_log"] = today
        if streak_data["weight_loss_streak"] > streak_data.get("longest_weight_streak", 0):
            streak_data["longest_weight_streak"] = streak_data["weight_loss_streak"]
            
    elif check_in_type == "workout":
        last_log = streak_data.get("last_workout_log")
        if last_log == today:
            return {"message": "Already checked in today", "streak": streak_data["workout_streak"]}
        
        yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
        if last_log == yesterday:
            streak_data["workout_streak"] += 1
        else:
            streak_data["workout_streak"] = 1
        
        streak_data["last_workout_log"] = today
        if streak_data["workout_streak"] > streak_data.get("longest_workout_streak", 0):
            streak_data["longest_workout_streak"] = streak_data["workout_streak"]
    
    await db.user_streaks.update_one(
        {"user_id": user_id},
        {"$set": streak_data},
        upsert=True
    )
    
    streak_key = "weight_loss_streak" if check_in_type == "weight" else "workout_streak"
    return {"message": "Check-in successful!", "streak": streak_data[streak_key]}

# Workout Recommendations
@api_router.get("/workouts/recommendations/{user_id}")
async def get_workout_recommendations(user_id: str, current_user: User = Depends(require_user)):
    """Get workout recommendations - basic for free, advanced for premium"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    is_premium = current_user.subscription_type in ["monthly", "yearly", "trial"]
    
    # Basic recommendations (free)
    basic_workouts = [
        {
            "name": "Quick Morning Stretch",
            "duration": 10,
            "calories": 30,
            "exercises": ["Neck rolls", "Arm circles", "Toe touches"],
            "difficulty": "easy",
            "type": "free"
        },
        {
            "name": "Walking Workout",
            "duration": 20,
            "calories": 100,
            "exercises": ["Brisk walking", "Light jogging intervals"],
            "difficulty": "easy",
            "type": "free"
        },
        {
            "name": "Basic Bodyweight",
            "duration": 15,
            "calories": 80,
            "exercises": ["10 Squats", "10 Push-ups", "20 Jumping jacks"],
            "difficulty": "medium",
            "type": "free"
        }
    ]
    
    # Premium recommendations - INFINITE workouts for premium users
    premium_workouts = [
        {
            "name": "HIIT Fat Burner",
            "duration": 25,
            "calories": 300,
            "exercises": ["Burpees", "Mountain climbers", "Jump squats", "High knees", "Plank jacks"],
            "difficulty": "hard",
            "type": "premium",
            "sets": 4,
            "rest_time": 30
        },
        {
            "name": "Strength Builder",
            "duration": 40,
            "calories": 250,
            "exercises": ["Weighted squats", "Deadlifts", "Bench press", "Rows", "Shoulder press"],
            "difficulty": "hard",
            "type": "premium",
            "sets": 4,
            "rest_time": 60
        },
        {
            "name": "Core Crusher",
            "duration": 20,
            "calories": 150,
            "exercises": ["Planks", "Russian twists", "Leg raises", "Bicycle crunches", "Dead bugs"],
            "difficulty": "medium",
            "type": "premium",
            "sets": 3,
            "rest_time": 30
        },
        {
            "name": "Full Body Circuit",
            "duration": 45,
            "calories": 400,
            "exercises": ["Lunges", "Push-ups", "Pull-ups", "Dips", "Box jumps", "Kettlebell swings"],
            "difficulty": "hard",
            "type": "premium",
            "sets": 5,
            "rest_time": 45
        },
        {
            "name": "Yoga Flow",
            "duration": 30,
            "calories": 120,
            "exercises": ["Sun salutation", "Warrior poses", "Balance poses", "Hip openers", "Savasana"],
            "difficulty": "medium",
            "type": "premium"
        },
        # Additional Premium Workouts for INFINITE variety
        {
            "name": "Upper Body Blast",
            "duration": 35,
            "calories": 220,
            "exercises": ["Push-ups", "Tricep dips", "Bicep curls", "Lateral raises", "Plank holds"],
            "difficulty": "medium",
            "type": "premium",
            "sets": 4,
            "rest_time": 45
        },
        {
            "name": "Lower Body Sculptor",
            "duration": 40,
            "calories": 280,
            "exercises": ["Squats", "Lunges", "Glute bridges", "Calf raises", "Wall sits"],
            "difficulty": "medium",
            "type": "premium",
            "sets": 4,
            "rest_time": 45
        },
        {
            "name": "Cardio Kickboxing",
            "duration": 30,
            "calories": 350,
            "exercises": ["Jab-cross combos", "Front kicks", "Knee strikes", "Hook punches", "Speed bag"],
            "difficulty": "hard",
            "type": "premium",
            "sets": 5,
            "rest_time": 30
        },
        {
            "name": "Pilates Core",
            "duration": 25,
            "calories": 130,
            "exercises": ["The Hundred", "Roll-ups", "Single leg stretch", "Double leg stretch", "Teaser"],
            "difficulty": "medium",
            "type": "premium"
        },
        {
            "name": "Swimming Simulation",
            "duration": 20,
            "calories": 180,
            "exercises": ["Arm strokes", "Flutter kicks", "Butterfly motion", "Treading water", "Cool down stretch"],
            "difficulty": "medium",
            "type": "premium"
        },
        {
            "name": "Tabata Training",
            "duration": 20,
            "calories": 280,
            "exercises": ["20s Sprints", "20s Squats", "20s Burpees", "20s Push-ups", "20s Mountain climbers"],
            "difficulty": "hard",
            "type": "premium",
            "sets": 8,
            "rest_time": 10
        },
        {
            "name": "Flexibility & Mobility",
            "duration": 30,
            "calories": 80,
            "exercises": ["Hip circles", "Shoulder stretches", "Hamstring stretches", "Quad stretches", "Spine twists"],
            "difficulty": "easy",
            "type": "premium"
        },
        {
            "name": "Power Athlete",
            "duration": 50,
            "calories": 450,
            "exercises": ["Box jumps", "Power cleans", "Snatches", "Clean and jerk", "Sprints"],
            "difficulty": "hard",
            "type": "premium",
            "sets": 5,
            "rest_time": 90
        },
        {
            "name": "Dance Cardio",
            "duration": 35,
            "calories": 320,
            "exercises": ["Salsa steps", "Hip hop moves", "Ballet basics", "Zumba combos", "Cool down"],
            "difficulty": "medium",
            "type": "premium"
        },
        {
            "name": "Resistance Band Workout",
            "duration": 30,
            "calories": 200,
            "exercises": ["Band pull-aparts", "Banded squats", "Lateral walks", "Bicep curls", "Shoulder press"],
            "difficulty": "medium",
            "type": "premium",
            "sets": 3,
            "rest_time": 30
        }
    ]
    
    if is_premium:
        return {
            "basic": basic_workouts,
            "premium": premium_workouts,
            "is_premium": True,
            "total_workouts": len(basic_workouts) + len(premium_workouts),
            "message": "Unlimited access to all workouts!"
        }
    else:
        # Show premium workouts as locked previews
        locked_premium = [{**w, "locked": True} for w in premium_workouts[:2]]
        return {
            "basic": basic_workouts,
            "premium": locked_premium,
            "is_premium": False,
            "total_workouts": len(basic_workouts),
            "message": f"Upgrade to unlock {len(premium_workouts)} more workouts!"
        }

# Calendar Routes
@api_router.get("/calendar/{user_id}/day/{date}")
async def get_day_data(user_id: str, date: str, current_user: User = Depends(require_user)):
    """Get all data for a specific day"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get food logs for the day
    foods = await db.food_logs.find(
        {"user_id": user_id, "date": date},
        {"_id": 0}
    ).to_list(100)
    
    # Get exercise logs for the day
    workouts = await db.exercise_logs.find(
        {"user_id": user_id, "date": date},
        {"_id": 0}
    ).to_list(100)
    
    # Get water logs for the day
    water_logs = await db.water_logs.find(
        {"user_id": user_id, "date": date},
        {"_id": 0}
    ).to_list(100)
    
    total_water = sum(log.get("amount_ml", 0) for log in water_logs)
    total_calories_eaten = sum(food.get("calories", 0) for food in foods)
    total_calories_burned = sum(workout.get("calories_burned", 0) for workout in workouts)
    
    return {
        "date": date,
        "calories_eaten": total_calories_eaten,
        "calories_burned": total_calories_burned,
        "water_ml": total_water,
        "foods": foods,
        "workouts": workouts,
    }

@api_router.get("/calendar/{user_id}/week/{date}")
async def get_week_data(user_id: str, date: str, current_user: User = Depends(require_user)):
    """Get data for the week containing the given date"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Parse date and get week range
    target_date = datetime.strptime(date, "%Y-%m-%d")
    start_of_week = target_date - timedelta(days=target_date.weekday())
    
    week_data = []
    for i in range(7):
        day_date = (start_of_week + timedelta(days=i)).strftime("%Y-%m-%d")
        
        # Get summaries for each day
        foods = await db.food_logs.find({"user_id": user_id, "date": day_date}, {"_id": 0}).to_list(100)
        workouts = await db.exercise_logs.find({"user_id": user_id, "date": day_date}, {"_id": 0}).to_list(100)
        water_logs = await db.water_logs.find({"user_id": user_id, "date": day_date}, {"_id": 0}).to_list(100)
        
        week_data.append({
            "date": day_date,
            "calories_eaten": sum(f.get("calories", 0) for f in foods),
            "calories_burned": sum(w.get("calories_burned", 0) for w in workouts),
            "water_ml": sum(w.get("amount_ml", 0) for w in water_logs),
            "workouts": workouts,
            "foods": foods,
        })
    
    return week_data

@api_router.get("/calendar/{user_id}/month/{month}")
async def get_month_data(user_id: str, month: str, current_user: User = Depends(require_user)):
    """Get summary data for a month (format: YYYY-MM)"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get all days in the month
    year, mon = map(int, month.split('-'))
    import calendar
    num_days = calendar.monthrange(year, mon)[1]
    
    days = []
    total_calories_eaten = 0
    total_calories_burned = 0
    total_water = 0
    workout_count = 0
    active_days = 0
    
    for day in range(1, num_days + 1):
        day_date = f"{month}-{day:02d}"
        
        foods = await db.food_logs.find({"user_id": user_id, "date": day_date}, {"_id": 0}).to_list(100)
        workouts = await db.exercise_logs.find({"user_id": user_id, "date": day_date}, {"_id": 0}).to_list(100)
        water_logs = await db.water_logs.find({"user_id": user_id, "date": day_date}, {"_id": 0}).to_list(100)
        
        day_cal_eaten = sum(f.get("calories", 0) for f in foods)
        day_cal_burned = sum(w.get("calories_burned", 0) for w in workouts)
        day_water = sum(w.get("amount_ml", 0) for w in water_logs)
        
        total_calories_eaten += day_cal_eaten
        total_calories_burned += day_cal_burned
        total_water += day_water
        workout_count += len(workouts)
        
        if day_cal_eaten > 0 or len(workouts) > 0:
            active_days += 1
        
        days.append({
            "date": day_date,
            "calories_eaten": day_cal_eaten,
            "calories_burned": day_cal_burned,
            "water_ml": day_water,
        })
    
    return {
        "days": days,
        "summary": {
            "total_calories_eaten": total_calories_eaten,
            "total_calories_burned": total_calories_burned,
            "total_water": total_water,
            "workout_count": workout_count,
            "active_days": active_days,
            "avg_daily_calories": round(total_calories_eaten / max(active_days, 1)),
        }
    }

# Exercise Routes
@api_router.get("/exercises/search")
async def search_exercises(query: str):
    """Search exercises by name or category"""
    query_lower = query.lower()
    results = [
        exercise for exercise in EXERCISE_DATABASE
        if query_lower in exercise["name"].lower() or 
           query_lower in exercise["category"].lower() or
           query_lower in exercise["intensity"].lower()
    ]
    return results[:30]

@api_router.get("/exercises/categories")
async def get_exercise_categories():
    """Get all exercise categories"""
    categories = list(set([exercise["category"] for exercise in EXERCISE_DATABASE]))
    return sorted(categories)

@api_router.get("/exercises/category/{category}")
async def get_exercises_by_category(category: str):
    """Get exercises by category"""
    exercises = [exercise for exercise in EXERCISE_DATABASE if exercise["category"] == category]
    return exercises

@api_router.post("/exercise-logs")
async def create_exercise_log(log: ExerciseLogCreate, current_user: User = Depends(require_user)):
    """Log an exercise"""
    # Calculate calories burned
    calories_burned = log.duration_minutes * log.calories_per_minute
    
    log_obj = ExerciseLog(
        user_id=log.user_id,
        exercise_name=log.exercise_name,
        duration_minutes=log.duration_minutes,
        calories_burned=calories_burned,
        category=log.category,
        intensity=log.intensity
    )
    
    await db.exercise_logs.insert_one(log_obj.dict())
    
    # Create notification
    notification = {
        "id": str(uuid.uuid4()),
        "user_id": current_user.user_id,
        "title": "Exercise Logged",
        "body": f"Completed {log.exercise_name} for {log.duration_minutes} minutes ({calories_burned:.0f} calories burned)",
        "read": False,
        "created_at": datetime.now(timezone.utc)
    }
    await db.notifications.insert_one(notification)
    
    return log_obj

@api_router.get("/exercise-logs/{user_id}")
async def get_exercise_logs(user_id: str, date: Optional[str] = None, current_user: User = Depends(require_user)):
    """Get exercise logs for a user"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    query = {"user_id": user_id}
    if date:
        query["date"] = date
    else:
        query["date"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    logs = await db.exercise_logs.find(query, {"_id": 0}).sort("logged_at", -1).to_list(1000)
    return logs

@api_router.get("/exercise-logs/{user_id}/summary")
async def get_exercise_summary(user_id: str, date: Optional[str] = None, current_user: User = Depends(require_user)):
    """Get daily exercise summary"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if not date:
        date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    logs = await db.exercise_logs.find({"user_id": user_id, "date": date}, {"_id": 0}).to_list(1000)
    
    total_calories_burned = sum(log["calories_burned"] for log in logs)
    total_duration = sum(log["duration_minutes"] for log in logs)
    
    # Group by category
    categories = {}
    for log in logs:
        category = log["category"]
        if category not in categories:
            categories[category] = {"count": 0, "duration": 0, "calories": 0}
        categories[category]["count"] += 1
        categories[category]["duration"] += log["duration_minutes"]
        categories[category]["calories"] += log["calories_burned"]
    
    return {
        "date": date,
        "total_calories_burned": round(total_calories_burned, 1),
        "total_duration_minutes": round(total_duration, 1),
        "exercises_count": len(logs),
        "categories": categories
    }

@api_router.delete("/exercise-logs/{log_id}")
async def delete_exercise_log(log_id: str, current_user: User = Depends(require_user)):
    """Delete an exercise log"""
    log = await db.exercise_logs.find_one({"id": log_id}, {"_id": 0})
    if not log:
        raise HTTPException(status_code=404, detail="Exercise log not found")
    
    if log["user_id"] != current_user.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    await db.exercise_logs.delete_one({"id": log_id})
    return {"message": "Exercise log deleted"}

# Subscription Routes
@api_router.post("/subscription/update")
async def update_subscription(sub: SubscriptionUpdate, current_user: User = Depends(require_user)):
    if current_user.user_id != sub.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    now = datetime.now(timezone.utc)
    
    # Set subscription details
    if sub.subscription_type == "trial":
        end_date = now + timedelta(days=7)
        daily_limit = 10  # Trial still has limit but gets features
    elif sub.subscription_type == "monthly":
        end_date = now + timedelta(days=30)
        daily_limit = 999999  # Unlimited
    elif sub.subscription_type == "yearly":
        end_date = now + timedelta(days=365)
        daily_limit = 999999  # Unlimited
    else:
        end_date = None
        daily_limit = 10
    
    await db.users.update_one(
        {"user_id": sub.user_id},
        {"$set": {
            "subscription_type": sub.subscription_type,
            "subscription_start": now,
            "subscription_end": end_date,
            "daily_food_limit": daily_limit
        }}
    )
    
    # Send notification
    messages = {
        "trial": "Your 7-day free trial has started!",
        "monthly": "Welcome to Premium! Enjoy unlimited food logging and AI features.",
        "yearly": "Welcome to Premium Yearly! You saved $40!"
    }
    
    notification = {
        "id": str(uuid.uuid4()),
        "user_id": current_user.user_id,
        "title": "Subscription Updated",
        "body": messages.get(sub.subscription_type, "Subscription updated"),
        "read": False,
        "created_at": now
    }
    await db.notifications.insert_one(notification)
    
    return {"message": "Subscription updated", "subscription_type": sub.subscription_type}

@api_router.post("/users/goal")
async def update_calorie_goal(goal: int, current_user: User = Depends(require_user)):
    """Update calorie goal - Premium feature"""
    if current_user.subscription_type == "free":
        raise HTTPException(status_code=403, detail="Custom calorie goals are a premium feature")
    
    await db.users.update_one(
        {"user_id": current_user.user_id},
        {"$set": {"calorie_goal": goal}}
    )
    return {"message": "Calorie goal updated", "goal": goal}

# Premium Feature Routes (Only AI Chat requires subscription)

# User Profile Management (FREE)
@api_router.get("/profile/{user_id}")
async def get_user_profile(user_id: str, current_user: User = Depends(require_user)):
    """Get user profile including height, weight goals, etc."""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    profile = await db.user_profiles.find_one({"user_id": user_id}, {"_id": 0})
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
    
    if not profile:
        profile = {"user_id": user_id}
    
    return {**profile, "user": user}

@api_router.put("/profile/{user_id}")
async def update_user_profile(user_id: str, profile: UserProfileUpdate, current_user: User = Depends(require_user)):
    """Update user profile"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Calculate height in cm if feet/inches provided
    height_cm = profile.height_cm
    if profile.height_ft or profile.height_in:
        ft = profile.height_ft or 0
        inches = profile.height_in or 0
        height_cm = (ft * 12 + inches) * 2.54
    
    update_data = {
        "user_id": user_id,
        "updated_at": datetime.now(timezone.utc)
    }
    
    if height_cm:
        update_data["height_cm"] = round(height_cm, 1)
    if profile.starting_weight_kg:
        update_data["starting_weight_kg"] = profile.starting_weight_kg
    if profile.goal_weight_kg:
        update_data["goal_weight_kg"] = profile.goal_weight_kg
    if profile.birth_date:
        update_data["birth_date"] = profile.birth_date
    if profile.gender:
        update_data["gender"] = profile.gender
    
    await db.user_profiles.update_one(
        {"user_id": user_id},
        {"$set": update_data},
        upsert=True
    )
    
    return {"message": "Profile updated", "profile": update_data}

# Weight Tracking (FREE)
@api_router.post("/weight-logs")
async def create_weight_log(log: WeightLogCreate, current_user: User = Depends(require_user)):
    if current_user.user_id != log.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    weight_kg = log.weight_kg if log.weight_kg else (log.weight_lbs * 0.453592 if log.weight_lbs else None)
    weight_lbs = log.weight_lbs if log.weight_lbs else (log.weight_kg * 2.20462 if log.weight_kg else None)
    
    if not weight_kg and not weight_lbs:
        raise HTTPException(status_code=400, detail="Weight is required")
    
    # Get user's height from profile for BMI calculation
    profile = await db.user_profiles.find_one({"user_id": log.user_id}, {"_id": 0})
    height_cm = log.height_cm or (profile.get("height_cm") if profile else None)
    
    bmi = None
    if height_cm and weight_kg:
        bmi = weight_kg / ((height_cm / 100) ** 2)
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    log_obj = {
        "id": str(uuid.uuid4()),
        "user_id": log.user_id,
        "weight_kg": round(weight_kg, 1),
        "weight_lbs": round(weight_lbs, 1),
        "bmi": round(bmi, 1) if bmi else None,
        "notes": log.notes,
        "date": today,
        "logged_at": datetime.now(timezone.utc)
    }
    
    await db.weight_logs.insert_one(log_obj)
    
    # Update user's streaks for weight logging
    await update_weight_streak(log.user_id)
    
    # Check if this is a new personal best (lowest weight)
    await check_weight_record(log.user_id, weight_kg, today)
    
    # Return serializable version
    return {
        "id": log_obj["id"],
        "user_id": log_obj["user_id"],
        "weight_kg": log_obj["weight_kg"],
        "weight_lbs": log_obj["weight_lbs"],
        "bmi": log_obj["bmi"],
        "notes": log_obj["notes"],
        "date": log_obj["date"],
        "logged_at": log_obj["logged_at"].isoformat()
    }

async def update_weight_streak(user_id: str):
    """Update weight logging streak"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    streak_data = await db.user_streaks.find_one({"user_id": user_id}, {"_id": 0})
    
    if not streak_data:
        streak_data = {"user_id": user_id}
    
    last_log = streak_data.get("last_weight_log")
    if last_log != today:
        yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
        if last_log == yesterday:
            streak_data["weight_loss_streak"] = streak_data.get("weight_loss_streak", 0) + 1
        else:
            streak_data["weight_loss_streak"] = 1
        
        streak_data["last_weight_log"] = today
        if streak_data["weight_loss_streak"] > streak_data.get("longest_weight_streak", 0):
            streak_data["longest_weight_streak"] = streak_data["weight_loss_streak"]
        
        await db.user_streaks.update_one(
            {"user_id": user_id},
            {"$set": streak_data},
            upsert=True
        )

async def check_weight_record(user_id: str, weight_kg: float, date: str):
    """Check and update lowest weight record"""
    current_record = await db.personal_records.find_one(
        {"user_id": user_id, "record_type": "lowest_weight"},
        {"_id": 0}
    )
    
    if not current_record or weight_kg < current_record.get("value", float('inf')):
        await db.personal_records.update_one(
            {"user_id": user_id, "record_type": "lowest_weight"},
            {"$set": {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "record_type": "lowest_weight",
                "value": weight_kg,
                "date": date,
                "created_at": datetime.now(timezone.utc)
            }},
            upsert=True
        )

@api_router.get("/weight-logs/{user_id}")
async def get_weight_logs(user_id: str, days: int = 30, current_user: User = Depends(require_user)):
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    logs = await db.weight_logs.find({"user_id": user_id}, {"_id": 0}).sort("logged_at", -1).limit(days).to_list(days)
    return list(reversed(logs))

@api_router.get("/weight-logs/{user_id}/summary")
async def get_weight_summary(user_id: str, current_user: User = Depends(require_user)):
    """Get weight loss summary and progress"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    profile = await db.user_profiles.find_one({"user_id": user_id}, {"_id": 0})
    logs = await db.weight_logs.find({"user_id": user_id}, {"_id": 0}).sort("logged_at", 1).to_list(1000)
    
    if not logs:
        return {
            "current_weight": None,
            "starting_weight": profile.get("starting_weight_kg") if profile else None,
            "goal_weight": profile.get("goal_weight_kg") if profile else None,
            "total_lost": 0,
            "to_goal": None,
            "progress_percentage": 0,
            "bmi": None,
            "trend": "no_data"
        }
    
    current_weight = logs[-1].get("weight_kg")
    starting_weight = profile.get("starting_weight_kg") if profile else logs[0].get("weight_kg")
    goal_weight = profile.get("goal_weight_kg") if profile else None
    
    total_lost = starting_weight - current_weight if starting_weight else 0
    to_goal = current_weight - goal_weight if goal_weight else None
    
    progress_percent = 0
    if starting_weight and goal_weight and starting_weight != goal_weight:
        total_to_lose = starting_weight - goal_weight
        progress_percent = min(100, max(0, (total_lost / total_to_lose) * 100))
    
    # Determine trend (last 7 days)
    recent_logs = logs[-7:] if len(logs) >= 7 else logs
    trend = "stable"
    if len(recent_logs) >= 2:
        first_recent = recent_logs[0].get("weight_kg")
        last_recent = recent_logs[-1].get("weight_kg")
        diff = last_recent - first_recent
        if diff < -0.5:
            trend = "losing"
        elif diff > 0.5:
            trend = "gaining"
    
    return {
        "current_weight": current_weight,
        "current_weight_lbs": round(current_weight * 2.20462, 1) if current_weight else None,
        "starting_weight": starting_weight,
        "goal_weight": goal_weight,
        "total_lost": round(total_lost, 1),
        "total_lost_lbs": round(total_lost * 2.20462, 1) if total_lost else 0,
        "to_goal": round(to_goal, 1) if to_goal else None,
        "progress_percentage": round(progress_percent, 1),
        "bmi": logs[-1].get("bmi") if logs else None,
        "trend": trend,
        "total_entries": len(logs)
    }

# Progress Photos (FREE for basic, PREMIUM for unlimited storage)
@api_router.post("/progress-photos")
async def upload_progress_photo(photo: ProgressPhotoCreate, current_user: User = Depends(require_user)):
    """Upload a progress photo"""
    if current_user.user_id != photo.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Free users limited to 6 photos (2 before, 2 during, 2 after)
    if current_user.subscription_type == "free":
        existing_count = await db.progress_photos.count_documents({"user_id": photo.user_id})
        if existing_count >= 6:
            raise HTTPException(status_code=403, detail="Free users limited to 6 progress photos. Upgrade to Premium for unlimited photos!")
    
    photo_obj = {
        "id": str(uuid.uuid4()),
        "user_id": photo.user_id,
        "photo_type": photo.photo_type,
        "image_base64": photo.image_base64,
        "weight_at_photo": photo.weight_at_photo,
        "notes": photo.notes,
        "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.progress_photos.insert_one(photo_obj)
    
    # Don't return base64 in response (too large)
    return {
        "id": photo_obj["id"],
        "photo_type": photo_obj["photo_type"],
        "weight_at_photo": photo_obj["weight_at_photo"],
        "date": photo_obj["date"],
        "notes": photo_obj["notes"]
    }

@api_router.get("/progress-photos/{user_id}")
async def get_progress_photos(user_id: str, current_user: User = Depends(require_user)):
    """Get all progress photos for a user"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    photos = await db.progress_photos.find(
        {"user_id": user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    return photos

@api_router.get("/progress-photos/{user_id}/{photo_id}")
async def get_progress_photo(user_id: str, photo_id: str, current_user: User = Depends(require_user)):
    """Get a specific progress photo"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    photo = await db.progress_photos.find_one(
        {"user_id": user_id, "id": photo_id},
        {"_id": 0}
    )
    
    if not photo:
        raise HTTPException(status_code=404, detail="Photo not found")
    
    return photo

@api_router.delete("/progress-photos/{user_id}/{photo_id}")
async def delete_progress_photo(user_id: str, photo_id: str, current_user: User = Depends(require_user)):
    """Delete a progress photo"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    result = await db.progress_photos.delete_one({"user_id": user_id, "id": photo_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Photo not found")
    
    return {"message": "Photo deleted"}

# Water Tracking (FREE)
@api_router.post("/water-logs")
async def create_water_log(log: WaterLogCreate, current_user: User = Depends(require_user)):
    log_obj = WaterLog(user_id=log.user_id, glasses=log.glasses, ml=log.glasses * 250)
    await db.water_logs.insert_one(log_obj.dict())
    return log_obj

@api_router.get("/water-logs/{user_id}/today")
async def get_water_today(user_id: str, current_user: User = Depends(require_user)):
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    logs = await db.water_logs.find({"user_id": user_id, "date": date}, {"_id": 0}).to_list(1000)
    total_glasses = sum(log["glasses"] for log in logs)
    return {"date": date, "total_glasses": total_glasses, "goal": 8, "progress": min(100, (total_glasses / 8) * 100)}

# Goals (FREE)
@api_router.post("/goals")
async def create_goal(goal: GoalCreate, current_user: User = Depends(require_user)):
    deadline = datetime.fromisoformat(goal.deadline) if goal.deadline else None
    goal_obj = Goal(user_id=goal.user_id, goal_type=goal.goal_type, target_value=goal.target_value, deadline=deadline)
    await db.goals.insert_one(goal_obj.dict())
    return goal_obj

@api_router.get("/goals/{user_id}")
async def get_goals(user_id: str, current_user: User = Depends(require_user)):
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    goals = await db.goals.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return goals

# AI Chat (PREMIUM ONLY - Food Calorie Estimator)
@api_router.post("/chat")
async def chat_with_ai(request: ChatRequest, current_user: User = Depends(require_user)):
    if current_user.subscription_type == "free":
        raise HTTPException(status_code=403, detail="AI Calorie Chat is a premium feature. Upgrade to get instant calorie estimates for any food!")
    
    try:
        llm_key = os.environ.get('EMERGENT_LLM_KEY')
        chat = LlmChat(
            api_key=llm_key,
            session_id=f"calorie_chat_{request.user_id}",
            system_message="""You are an AI calorie estimation expert. When users describe or ask about food, provide:
1. Estimated calories (be specific)
2. Protein, carbs, fat breakdown
3. Serving size assumption
4. Brief nutritional insight

Format response as:
**[Food Name]**
Calories: [X] cal
Protein: [X]g | Carbs: [X]g | Fat: [X]g
Serving: [description]
💡 [One helpful tip]

Be conversational but concise. If unsure about specifics, make reasonable estimates and mention it."""
        ).with_model("openai", "gpt-4o")
        
        user_message = UserMessage(text=request.message)
        response = await chat.send_message(user_message)
        
        chat_obj = ChatMessage(user_id=request.user_id, message=request.message, response=response)
        await db.chat_history.insert_one(chat_obj.dict())
        
        return {"message": request.message, "response": response}
    except Exception as e:
        logging.error(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail="AI service unavailable")

@api_router.get("/chat/{user_id}/history")
async def get_chat_history(user_id: str, limit: int = 50, current_user: User = Depends(require_user)):
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    history = await db.chat_history.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    return list(reversed(history))

# Nutrition Insights (FREE)
@api_router.get("/insights/{user_id}")
async def get_nutrition_insights(user_id: str, days: int = 7, current_user: User = Depends(require_user)):
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get last N days of data
    insights = []
    for i in range(days):
        date = (datetime.now(timezone.utc) - timedelta(days=i)).strftime("%Y-%m-%d")
        food_logs = await db.food_logs.find({"user_id": user_id, "date": date}, {"_id": 0}).to_list(1000)
        exercise_logs = await db.exercise_logs.find({"user_id": user_id, "date": date}, {"_id": 0}).to_list(1000)
        
        total_cal = sum(log["calories"] * log.get("quantity", 1) for log in food_logs)
        total_protein = sum(log.get("protein", 0) * log.get("quantity", 1) for log in food_logs)
        total_carbs = sum(log.get("carbs", 0) * log.get("quantity", 1) for log in food_logs)
        total_fat = sum(log.get("fat", 0) * log.get("quantity", 1) for log in food_logs)
        burned = sum(log["calories_burned"] for log in exercise_logs)
        
        insights.append({"date": date, "calories": total_cal, "protein": total_protein, "carbs": total_carbs, "fat": total_fat, "burned": burned, "net": total_cal - burned})
    
    return list(reversed(insights))

# Notification Routes
@api_router.get("/notifications")
async def get_notifications(current_user: User = Depends(require_user)):
    notifications = await db.notifications.find(
        {"user_id": current_user.user_id},
        {"_id": 0}
    ).sort("created_at", -1).limit(50).to_list(50)
    return notifications

@api_router.post("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, current_user: User = Depends(require_user)):
    await db.notifications.update_one(
        {"id": notification_id, "user_id": current_user.user_id},
        {"$set": {"read": True}}
    )
    return {"message": "Notification marked as read"}

# ==================== AI MEAL SCANNING ====================

@api_router.post("/scan-meal")
async def scan_meal_photo(request: MealScanRequest, current_user: User = Depends(require_user)):
    """AI-powered meal photo scanning to identify foods and estimate calories/macros"""
    try:
        llm_key = os.environ.get('EMERGENT_LLM_KEY')
        is_premium = current_user.subscription_type in ["premium", "premium_yearly", "trial"]
        
        # Build system prompt based on subscription
        if is_premium:
            system_prompt = """You are an expert nutritionist and food recognition AI. Analyze the food image and provide:
1. Identify ALL food items visible
2. Estimate portion sizes accurately
3. Calculate calories and macros for EACH item
4. Provide total meal breakdown
5. Suggest healthier alternatives with lower calories
6. Provide meal preparation tips
7. Rate the meal's nutritional quality (1-10)

IMPORTANT: Respond in this EXACT JSON format:
{
    "food_items": [
        {"name": "Food Name", "portion": "portion size", "calories": 123, "protein": 10, "carbs": 15, "fat": 5}
    ],
    "total_calories": 500,
    "total_protein": 30,
    "total_carbs": 45,
    "total_fat": 20,
    "meal_quality_score": 7,
    "healthier_alternatives": [
        {"original": "White Rice", "alternative": "Cauliflower Rice", "calories_saved": 150}
    ],
    "tips": ["Tip 1", "Tip 2"],
    "analysis": "Brief nutritional analysis of the meal"
}"""
        else:
            system_prompt = """You are a food recognition AI. Analyze the food image and provide basic nutritional info.

IMPORTANT: Respond in this EXACT JSON format:
{
    "food_items": [
        {"name": "Food Name", "portion": "portion size", "calories": 123, "protein": 10, "carbs": 15, "fat": 5}
    ],
    "total_calories": 500,
    "total_protein": 30,
    "total_carbs": 45,
    "total_fat": 20,
    "analysis": "Brief description of the meal"
}"""
        
        from emergentintegrations.llm.chat import ImageContent
        
        chat = LlmChat(
            api_key=llm_key,
            session_id=f"meal_scan_{request.user_id}_{uuid.uuid4().hex[:8]}",
            system_message=system_prompt
        ).with_model("gemini", "gemini-2.5-flash")
        
        # Clean base64 string (remove data:image prefix if present)
        image_data = request.image_base64
        if "base64," in image_data:
            image_data = image_data.split("base64,")[1]
        
        image_content = ImageContent(image_base64=image_data)
        
        # Create user message with image
        user_message = UserMessage(text=f"Analyze this {request.meal_type} and identify all foods with their nutritional content.")
        user_message.image_content = image_content
        
        response = await chat.send_message(user_message)
        
        # Parse JSON response
        import json
        try:
            # Find JSON in response
            json_start = response.find('{')
            json_end = response.rfind('}') + 1
            if json_start != -1 and json_end > json_start:
                result = json.loads(response[json_start:json_end])
            else:
                result = {"error": "Could not parse response", "raw": response}
        except json.JSONDecodeError:
            result = {"error": "Invalid JSON response", "raw": response}
        
        # Store scan in history
        scan_record = {
            "id": str(uuid.uuid4()),
            "user_id": request.user_id,
            "meal_type": request.meal_type,
            "result": result,
            "is_premium": is_premium,
            "created_at": datetime.now(timezone.utc),
            "date": datetime.now(timezone.utc).strftime("%Y-%m-%d")
        }
        await db.meal_scans.insert_one(scan_record)
        
        # Add premium features info if free user
        if not is_premium:
            result["premium_features_available"] = [
                "Healthier alternatives suggestions",
                "Meal quality scoring",
                "Detailed nutrition tips",
                "Unlimited scans per day"
            ]
        
        return result
        
    except Exception as e:
        logging.error(f"Meal scan error: {e}")
        raise HTTPException(status_code=500, detail=f"AI service unavailable: {str(e)}")

@api_router.get("/scan-meal/{user_id}/history")
async def get_meal_scan_history(user_id: str, limit: int = 20, current_user: User = Depends(require_user)):
    """Get meal scan history"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    history = await db.meal_scans.find(
        {"user_id": user_id},
        {"_id": 0, "result.raw": 0}  # Exclude raw response
    ).sort("created_at", -1).limit(limit).to_list(limit)
    
    return history

# ==================== ENHANCED BARCODE SCANNING ====================

# Barcode database (mock - in production would use external API)
BARCODE_DATABASE = {
    "038000845109": {"name": "Kellogg's Frosted Flakes", "calories": 130, "protein": 1, "carbs": 31, "fat": 0, "serving_size": "1 cup (37g)", "brand": "Kellogg's"},
    "028400064057": {"name": "Doritos Nacho Cheese", "calories": 150, "protein": 2, "carbs": 18, "fat": 8, "serving_size": "11 chips (28g)", "brand": "Frito-Lay"},
    "049000042566": {"name": "Coca-Cola Classic", "calories": 140, "protein": 0, "carbs": 39, "fat": 0, "serving_size": "12 fl oz (355ml)", "brand": "Coca-Cola"},
    "012000001536": {"name": "Pepsi", "calories": 150, "protein": 0, "carbs": 41, "fat": 0, "serving_size": "12 fl oz (355ml)", "brand": "PepsiCo"},
    "041331092142": {"name": "Greek Yogurt", "calories": 100, "protein": 17, "carbs": 6, "fat": 0, "serving_size": "5.3 oz (150g)", "brand": "Chobani"},
    "038000138416": {"name": "Nature Valley Granola Bar", "calories": 190, "protein": 4, "carbs": 29, "fat": 7, "serving_size": "2 bars (42g)", "brand": "General Mills"},
    "041196910759": {"name": "Quest Protein Bar", "calories": 190, "protein": 21, "carbs": 21, "fat": 8, "serving_size": "1 bar (60g)", "brand": "Quest"},
    "851770003018": {"name": "RXBAR Chocolate Sea Salt", "calories": 210, "protein": 12, "carbs": 23, "fat": 9, "serving_size": "1 bar (52g)", "brand": "RXBAR"},
    "041143100134": {"name": "KIND Almond Bar", "calories": 200, "protein": 6, "carbs": 17, "fat": 15, "serving_size": "1 bar (40g)", "brand": "KIND"},
    "041270003117": {"name": "Clif Bar Chocolate Chip", "calories": 250, "protein": 9, "carbs": 45, "fat": 5, "serving_size": "1 bar (68g)", "brand": "Clif"},
}

@api_router.post("/scan-barcode")
async def scan_barcode(request: BarcodeScanRequest, current_user: User = Depends(require_user)):
    """Scan barcode to get food nutritional information"""
    barcode = request.barcode.strip()
    is_premium = current_user.subscription_type in ["premium", "premium_yearly", "trial"]
    
    # Look up barcode
    food_info = BARCODE_DATABASE.get(barcode)
    
    if not food_info:
        # For demo, generate estimated info for unknown barcodes
        return {
            "found": False,
            "barcode": barcode,
            "message": "Product not found in database",
            "suggestion": "Try scanning again or manually search for the food"
        }
    
    result = {
        "found": True,
        "barcode": barcode,
        **food_info
    }
    
    # Premium features
    if is_premium:
        # Add healthier alternatives
        llm_key = os.environ.get('EMERGENT_LLM_KEY')
        try:
            chat = LlmChat(
                api_key=llm_key,
                session_id=f"barcode_{request.user_id}_{barcode}",
                system_message="""You are a nutrition expert. Suggest 2-3 healthier alternatives for the given food item. Be concise.
Return JSON format: {"alternatives": [{"name": "Product Name", "why": "Brief reason", "estimated_calories": 100}]}"""
            ).with_model("openai", "gpt-4o-mini")
            
            response = await chat.send_message(UserMessage(
                text=f"Suggest healthier alternatives for: {food_info['name']} ({food_info['calories']} cal per serving)"
            ))
            
            import json
            try:
                json_start = response.find('{')
                json_end = response.rfind('}') + 1
                if json_start != -1:
                    alternatives_data = json.loads(response[json_start:json_end])
                    result["healthier_alternatives"] = alternatives_data.get("alternatives", [])
            except:
                pass
        except Exception as e:
            logging.error(f"Barcode alternatives error: {e}")
        
        result["detailed_nutrition"] = {
            "fiber": "2g",
            "sugar": f"{int(food_info['carbs'] * 0.4)}g",
            "sodium": "150mg",
            "vitamins": ["Vitamin D", "Calcium"]
        }
    else:
        result["premium_features_available"] = [
            "Healthier alternatives suggestions",
            "Detailed nutrition breakdown",
            "Daily intake tracking"
        ]
    
    # Store scan
    scan_record = {
        "id": str(uuid.uuid4()),
        "user_id": request.user_id,
        "barcode": barcode,
        "product": food_info,
        "created_at": datetime.now(timezone.utc)
    }
    await db.barcode_scans.insert_one(scan_record)
    
    return result

# ==================== ENHANCED AI CHAT ====================

@api_router.post("/ai-assistant")
async def ai_assistant_chat(request: ChatRequest, current_user: User = Depends(require_user)):
    """AI assistant for meal plans, workout recommendations, and nutrition advice"""
    is_premium = current_user.subscription_type in ["premium", "premium_yearly", "trial"]
    
    # Free users get limited queries per day
    if not is_premium:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        query_count = await db.ai_queries.count_documents({
            "user_id": current_user.user_id,
            "date": today
        })
        if query_count >= 3:
            raise HTTPException(
                status_code=403, 
                detail="Free users limited to 3 AI queries per day. Upgrade to Premium for unlimited access!"
            )
    
    try:
        llm_key = os.environ.get('EMERGENT_LLM_KEY')
        
        # Different system prompts based on chat type and subscription
        system_prompts = {
            "meal_plan": """You are a certified nutritionist creating personalized meal plans. Consider:
- User's calorie goals
- Balanced macros (protein, carbs, fats)
- Variety and taste preferences
- Easy-to-prepare meals
Format meal plans with clear structure: Breakfast, Lunch, Dinner, Snacks with calories.""",
            
            "workout": """You are a certified personal trainer. Create workout recommendations that:
- Match user's fitness level
- Target their goals (weight loss, muscle gain, endurance)
- Include warm-up and cool-down
- Provide exercise alternatives
Format with sets, reps, and rest periods.""",
            
            "nutrition": """You are a nutrition expert. Provide advice on:
- Healthy eating habits
- Macro and micronutrient balance
- Meal timing and portion control
- Healthy alternatives to favorite foods
Be encouraging and practical.""",
            
            "general": """You are a helpful health and fitness assistant for the Lyfe calorie tracker app. Help users with:
- Calorie and nutrition questions
- Exercise and fitness tips
- Healthy lifestyle advice
- Using the app effectively
Be friendly, concise, and supportive."""
        }
        
        chat_type = request.chat_type if request.chat_type in system_prompts else "general"
        system_message = system_prompts[chat_type]
        
        if is_premium:
            system_message += "\n\nAs a Premium user, provide detailed, personalized advice with specific recommendations."
        else:
            system_message += "\n\nProvide helpful but brief advice. Mention that Premium users get more detailed, personalized plans."
        
        chat = LlmChat(
            api_key=llm_key,
            session_id=f"assistant_{current_user.user_id}_{chat_type}",
            system_message=system_message
        ).with_model("openai", "gpt-4o")
        
        # Get user context for personalization
        user_profile = await db.user_profiles.find_one({"user_id": current_user.user_id}, {"_id": 0})
        weight_summary = await db.weight_logs.find({"user_id": current_user.user_id}, {"_id": 0}).sort("logged_at", -1).limit(1).to_list(1)
        
        context = ""
        if user_profile:
            if user_profile.get("goal_weight_kg"):
                context += f"\nUser's goal weight: {user_profile['goal_weight_kg']}kg"
        if weight_summary:
            context += f"\nUser's current weight: {weight_summary[0].get('weight_kg')}kg"
        
        full_message = request.message
        if context and is_premium:
            full_message = f"User context:{context}\n\nUser question: {request.message}"
        
        response = await chat.send_message(UserMessage(text=full_message))
        
        # Store query
        query_record = {
            "id": str(uuid.uuid4()),
            "user_id": current_user.user_id,
            "chat_type": chat_type,
            "message": request.message,
            "response": response,
            "is_premium": is_premium,
            "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "created_at": datetime.now(timezone.utc)
        }
        await db.ai_queries.insert_one(query_record)
        
        result = {
            "message": request.message,
            "response": response,
            "chat_type": chat_type
        }
        
        if not is_premium:
            today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            remaining = 3 - await db.ai_queries.count_documents({
                "user_id": current_user.user_id,
                "date": today
            })
            result["queries_remaining_today"] = max(0, remaining)
            result["premium_benefits"] = [
                "Unlimited AI queries",
                "Personalized meal plans",
                "Custom workout routines",
                "Detailed nutrition analysis"
            ]
        
        return result
        
    except Exception as e:
        logging.error(f"AI Assistant error: {e}")
        raise HTTPException(status_code=500, detail="AI service unavailable")

@api_router.get("/ai-assistant/{user_id}/history")
async def get_ai_chat_history(user_id: str, chat_type: str = None, limit: int = 30, current_user: User = Depends(require_user)):
    """Get AI assistant chat history"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    query = {"user_id": user_id}
    if chat_type:
        query["chat_type"] = chat_type
    
    history = await db.ai_queries.find(query, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    return list(reversed(history))

# ==================== STRIPE SUBSCRIPTION ENDPOINTS ====================

class CreateSubscriptionRequest(BaseModel):
    user_id: str
    plan_type: str  # 'monthly' or 'yearly'
    payment_method_id: Optional[str] = None

@api_router.get("/subscription/plans")
async def get_subscription_plans():
    """Get available subscription plans"""
    return {
        "plans": [
            {
                "id": "monthly",
                "name": "Premium Monthly",
                "price": 9.99,
                "price_cents": 999,
                "interval": "month",
                "trial_days": 7,
                "features": [
                    "Unlimited AI meal scans",
                    "Unlimited AI chat queries",
                    "Personalized meal plans",
                    "Custom workout routines",
                    "Detailed nutrition analysis",
                    "Unlimited progress photos",
                    "Ad-free experience"
                ]
            },
            {
                "id": "yearly",
                "name": "Premium Yearly",
                "price": 79.99,
                "price_cents": 7999,
                "interval": "year",
                "trial_days": 7,
                "savings": 40,
                "features": [
                    "Everything in Monthly",
                    "Save $40 per year",
                    "Priority support",
                    "Early access to new features"
                ]
            }
        ],
        "stripe_publishable_key": STRIPE_PUBLISHABLE_KEY
    }

@api_router.post("/subscription/create")
async def create_subscription(request: CreateSubscriptionRequest, current_user: User = Depends(require_user)):
    """Create a new subscription (Demo Mode - no actual charges)"""
    if current_user.user_id != request.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if request.plan_type not in SUBSCRIPTION_PLANS:
        raise HTTPException(status_code=400, detail="Invalid plan type")
    
    plan = SUBSCRIPTION_PLANS[request.plan_type]
    
    # Calculate trial end date
    trial_end = datetime.now(timezone.utc) + timedelta(days=plan["trial_days"])
    
    # Calculate subscription end date based on interval
    if plan["interval"] == "month":
        subscription_end = trial_end + timedelta(days=30)
    else:
        subscription_end = trial_end + timedelta(days=365)
    
    # Create subscription record
    subscription_id = f"sub_{uuid.uuid4().hex[:16]}"
    subscription = {
        "id": subscription_id,
        "user_id": request.user_id,
        "plan_type": request.plan_type,
        "plan_name": plan["name"],
        "price_cents": plan["price"],
        "interval": plan["interval"],
        "status": "trialing",  # Start with trial
        "trial_start": datetime.now(timezone.utc),
        "trial_end": trial_end,
        "current_period_start": datetime.now(timezone.utc),
        "current_period_end": subscription_end,
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
        "is_demo": True  # Flag for demo mode
    }
    
    await db.subscriptions.insert_one(subscription)
    
    # Update user's subscription type
    await db.users.update_one(
        {"user_id": request.user_id},
        {"$set": {
            "subscription_type": "trial",
            "subscription_id": subscription_id,
            "trial_end": trial_end
        }}
    )
    
    return {
        "subscription_id": subscription_id,
        "status": "trialing",
        "plan_type": request.plan_type,
        "trial_end": trial_end.isoformat(),
        "message": "🎉 Your 7-day free trial has started! (Demo Mode - no charges)",
        "is_demo": True
    }

@api_router.get("/subscription/{user_id}")
async def get_user_subscription(user_id: str, current_user: User = Depends(require_user)):
    """Get user's current subscription"""
    if current_user.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    subscription = await db.subscriptions.find_one(
        {"user_id": user_id, "status": {"$in": ["active", "trialing"]}},
        {"_id": 0}
    )
    
    if not subscription:
        return {
            "has_subscription": False,
            "subscription_type": "free"
        }
    
    return {
        "has_subscription": True,
        **subscription
    }

@api_router.post("/subscription/{subscription_id}/cancel")
async def cancel_subscription(subscription_id: str, current_user: User = Depends(require_user)):
    """Cancel a subscription"""
    subscription = await db.subscriptions.find_one({"id": subscription_id}, {"_id": 0})
    
    if not subscription:
        raise HTTPException(status_code=404, detail="Subscription not found")
    
    if subscription["user_id"] != current_user.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Update subscription status
    await db.subscriptions.update_one(
        {"id": subscription_id},
        {"$set": {
            "status": "canceled",
            "canceled_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc)
        }}
    )
    
    # Update user's subscription type back to free
    await db.users.update_one(
        {"user_id": current_user.user_id},
        {"$set": {"subscription_type": "free"}}
    )
    
    return {"message": "Subscription canceled successfully", "status": "canceled"}

@api_router.post("/subscription/{subscription_id}/upgrade")
async def upgrade_subscription(subscription_id: str, current_user: User = Depends(require_user)):
    """Upgrade from monthly to yearly subscription"""
    subscription = await db.subscriptions.find_one({"id": subscription_id}, {"_id": 0})
    
    if not subscription:
        raise HTTPException(status_code=404, detail="Subscription not found")
    
    if subscription["user_id"] != current_user.user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if subscription["plan_type"] == "yearly":
        raise HTTPException(status_code=400, detail="Already on yearly plan")
    
    # Update to yearly plan
    yearly_plan = SUBSCRIPTION_PLANS["yearly"]
    subscription_end = datetime.now(timezone.utc) + timedelta(days=365)
    
    await db.subscriptions.update_one(
        {"id": subscription_id},
        {"$set": {
            "plan_type": "yearly",
            "plan_name": yearly_plan["name"],
            "price_cents": yearly_plan["price"],
            "interval": yearly_plan["interval"],
            "current_period_end": subscription_end,
            "updated_at": datetime.now(timezone.utc)
        }}
    )
    
    return {
        "message": "Upgraded to yearly plan successfully! You saved $40!",
        "plan_type": "yearly",
        "savings": 40
    }

# Include the router in the main app
app.include_router(api_router)

# Root endpoint for deployment health checks
@app.get("/")
async def root():
    """Root endpoint for deployment verification"""
    return {
        "app": "Lyfe: Calorie Counter API",
        "version": "1.0.0",
        "status": "running",
        "docs": "/docs",
        "health": "/api/health"
    }

# Health check endpoint (no auth required)
@app.get("/api/health")
async def health_check():
    """Health check endpoint for deployment verification"""
    try:
        # Check MongoDB connection
        await db.command("ping")
        db_status = "connected"
    except Exception as e:
        db_status = f"error: {str(e)}"
    
    return {
        "status": "healthy",
        "service": "Lyfe Calorie Tracker API",
        "database": db_status,
        "timestamp": datetime.now(timezone.utc).isoformat()
    }

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
