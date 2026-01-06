from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timedelta
import hashlib

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# ==================== MODELS ====================

class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    password_hash: str
    name: str
    subscription_type: str = "free"  # free, trial, monthly, yearly
    subscription_start: Optional[datetime] = None
    subscription_end: Optional[datetime] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    subscription_type: str
    subscription_start: Optional[datetime]
    subscription_end: Optional[datetime]

class FoodItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    calories: float
    protein: float = 0
    carbs: float = 0
    fat: float = 0
    serving_size: str = "1 serving"
    barcode: Optional[str] = None
    category: str = "general"  # general, restaurant, packaged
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
    meal_type: str = "snack"  # breakfast, lunch, dinner, snack
    logged_at: datetime = Field(default_factory=datetime.utcnow)
    date: str = Field(default_factory=lambda: datetime.utcnow().strftime("%Y-%m-%d"))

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
    subscription_type: str  # trial, monthly, yearly

# ==================== HELPER FUNCTIONS ====================

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

# ==================== MOCK FOOD DATABASE ====================

MOCK_FOOD_DATABASE = [
    # Common Foods
    {"name": "Apple", "calories": 95, "protein": 0.5, "carbs": 25, "fat": 0.3, "serving_size": "1 medium", "category": "general"},
    {"name": "Banana", "calories": 105, "protein": 1.3, "carbs": 27, "fat": 0.4, "serving_size": "1 medium", "category": "general"},
    {"name": "Orange", "calories": 62, "protein": 1.2, "carbs": 15, "fat": 0.2, "serving_size": "1 medium", "category": "general"},
    {"name": "Chicken Breast", "calories": 165, "protein": 31, "carbs": 0, "fat": 3.6, "serving_size": "100g", "category": "general"},
    {"name": "Rice", "calories": 130, "protein": 2.7, "carbs": 28, "fat": 0.3, "serving_size": "1 cup cooked", "category": "general"},
    {"name": "Pasta", "calories": 200, "protein": 7, "carbs": 40, "fat": 1.3, "serving_size": "1 cup cooked", "category": "general"},
    {"name": "Bread", "calories": 79, "protein": 2.7, "carbs": 15, "fat": 1, "serving_size": "1 slice", "category": "general"},
    {"name": "Egg", "calories": 78, "protein": 6.3, "carbs": 0.6, "fat": 5.3, "serving_size": "1 large", "category": "general"},
    {"name": "Milk", "calories": 149, "protein": 8, "carbs": 12, "fat": 8, "serving_size": "1 cup", "category": "general"},
    {"name": "Yogurt", "calories": 100, "protein": 10, "carbs": 13, "fat": 0.4, "serving_size": "1 cup", "category": "general"},
    {"name": "Cheese", "calories": 113, "protein": 7, "carbs": 0.9, "fat": 9, "serving_size": "1 oz", "category": "general"},
    {"name": "Salmon", "calories": 206, "protein": 22, "carbs": 0, "fat": 13, "serving_size": "100g", "category": "general"},
    {"name": "Broccoli", "calories": 55, "protein": 3.7, "carbs": 11, "fat": 0.6, "serving_size": "1 cup", "category": "general"},
    {"name": "Potato", "calories": 163, "protein": 4.3, "carbs": 37, "fat": 0.2, "serving_size": "1 medium", "category": "general"},
    {"name": "Sweet Potato", "calories": 112, "protein": 2, "carbs": 26, "fat": 0.1, "serving_size": "1 medium", "category": "general"},
    
    # McDonald's
    {"name": "Big Mac", "calories": 563, "protein": 26, "carbs": 46, "fat": 33, "serving_size": "1 burger", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Quarter Pounder", "calories": 520, "protein": 26, "carbs": 42, "fat": 26, "serving_size": "1 burger", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "Chicken McNuggets", "calories": 170, "protein": 9, "carbs": 10, "fat": 10, "serving_size": "4 pieces", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "French Fries", "calories": 320, "protein": 4, "carbs": 43, "fat": 15, "serving_size": "Medium", "category": "restaurant", "restaurant": "McDonald's"},
    {"name": "McFlurry", "calories": 510, "protein": 13, "carbs": 80, "fat": 16, "serving_size": "Regular", "category": "restaurant", "restaurant": "McDonald's"},
    
    # Subway
    {"name": "Turkey Breast Sub", "calories": 280, "protein": 18, "carbs": 46, "fat": 3.5, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Italian BMT", "calories": 390, "protein": 19, "carbs": 45, "fat": 14, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Veggie Delite", "calories": 230, "protein": 9, "carbs": 44, "fat": 2.5, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    {"name": "Meatball Marinara", "calories": 480, "protein": 21, "carbs": 59, "fat": 17, "serving_size": "6 inch", "category": "restaurant", "restaurant": "Subway"},
    
    # Starbucks
    {"name": "Caffe Latte", "calories": 190, "protein": 13, "carbs": 19, "fat": 7, "serving_size": "Grande", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Caramel Frappuccino", "calories": 370, "protein": 5, "carbs": 54, "fat": 15, "serving_size": "Grande", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Egg McMuffin", "calories": 310, "protein": 17, "carbs": 31, "fat": 13, "serving_size": "1 sandwich", "category": "restaurant", "restaurant": "Starbucks"},
    {"name": "Blueberry Muffin", "calories": 380, "protein": 6, "carbs": 54, "fat": 16, "serving_size": "1 muffin", "category": "restaurant", "restaurant": "Starbucks"},
    
    # Pizza Hut
    {"name": "Pepperoni Pizza", "calories": 300, "protein": 13, "carbs": 30, "fat": 13, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "Cheese Pizza", "calories": 240, "protein": 11, "carbs": 29, "fat": 9, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    {"name": "Supreme Pizza", "calories": 320, "protein": 13, "carbs": 31, "fat": 15, "serving_size": "1 slice", "category": "restaurant", "restaurant": "Pizza Hut"},
    
    # Chipotle
    {"name": "Chicken Bowl", "calories": 540, "protein": 40, "carbs": 53, "fat": 16, "serving_size": "1 bowl", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Steak Burrito", "calories": 810, "protein": 45, "carbs": 82, "fat": 30, "serving_size": "1 burrito", "category": "restaurant", "restaurant": "Chipotle"},
    {"name": "Chips & Guacamole", "calories": 770, "protein": 10, "carbs": 74, "fat": 50, "serving_size": "1 serving", "category": "restaurant", "restaurant": "Chipotle"},
    
    # Packaged Foods with Barcodes
    {"name": "Coca-Cola", "calories": 140, "protein": 0, "carbs": 39, "fat": 0, "serving_size": "12 oz", "category": "packaged", "barcode": "049000042566"},
    {"name": "Lay's Classic Chips", "calories": 160, "protein": 2, "carbs": 15, "fat": 10, "serving_size": "1 oz", "category": "packaged", "barcode": "028400056212"},
    {"name": "Snickers Bar", "calories": 250, "protein": 4, "carbs": 33, "fat": 12, "serving_size": "1 bar", "category": "packaged", "barcode": "040000516538"},
    {"name": "Pop-Tarts Strawberry", "calories": 200, "protein": 2, "carbs": 37, "fat": 5, "serving_size": "1 pastry", "category": "packaged", "barcode": "038000358524"},
    {"name": "Doritos Nacho Cheese", "calories": 150, "protein": 2, "carbs": 18, "fat": 8, "serving_size": "1 oz", "category": "packaged", "barcode": "028400315050"},
    {"name": "Nature Valley Granola Bar", "calories": 190, "protein": 4, "carbs": 29, "fat": 7, "serving_size": "2 bars", "category": "packaged", "barcode": "016000264335"},
]

# ==================== ROUTES ====================

@api_router.get("/")
async def root():
    return {"message": "Calorie Tracker API"}

# User Routes
@api_router.post("/auth/register", response_model=UserResponse)
async def register(user: UserCreate):
    # Check if user exists
    existing = await db.users.find_one({"email": user.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create new user
    user_obj = User(
        email=user.email,
        password_hash=hash_password(user.password),
        name=user.name
    )
    await db.users.insert_one(user_obj.dict())
    
    return UserResponse(**user_obj.dict())

@api_router.post("/auth/login", response_model=UserResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email})
    if not user or user["password_hash"] != hash_password(credentials.password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    return UserResponse(**user)

@api_router.get("/users/{user_id}", response_model=UserResponse)
async def get_user(user_id: str):
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return UserResponse(**user)

# Subscription Routes
@api_router.post("/subscription/update")
async def update_subscription(sub: SubscriptionUpdate):
    user = await db.users.find_one({"id": sub.user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    now = datetime.utcnow()
    
    if sub.subscription_type == "trial":
        end_date = now + timedelta(days=7)
    elif sub.subscription_type == "monthly":
        end_date = now + timedelta(days=30)
    elif sub.subscription_type == "yearly":
        end_date = now + timedelta(days=365)
    else:
        end_date = None
    
    await db.users.update_one(
        {"id": sub.user_id},
        {"$set": {
            "subscription_type": sub.subscription_type,
            "subscription_start": now,
            "subscription_end": end_date
        }}
    )
    
    return {"message": "Subscription updated", "subscription_type": sub.subscription_type}

# Food Search Routes
@api_router.get("/foods/search")
async def search_foods(query: str):
    query_lower = query.lower()
    results = [
        food for food in MOCK_FOOD_DATABASE
        if query_lower in food["name"].lower() or 
           (food.get("restaurant") and query_lower in food["restaurant"].lower())
    ]
    return results[:20]  # Return top 20 results

@api_router.get("/foods/barcode/{barcode}")
async def get_food_by_barcode(barcode: str):
    for food in MOCK_FOOD_DATABASE:
        if food.get("barcode") == barcode:
            return food
    raise HTTPException(status_code=404, detail="Food not found for barcode")

@api_router.get("/foods/restaurants")
async def get_restaurants():
    restaurants = list(set([food["restaurant"] for food in MOCK_FOOD_DATABASE if food.get("restaurant")]))
    return restaurants

@api_router.get("/foods/restaurant/{restaurant_name}")
async def get_restaurant_foods(restaurant_name: str):
    foods = [food for food in MOCK_FOOD_DATABASE if food.get("restaurant") == restaurant_name]
    return foods

# Food Log Routes
@api_router.post("/food-logs", response_model=FoodLog)
async def create_food_log(log: FoodLogCreate):
    log_obj = FoodLog(**log.dict())
    await db.food_logs.insert_one(log_obj.dict())
    return log_obj

@api_router.get("/food-logs/{user_id}")
async def get_food_logs(user_id: str, date: Optional[str] = None):
    query = {"user_id": user_id}
    if date:
        query["date"] = date
    else:
        query["date"] = datetime.utcnow().strftime("%Y-%m-%d")
    
    logs = await db.food_logs.find(query, {"_id": 0}).sort("logged_at", -1).to_list(1000)
    return logs

@api_router.get("/food-logs/{user_id}/summary")
async def get_daily_summary(user_id: str, date: Optional[str] = None):
    if not date:
        date = datetime.utcnow().strftime("%Y-%m-%d")
    
    logs = await db.food_logs.find({"user_id": user_id, "date": date}, {"_id": 0}).to_list(1000)
    
    total_calories = sum(log["calories"] * log.get("quantity", 1) for log in logs)
    total_protein = sum(log.get("protein", 0) * log.get("quantity", 1) for log in logs)
    total_carbs = sum(log.get("carbs", 0) * log.get("quantity", 1) for log in logs)
    total_fat = sum(log.get("fat", 0) * log.get("quantity", 1) for log in logs)
    
    return {
        "date": date,
        "total_calories": round(total_calories, 1),
        "total_protein": round(total_protein, 1),
        "total_carbs": round(total_carbs, 1),
        "total_fat": round(total_fat, 1),
        "meals_count": len(logs)
    }

@api_router.delete("/food-logs/{log_id}")
async def delete_food_log(log_id: str):
    result = await db.food_logs.delete_one({"id": log_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Food log not found")
    return {"message": "Food log deleted"}

# Include the router in the main app
app.include_router(api_router)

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
