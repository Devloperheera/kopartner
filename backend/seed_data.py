"""
Seed script — populates the database with ~1000 users and proportional data.

Run:
  cd backend
  python scripts/seed_data.py

Creates:
- 10 service catalog entries
- 3 document type configs
- 3 membership plans
- 1000 users (distribution below)
- ~300 KoPartner profiles
- ~200 memberships + transactions
- ~500 bookings + transactions
- ~2000 notifications
- 28 scheduler logs
"""
import asyncio
import uuid
import random
import json
from datetime import datetime, timedelta
from decimal import Decimal

import bcrypt
from sqlalchemy import text

import sys
sys.path.insert(0, '.')

from app.core.database import AsyncSessionLocal, engine, Base
from app.modules.auth.models import User, UserRole
from app.modules.user.models import Profile, KoPartnerProfile, UserDocument
from app.modules.config.models import DocumentTypeConfig
from app.modules.services.models import ServiceCatalog, Booking, BookingStatus
from app.modules.payment.models import MembershipPlan, Membership, Transaction, TransactionType, TransactionStatus
from app.modules.notification.models import Notification, NotificationType
from app.modules.scheduler.models import SchedulerLog, TaskStatus


def uid():
    return str(uuid.uuid4())


def hash_pw(plain: str) -> str:
    return bcrypt.hashpw(plain.encode(), bcrypt.gensalt()).decode()


DEFAULT_PASSWORD = hash_pw("Test@1234")
NOW = datetime.utcnow()

# ══════════════════════════════════════════════════════════════════════════════
# SEED DATA
# ══════════════════════════════════════════════════════════════════════════════

SERVICES = [
    {"key": "elder_care", "name": "Elder Care", "default_rate": 1000, "description": "Companionship and care for elderly", "display_order": 1},
    {"key": "in_person_meeting", "name": "In-Person Meeting", "default_rate": 1500, "description": "Face-to-face meeting and conversation", "display_order": 2},
    {"key": "hangingout", "name": "Hangingout", "default_rate": 1500, "description": "Casual hangout and companionship", "display_order": 3},
    {"key": "clubbing", "name": "Clubbing", "default_rate": 2000, "description": "Night out and clubbing partner", "display_order": 4},
    {"key": "movie_companion", "name": "Movie Companion", "default_rate": 2000, "description": "Movie watching partner", "display_order": 5},
    {"key": "shopping_buddy", "name": "Shopping Buddy", "default_rate": 1200, "description": "Shopping companion", "display_order": 6},
    {"key": "medical_support", "name": "Medical Support", "default_rate": 1500, "description": "Hospital visits and medical support", "display_order": 7},
    {"key": "domestic_help", "name": "Domestic Help", "default_rate": 1000, "description": "Household assistance", "display_order": 8},
    {"key": "travel_partner", "name": "Travel Partner", "default_rate": 2500, "description": "Travel companion", "display_order": 9},
    {"key": "general_consultation", "name": "General Consultation", "default_rate": 1000, "description": "General advice and consultation", "display_order": 10},
]

DOC_TYPES = [
    {"key": "aadhaar", "label": "Aadhaar Card", "allowed_file_types": ["image/jpeg", "image/png", "application/pdf"], "max_size_mb": 5, "is_required": True, "display_order": 1},
    {"key": "pan", "label": "PAN Card", "allowed_file_types": ["image/jpeg", "image/png", "application/pdf"], "max_size_mb": 5, "is_required": True, "display_order": 2},
    {"key": "address_proof", "label": "Address Proof", "allowed_file_types": ["image/jpeg", "image/png", "application/pdf"], "max_size_mb": 5, "is_required": False, "display_order": 3},
]

PLANS = [
    {"key": "6month", "name": "6 Months", "base_amount": 199, "original_amount": 500, "duration_days": 182, "description": "KoPartner Membership - 6 Months", "display_order": 1},
    {"key": "1year", "name": "1 Year", "base_amount": 499, "original_amount": 1000, "duration_days": 365, "description": "KoPartner Membership - 1 Year (Most Popular)", "display_order": 2},
    {"key": "lifetime", "name": "Lifetime", "base_amount": 999, "original_amount": 2000, "duration_days": None, "description": "KoPartner Membership - Lifetime", "display_order": 3},
]

CITIES = ["Delhi", "Mumbai", "Bangalore", "Pune", "Hyderabad", "Chennai", "Kolkata", "Noida", "Gurgaon", "Jaipur",
          "Chandigarh", "Lucknow", "Ahmedabad", "Indore", "Kochi", "Surat", "Nashik", "Dehradun", "Coimbatore", "Bhopal"]
PINCODES = ["110001", "400001", "560001", "411001", "500001", "600001", "700001", "201301", "122001", "302001",
            "160001", "226001", "380001", "452001", "682001", "395001", "422001", "248001", "641001", "462001"]

FIRST_NAMES = [
    "Priya", "Rahul", "Ananya", "Vikram", "Sneha", "Arjun", "Kavya", "Rohan", "Meera", "Aditya",
    "Pooja", "Karan", "Nisha", "Amit", "Divya", "Saurabh", "Riya", "Nikhil", "Anjali", "Varun",
    "Shruti", "Manish", "Tanvi", "Deepak", "Ishita", "Rajesh", "Simran", "Akash", "Neha", "Gaurav",
    "Sakshi", "Mohit", "Tanya", "Harsh", "Kritika", "Vishal", "Swati", "Pranav", "Megha", "Kunal",
    "Aarti", "Rohit", "Pallavi", "Siddharth", "Komal", "Abhishek", "Jyoti", "Vivek", "Shweta", "Tushar",
]
LAST_NAMES = [
    "Sharma", "Verma", "Gupta", "Singh", "Kumar", "Patel", "Jain", "Agarwal", "Mishra", "Yadav",
    "Reddy", "Nair", "Iyer", "Chopra", "Malhotra", "Kapoor", "Mehta", "Shah", "Bhat", "Rao",
]

BIOS = [
    "Friendly and outgoing person who loves meeting new people. Always up for a good conversation!",
    "Passionate about helping others. I believe in spreading positivity and making connections.",
    "Adventure seeker and travel enthusiast. Let's explore the city together!",
    "Calm and empathetic listener. I'm here to make your day better.",
    "Energetic and fun-loving. Whether it's movies, shopping, or just a walk — I'm in!",
    "Professional companion with 3+ years of experience. Reliable and punctual.",
    "Creative soul who loves art, music, and deep conversations.",
    "Fitness enthusiast and nature lover. Great company for outdoor activities.",
    "Bookworm and coffee addict. Perfect for intellectual conversations.",
    "Social butterfly who knows all the best spots in the city.",
    "Warm and caring individual. I enjoy making people feel comfortable and heard.",
    "Tech-savvy and always curious. Love discussing ideas and innovations.",
    "Foodie and explorer. I know the best restaurants and hidden gems in town.",
    "Patient and understanding. Great with elderly care and medical support.",
    "Outgoing personality with a knack for making any outing fun and memorable.",
]

HOBBIES_POOL = ["Reading", "Travel", "Cooking", "Photography", "Music", "Dancing", "Yoga", "Gaming",
                "Movies", "Hiking", "Painting", "Swimming", "Cycling", "Meditation", "Writing",
                "Gardening", "Chess", "Cricket", "Badminton", "Singing"]

REVIEWS = [
    "Great experience! Very professional and friendly.",
    "Had a wonderful time. Would definitely book again.",
    "Punctual and well-mannered. Highly recommended!",
    "Made me feel very comfortable. Excellent companion.",
    "Good conversation and great company. Thank you!",
    "Very helpful and caring. Perfect for the service I needed.",
    "Amazing personality. Time flew by!",
    "Professional and respectful throughout. 5 stars!",
    "Exactly what I was looking for. Will book again soon.",
    "Friendly, fun, and reliable. Couldn't ask for more.",
]


def random_name(i):
    first = FIRST_NAMES[i % len(FIRST_NAMES)]
    last = LAST_NAMES[i % len(LAST_NAMES)]
    return f"{first} {last}"


def random_hobbies():
    return random.sample(HOBBIES_POOL, random.randint(3, 7))


def random_availability():
    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    return [{"day": d, "enabled": random.random() > 0.3,
             "start": f"{random.randint(8, 11):02d}:00",
             "end": f"{random.randint(17, 21):02d}:00"} for d in days]


def random_services():
    count = random.randint(2, 5)
    selected = random.sample(SERVICES, count)
    return [{"service_key": s["key"], "custom_rate": s["default_rate"] + random.choice([-200, 0, 200, 500])} for s in selected]


# ══════════════════════════════════════════════════════════════════════════════
# MAIN
# ══════════════════════════════════════════════════════════════════════════════

async def seed():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db:
        result = await db.execute(text("SELECT COUNT(*) FROM users"))
        count = result.scalar()
        if count > 0:
            print(f"⚠️  Database already has {count} users. Skipping seed.")
            print("   To re-seed: drop and recreate the database first.")
            return

        print("🌱 Seeding database with ~1000 users...")

        # ── 1. Config tables ──────────────────────────────────────────────
        for s in SERVICES:
            db.add(ServiceCatalog(id=uid(), key=s["key"], name=s["name"], default_rate=s["default_rate"],
                                  description=s["description"], is_active=True, display_order=s["display_order"]))

        for d in DOC_TYPES:
            db.add(DocumentTypeConfig(id=uid(), key=d["key"], label=d["label"],
                                      allowed_file_types=d["allowed_file_types"],
                                      max_size_mb=d["max_size_mb"], is_required=d["is_required"],
                                      is_active=True, display_order=d["display_order"]))

        for p in PLANS:
            db.add(MembershipPlan(id=uid(), key=p["key"], name=p["name"], base_amount=p["base_amount"],
                                  original_amount=p["original_amount"], duration_days=p["duration_days"],
                                  description=p["description"], is_active=True, display_order=p["display_order"]))

        await db.flush()
        print("  ✓ Config: 10 services, 3 doc types, 3 plans")

        # ── 2. Users (1000) ───────────────────────────────────────────────
        # Distribution:
        #   0-399:   Clients with incomplete profiles (400)
        #   400-599: Clients with complete profiles (200)
        #   600-749: KoPartners — upgraded, no membership (150)
        #   750-849: KoPartners — membership paid, not activated (100)
        #   850-999: KoPartners — fully active (150)

        all_users = []

        for i in range(1000):
            user_id = uid()
            name = random_name(i)
            phone = f"90{10000000 + i}"
            email = f"user{i+1}@test.com"
            city_idx = i % len(CITIES)
            city = CITIES[city_idx]
            pincode = PINCODES[city_idx]
            bio = BIOS[i % len(BIOS)]
            birth_year = random.randint(1980, 2005)
            hobbies = random_hobbies()

            if i < 400:
                role = UserRole.client
                profile_completed = False
                p_name = name if random.random() > 0.3 else None
                p_city = city if random.random() > 0.5 else None
                p_bio = None
                p_photo = None
                p_pincode = None
                p_birth_year = None
            elif i < 600:
                role = UserRole.client
                profile_completed = True
                p_name = name
                p_city = city
                p_bio = bio
                p_photo = f"https://ui-avatars.com/api/?name={name.replace(' ', '+')}&size=200&background=random"
                p_pincode = pincode
                p_birth_year = birth_year
            else:
                role = UserRole.kopartner
                profile_completed = True
                p_name = name
                p_city = city
                p_bio = bio
                p_photo = f"https://ui-avatars.com/api/?name={name.replace(' ', '+')}&size=200&background=random"
                p_pincode = pincode
                p_birth_year = birth_year

            terms_accepted = NOW - timedelta(days=random.randint(1, 90)) if random.random() > 0.15 else None

            user = User(
                id=user_id, phone=phone, email=email,
                hashed_password=DEFAULT_PASSWORD, role=role,
                is_active=True, is_deleted=False,
                is_email_verified=random.random() > 0.4,
                is_phone_verified=random.random() > 0.25,
                terms_accepted_at=terms_accepted,
                last_login=NOW - timedelta(hours=random.randint(1, 2000)),
            )
            db.add(user)

            profile = Profile(
                id=uid(), user_id=user_id,
                name=p_name, city=p_city, pincode=p_pincode,
                birth_year=p_birth_year, profile_photo=p_photo, bio=p_bio,
                hobbies=hobbies if profile_completed else [],
                availability=random_availability() if role == UserRole.kopartner else None,
                profile_completed=profile_completed,
            )
            db.add(profile)

            all_users.append({"id": user_id, "name": name, "phone": phone, "role": role, "index": i})

            # KoPartner profiles (users 600-999)
            if i >= 600:
                services = random_services()
                if i < 750:
                    membership_paid = False
                    profile_activated = False
                    rating = Decimal("0.00")
                    total_reviews = 0
                elif i < 850:
                    membership_paid = True
                    profile_activated = False
                    rating = Decimal("0.00")
                    total_reviews = 0
                else:
                    membership_paid = True
                    profile_activated = True
                    rating = Decimal(str(round(random.uniform(3.0, 5.0), 2)))
                    total_reviews = random.randint(3, 80)

                kp = KoPartnerProfile(
                    id=uid(), user_id=user_id, services=services,
                    upi_id=f"{name.split()[0].lower()}{i}@upi",
                    profile_activated=profile_activated, membership_paid=membership_paid,
                    is_online=random.random() > 0.5 if profile_activated else False,
                    rating=rating, total_reviews=total_reviews,
                )
                db.add(kp)

        await db.flush()
        print("  ✓ 1000 users (400 incomplete clients, 200 complete clients, 150 KP no-pay, 100 KP paid, 150 KP active)")

        # ── 3. Transactions + Memberships (users 750-999 = 250 users) ─────
        membership_users = [u for u in all_users if u["index"] >= 750]
        membership_txns = []
        for u in membership_users:
            txn_id = uid()
            plan = random.choice(PLANS)
            amount = Decimal(str(plan["base_amount"]))
            starts_at = NOW - timedelta(days=random.randint(5, 350))
            expires_at = starts_at + timedelta(days=plan["duration_days"]) if plan["duration_days"] else None

            txn = Transaction(
                id=txn_id, user_id=u["id"], type=TransactionType.membership,
                amount=amount, status=TransactionStatus.success,
                provider="cashfree", provider_order_id=f"ord_m_{uid()[:8]}",
                reference_id=plan["key"],
                completed_at=starts_at, expires_at=starts_at + timedelta(hours=24),
            )
            db.add(txn)
            membership_txns.append({"txn_id": txn_id, "user_id": u["id"], "plan": plan, "starts_at": starts_at, "expires_at": expires_at})

        await db.flush()

        for mt in membership_txns:
            db.add(Membership(
                id=uid(), user_id=mt["user_id"], plan_key=mt["plan"]["key"],
                transaction_id=mt["txn_id"], starts_at=mt["starts_at"],
                expires_at=mt["expires_at"], is_active=True,
            ))

        await db.flush()
        print(f"  ✓ {len(membership_users)} memberships + transactions")

        # ── 4. Bookings (500) ─────────────────────────────────────────────
        active_kps = [u for u in all_users if u["index"] >= 850]
        clients = [u for u in all_users if u["index"] < 600]

        booking_txns = []
        for _ in range(500):
            client = random.choice(clients)
            kp = random.choice(active_kps)
            status = random.choices(
                [BookingStatus.pending, BookingStatus.accepted, BookingStatus.completed, BookingStatus.rejected, BookingStatus.cancelled],
                weights=[15, 20, 35, 15, 15]
            )[0]
            created = NOW - timedelta(days=random.randint(1, 120))
            services_booked = random.sample(SERVICES, random.randint(1, 3))
            selected = [{"service_key": s["key"]} for s in services_booked]
            amount = sum(s["default_rate"] for s in services_booked)

            booking_id = uid()
            booking = Booking(
                id=booking_id, client_id=client["id"], kopartner_id=kp["id"],
                status=status, selected_services=selected,
                preferred_date=(created + timedelta(days=random.randint(1, 14))).strftime("%Y-%m-%d"),
                preferred_time=f"{random.randint(9, 19):02d}:00",
                notes=random.choice(["Looking forward!", "Please be on time", "First time booking", None, None]),
                rejection_reason="Not available at this time" if status == BookingStatus.rejected else None,
                rating=random.randint(3, 5) if status == BookingStatus.completed else None,
                review=random.choice(REVIEWS) if status == BookingStatus.completed else None,
                reviewed_at=created + timedelta(days=random.randint(1, 7)) if status == BookingStatus.completed else None,
                accepted_at=created + timedelta(hours=random.randint(1, 36)) if status in [BookingStatus.accepted, BookingStatus.completed] else None,
                completed_at=created + timedelta(days=random.randint(1, 10)) if status == BookingStatus.completed else None,
                expires_at=created + timedelta(hours=48),
            )
            db.add(booking)

            txn_status = TransactionStatus.success if status != BookingStatus.cancelled else TransactionStatus.failed
            booking_txns.append({
                "user_id": client["id"], "amount": amount, "txn_status": txn_status,
                "booking_id": booking_id, "created": created,
            })

        await db.flush()

        for bt in booking_txns:
            db.add(Transaction(
                id=uid(), user_id=bt["user_id"], type=TransactionType.booking,
                amount=Decimal(str(bt["amount"])), status=bt["txn_status"],
                provider="cashfree", provider_order_id=f"ord_b_{uid()[:8]}",
                reference_id=bt["booking_id"],
                completed_at=bt["created"] if bt["txn_status"] == TransactionStatus.success else None,
                expires_at=bt["created"] + timedelta(hours=24),
            ))

        await db.flush()
        print("  ✓ 500 bookings + 500 transactions")

        # ── 5. Notifications (~2000) ──────────────────────────────────────
        notif_types = list(NotificationType)
        notif_count = 0
        for u in all_users[:700]:
            count = random.randint(2, 4)
            for _ in range(count):
                ntype = random.choice(notif_types)
                db.add(Notification(
                    id=uid(), user_id=u["id"],
                    title=f"{ntype.value.replace('_', ' ').title()}",
                    body=f"Notification for {u['name']}",
                    type=ntype, is_read=random.random() > 0.4,
                    link="/bookings" if "booking" in ntype.value else "/dashboard",
                    created_at=NOW - timedelta(hours=random.randint(1, 2000)),
                ))
                notif_count += 1

        await db.flush()
        print(f"  ✓ {notif_count} notifications")

        # ── 6. Scheduler Logs ─────────────────────────────────────────────
        tasks = ["stale_booking_cleanup", "payment_expiry_cleanup", "membership_expiry_check", "membership_expiry_reminder"]
        for task in tasks:
            for day_offset in range(7):
                started = NOW - timedelta(days=day_offset, hours=2)
                db.add(SchedulerLog(
                    id=uid(), task_name=task, status=TaskStatus.success,
                    started_at=started, completed_at=started + timedelta(seconds=random.randint(1, 30)),
                    duration_ms=random.randint(500, 15000),
                    records_processed=random.randint(0, 10),
                ))

        await db.flush()
        print("  ✓ 28 scheduler logs")

        # ── COMMIT ────────────────────────────────────────────────────────
        await db.commit()

        print("\n" + "═" * 50)
        print("  ✅ SEED COMPLETE!")
        print("═" * 50)
        print(f"\n  Password for ALL users: Test@1234")
        print(f"\n  Sample logins (phone + Test@1234):")
        print(f"    Client (incomplete):    9010000000")
        print(f"    Client (complete):      9010000400")
        print(f"    KoPartner (no pay):     9010000600")
        print(f"    KoPartner (paid):       9010000750")
        print(f"    KoPartner (active):     9010000850")
        print(f"\n  Totals:")
        print(f"    Users: 1000 | Bookings: 500 | Transactions: 750")
        print(f"    Notifications: {notif_count} | Memberships: {len(membership_users)}")
        print("═" * 50 + "\n")


if __name__ == "__main__":
    asyncio.run(seed())
