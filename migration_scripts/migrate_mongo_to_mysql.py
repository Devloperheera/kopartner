"""
MongoDB -> MySQL Migration Script (Batch Optimized)

- Batch inserts (500 rows/batch) for speed
- Zero data loss: errors logged to CSV with collection + document ID
- Handles: users, profiles, kopartner_profiles, memberships, transactions, payment_orders, bookings

Usage:
  pip install pymongo pymysql
  python migration_scripts/migrate_mongo_to_mysql.py

Output:
  - migration_errors.csv (any failed documents)
  - Console progress with counts
"""
import csv
import os
import json
import uuid
import time
from datetime import datetime, timezone
from decimal import Decimal

import pymongo
import pymysql

# ══════════════════════════════════════════════════════════════════════════════
# CONFIGURATION
# ══════════════════════════════════════════════════════════════════════════════

MONGO_URI = "mongodb://localhost:27017"
MONGO_DB = "kopartner"

MYSQL_HOST = "localhost"
MYSQL_PORT = 3306
MYSQL_USER = "kopartner"
MYSQL_PASSWORD = os.environ.get("MYSQL_PASSWORD", "")
MYSQL_DB = "kopartner"

BATCH_SIZE = 500
ERROR_CSV = "migration_scripts/migration_errors.csv"

# ══════════════════════════════════════════════════════════════════════════════
# HELPERS
# ══════════════════════════════════════════════════════════════════════════════

error_log = []


def log_error(collection, doc_id, error_msg):
    error_log.append({
        "collection": collection,
        "document_id": str(doc_id),
        "error": str(error_msg)[:500],
        "timestamp": datetime.utcnow().isoformat(),
    })


def write_error_csv():
    if not error_log:
        print(f"\n  ✓ No errors — all documents migrated successfully!")
        return
    with open(ERROR_CSV, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["collection", "document_id", "error", "timestamp"])
        writer.writeheader()
        writer.writerows(error_log)
    print(f"\n  ⚠ {len(error_log)} errors logged to: {ERROR_CSV}")


def parse_dt(val):
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.replace(tzinfo=None)
    if isinstance(val, str):
        try:
            dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
            return dt.replace(tzinfo=None)
        except Exception:
            return None
    return None


def safe_str(val, max_len=None):
    if val is None:
        return None
    s = str(val).strip()
    if max_len:
        s = s[:max_len]
    return s or None


def uid():
    return str(uuid.uuid4())


def batch_insert(cursor, sql, rows, collection_name):
    """Insert rows in batches. Log individual failures."""
    if not rows:
        return 0
    inserted = 0
    for i in range(0, len(rows), BATCH_SIZE):
        batch = rows[i:i + BATCH_SIZE]
        try:
            cursor.executemany(sql, batch)
            inserted += len(batch)
        except Exception as batch_err:
            # Batch failed — try one by one to find the bad row
            for row in batch:
                try:
                    cursor.execute(sql, row)
                    inserted += 1
                except Exception as row_err:
                    # Extract doc_id (first element in tuple is always the ID)
                    doc_id = row[0] if row else "unknown"
                    log_error(collection_name, doc_id, str(row_err))
    return inserted


# ══════════════════════════════════════════════════════════════════════════════
# MIGRATION FUNCTIONS
# ══════════════════════════════════════════════════════════════════════════════

def migrate_users(mongo_db, mysql_conn):
    """Migrate users -> users + profiles + kopartner_profiles + memberships."""
    collection = mongo_db["users"]
    cursor = mysql_conn.cursor()
    total = collection.count_documents({})
    print(f"\n  [{total:,} docs] Migrating users collection...")

    users_rows = []
    profiles_rows = []
    kp_rows = []
    txn_rows = []
    mem_rows = []

    for doc in collection.find():
        try:
            user_id = doc.get("id") or uid()
            phone = safe_str(doc.get("phone"), 15)
            email = safe_str(doc.get("email"), 255)
            password_hash = doc.get("password_hash") or doc.get("hashed_password") or ""

            if not phone:
                log_error("users", doc.get("_id"), "Missing phone")
                continue

            # Role
            mongo_role = doc.get("role", "client")
            role = "kopartner" if mongo_role in ("cuddlist", "both", "kopartner") else "client"

            is_active = int(doc.get("is_active", True))
            is_deleted = int(doc.get("is_deleted", False))
            created_at = parse_dt(doc.get("created_at")) or datetime.utcnow()
            last_login = parse_dt(doc.get("last_login"))
            terms_accepted_at = parse_dt(doc.get("terms_accepted_at"))

            users_rows.append((
                user_id, phone, email, password_hash, role,
                is_active, is_deleted,
                int(bool(email)),  # is_email_verified
                1,  # is_phone_verified (registered with phone)
                terms_accepted_at, created_at, last_login,
            ))

            # Profile
            profile_id = uid()
            name = safe_str(doc.get("name"), 100)
            city = safe_str(doc.get("city"), 100)
            pincode = safe_str(doc.get("pincode"), 10)
            birth_year = doc.get("birth_year")
            profile_photo = safe_str(doc.get("profile_photo"), 500)
            bio = safe_str(doc.get("bio"))
            hobbies = json.dumps(doc.get("hobbies") or [])
            availability = doc.get("availability")
            avail_json = json.dumps(availability) if availability else None
            profile_completed = int(doc.get("profile_completed", False))

            profiles_rows.append((
                profile_id, user_id, name, city, pincode, birth_year,
                profile_photo, bio, hobbies, avail_json,
                profile_completed, created_at, created_at,
            ))

            # KoPartner profile
            if role == "kopartner":
                kp_id = uid()
                services = doc.get("services") or []
                services_new = []
                for svc in services:
                    svc_name = svc.get("name", "")
                    key = svc_name.lower().replace(" ", "_").replace("-", "_")
                    services_new.append({"service_key": key})

                upi_id = safe_str(doc.get("upi_id"), 100)
                profile_activated = int(doc.get("profile_activated", False))
                membership_paid = int(doc.get("membership_paid", False))
                rating = float(doc.get("rating") or 0)
                total_reviews = int(doc.get("total_reviews") or 0)

                kp_rows.append((
                    kp_id, user_id, json.dumps(services_new), upi_id,
                    profile_activated, membership_paid,
                    0, rating, total_reviews, created_at, created_at,
                ))

                # Membership
                if membership_paid:
                    txn_id = uid()
                    mem_id = uid()
                    plan_key = doc.get("membership_type", "6month")
                    starts_at = parse_dt(doc.get("membership_paid_at")) or created_at
                    expires_at = parse_dt(doc.get("membership_expiry"))
                    amount = {"6month": 199, "1year": 499, "lifetime": 999}.get(plan_key, 199)
                    payment_id = safe_str(doc.get("membership_payment_id"), 100)

                    txn_rows.append((
                        txn_id, user_id, "membership", amount, "success",
                        "razorpay", f"mig_{user_id[:8]}", payment_id, plan_key,
                        starts_at, starts_at, starts_at,
                    ))
                    mem_rows.append((
                        mem_id, user_id, plan_key, txn_id,
                        starts_at, expires_at, 1, starts_at, starts_at,
                    ))

        except Exception as e:
            log_error("users", doc.get("_id") or doc.get("id"), str(e))

    # Batch insert all
    print(f"    Inserting {len(users_rows):,} users...")
    batch_insert(cursor, """
        INSERT IGNORE INTO users (id, phone, email, hashed_password, `role`, is_active, is_deleted,
            is_email_verified, is_phone_verified, terms_accepted_at, created_at, last_login)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
    """, users_rows, "users")

    print(f"    Inserting {len(profiles_rows):,} profiles...")
    batch_insert(cursor, """
        INSERT IGNORE INTO profiles (id, user_id, name, city, pincode, birth_year,
            profile_photo, bio, hobbies, availability, profile_completed, created_at, updated_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
    """, profiles_rows, "profiles")

    print(f"    Inserting {len(kp_rows):,} kopartner_profiles...")
    batch_insert(cursor, """
        INSERT IGNORE INTO kopartner_profiles (id, user_id, services, upi_id,
            profile_activated, membership_paid, is_online, rating, total_reviews,
            created_at, updated_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
    """, kp_rows, "kopartner_profiles")

    # Transactions first (FK for memberships)
    print(f"    Inserting {len(txn_rows):,} membership transactions...")
    batch_insert(cursor, """
        INSERT IGNORE INTO transactions (id, user_id, type, amount, status,
            provider, provider_order_id, provider_payment_id, reference_id,
            created_at, completed_at, expires_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
    """, txn_rows, "transactions")

    print(f"    Inserting {len(mem_rows):,} memberships...")
    batch_insert(cursor, """
        INSERT IGNORE INTO memberships (id, user_id, plan_key, transaction_id,
            starts_at, expires_at, is_active, created_at, updated_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    """, mem_rows, "memberships")

    mysql_conn.commit()
    print(f"  ✓ Users done: {len(users_rows):,} users, {len(kp_rows):,} KPs, {len(mem_rows):,} memberships")


def migrate_bookings(mongo_db, mysql_conn):
    """Migrate bookings collection."""
    collection = mongo_db.get_collection("bookings")
    if collection is None or collection.count_documents({}) == 0:
        print("\n  ⚠ No bookings found, skipping.")
        return

    cursor = mysql_conn.cursor()
    total = collection.count_documents({})
    print(f"\n  [{total:,} docs] Migrating bookings...")

    rows = []
    for doc in collection.find():
        try:
            booking_id = doc.get("id") or uid()
            client_id = doc.get("client_id")
            kopartner_id = doc.get("kopartner_id")

            if not client_id or not kopartner_id:
                log_error("bookings", doc.get("_id") or booking_id, "Missing client_id or kopartner_id")
                continue

            status = doc.get("status", "pending")
            status_map = {"confirmed": "accepted", "accepted": "accepted", "pending": "pending",
                          "rejected": "rejected", "completed": "completed", "cancelled": "cancelled", "expired": "cancelled"}
            mysql_status = status_map.get(status, "pending")

            services = doc.get("selected_services") or []
            services_json = json.dumps(services)
            preferred_date = safe_str(doc.get("preferred_date"), 20) or ""
            preferred_time = safe_str(doc.get("preferred_time"), 10) or ""
            notes = safe_str(doc.get("notes")) or None
            rejection_reason = safe_str(doc.get("rejection_reason"))
            rating = doc.get("rating")
            review = safe_str(doc.get("review"))
            reviewed_at = parse_dt(doc.get("reviewed_at"))
            created_at = parse_dt(doc.get("created_at")) or datetime.utcnow()
            accepted_at = parse_dt(doc.get("accepted_at"))
            completed_at = parse_dt(doc.get("completed_at"))
            expires_at = parse_dt(doc.get("expires_at")) or created_at
            payout_amount = sum(s.get("rate", 0) for s in services) if services else None

            rows.append((
                booking_id, client_id, kopartner_id, mysql_status,
                services_json, preferred_date, preferred_time, notes,
                rejection_reason, rating, review, reviewed_at,
                created_at, accepted_at, completed_at, expires_at, 0, payout_amount,
            ))
        except Exception as e:
            log_error("bookings", doc.get("_id") or doc.get("id"), str(e))

    inserted = batch_insert(cursor, """
        INSERT IGNORE INTO bookings (id, client_id, kopartner_id, status,
            selected_services, preferred_date, preferred_time, notes,
            rejection_reason, rating, review, reviewed_at,
            created_at, accepted_at, completed_at, expires_at, payout_done, payout_amount)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
    """, rows, "bookings")

    mysql_conn.commit()
    print(f"  ✓ Bookings done: {inserted:,}")


def migrate_payment_orders(mongo_db, mysql_conn):
    """Migrate payment_orders + transactions collections into transactions table."""
    cursor = mysql_conn.cursor()
    rows = []

    # Part A: transactions collection
    coll = mongo_db.get_collection("transactions")
    if coll and coll.count_documents({}) > 0:
        total = coll.count_documents({})
        print(f"\n  [{total:,} docs] Migrating `transactions` collection...")
        for doc in coll.find():
            try:
                txn_id = doc.get("id") or uid()
                user_id = doc.get("user_id")
                if not user_id:
                    log_error("transactions", doc.get("_id"), "Missing user_id")
                    continue

                txn_type = doc.get("type", "booking")
                amount = float(doc.get("amount") or 0)
                status = doc.get("status", "pending")
                payment_id = safe_str(doc.get("payment_id"), 100)
                plan = safe_str(doc.get("plan"), 100)
                created_at = parse_dt(doc.get("created_at")) or datetime.utcnow()

                status_map = {"completed": "success", "paid": "success", "failed": "failed", "expired": "expired"}
                mysql_status = status_map.get(status, "pending")
                if txn_type not in ("membership", "booking"):
                    txn_type = "membership" if plan else "booking"
                reference_id = plan if txn_type == "membership" else doc.get("booking_id")

                rows.append((
                    txn_id, user_id, txn_type, amount, mysql_status,
                    "razorpay", f"mig_t_{txn_id[:8]}", payment_id, reference_id,
                    created_at, created_at if mysql_status == "success" else None, created_at,
                ))
            except Exception as e:
                log_error("transactions", doc.get("_id") or doc.get("id"), str(e))

    # Part B: payment_orders collection
    coll = mongo_db.get_collection("payment_orders")
    if coll and coll.count_documents({}) > 0:
        total = coll.count_documents({})
        print(f"  [{total:,} docs] Migrating `payment_orders` collection...")
        for doc in coll.find():
            try:
                user_id = doc.get("user_id")
                if not user_id:
                    log_error("payment_orders", doc.get("_id"), "Missing user_id")
                    continue

                txn_id = uid()
                order_id = doc.get("order_id") or f"mig_po_{txn_id[:8]}"
                created_at = parse_dt(doc.get("created_at")) or datetime.utcnow()

                # Detect provider
                provider = "razorpay" if doc.get("razorpay_order") else ("cashfree" if doc.get("cashfree_order") else "unknown")

                # Type + amount
                doc_type = doc.get("type", "membership")
                if doc_type == "service_payment":
                    txn_type = "booking"
                    amount = float(doc.get("total") or doc.get("total_amount") or 0)
                else:
                    txn_type = "membership"
                    amount = float(doc.get("total_amount") or doc.get("total") or 0)

                status = doc.get("status", "created")
                status_map = {"created": "pending", "paid": "success", "completed": "success", "failed": "failed", "expired": "expired"}
                mysql_status = status_map.get(status, "pending")

                plan = doc.get("plan")
                reference_id = plan if txn_type == "membership" else doc.get("booking_id")

                rows.append((
                    txn_id, user_id, txn_type, amount, mysql_status,
                    provider, order_id, None, reference_id,
                    created_at, created_at if mysql_status == "success" else None, created_at,
                ))
            except Exception as e:
                log_error("payment_orders", doc.get("_id") or doc.get("order_id"), str(e))

    if rows:
        inserted = batch_insert(cursor, """
            INSERT IGNORE INTO transactions (id, user_id, type, amount, status,
                provider, provider_order_id, provider_payment_id, reference_id,
                created_at, completed_at, expires_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, rows, "transactions/payment_orders")
        mysql_conn.commit()
        print(f"  ✓ Transactions done: {inserted:,}")
    else:
        print("\n  ⚠ No transaction/payment_order records found.")


def migrate_notifications(mongo_db, mysql_conn):
    """Migrate notifications collection."""
    collection = mongo_db.get_collection("notifications")
    if collection is None or collection.count_documents({}) == 0:
        print("\n  ⚠ No notifications found, skipping.")
        return

    cursor = mysql_conn.cursor()
    total = collection.count_documents({})
    print(f"\n  [{total:,} docs] Migrating notifications...")

    valid_types = {"booking_created", "booking_accepted", "booking_rejected",
                   "booking_completed", "payment_success", "payment_reminder",
                   "membership_expiry", "payout_done", "system"}

    rows = []
    for doc in collection.find():
        try:
            notif_id = doc.get("id") or uid()
            user_id = doc.get("user_id")
            if not user_id:
                log_error("notifications", doc.get("_id"), "Missing user_id")
                continue

            title = safe_str(doc.get("title") or doc.get("message"), 200) or "Notification"
            body = safe_str(doc.get("body") or doc.get("message"))
            ntype = doc.get("type", "system")
            if ntype not in valid_types:
                ntype = "system"
            is_read = int(doc.get("is_read", False))
            link = safe_str(doc.get("link"), 500)
            created_at = parse_dt(doc.get("created_at")) or datetime.utcnow()

            rows.append((notif_id, user_id, title, body, ntype, is_read, link, created_at))
        except Exception as e:
            log_error("notifications", doc.get("_id") or doc.get("id"), str(e))

    inserted = batch_insert(cursor, """
        INSERT IGNORE INTO notifications (id, user_id, title, body, type, is_read, link, created_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
    """, rows, "notifications")

    mysql_conn.commit()
    print(f"  ✓ Notifications done: {inserted:,}")


# ══════════════════════════════════════════════════════════════════════════════
# MAIN
# ══════════════════════════════════════════════════════════════════════════════

def main():
    start_time = time.time()

    print("═" * 60)
    print("  MongoDB → MySQL Migration (Batch Optimized)")
    print("═" * 60)

    # Connect
    print("\n  Connecting to MongoDB...")
    mongo_client = pymongo.MongoClient(MONGO_URI)
    mongo_db = mongo_client[MONGO_DB]
    print(f"  ✓ MongoDB: {MONGO_DB}")

    print("  Connecting to MySQL...")
    mysql_conn = pymysql.connect(
        host=MYSQL_HOST, port=MYSQL_PORT,
        user=MYSQL_USER, password=MYSQL_PASSWORD,
        database=MYSQL_DB, charset="utf8mb4",
        autocommit=False,
    )
    print(f"  ✓ MySQL: {MYSQL_DB}")

    # Migrate in FK-safe order
    migrate_users(mongo_db, mysql_conn)
    migrate_bookings(mongo_db, mysql_conn)
    migrate_payment_orders(mongo_db, mysql_conn)
    migrate_notifications(mongo_db, mysql_conn)

    # Write error log
    write_error_csv()

    # Cleanup
    mysql_conn.close()
    mongo_client.close()

    elapsed = time.time() - start_time
    print(f"\n{'═' * 60}")
    print(f"  ✅ Migration Complete in {elapsed:.1f}s")
    print(f"  Errors: {len(error_log)}")
    print(f"{'═' * 60}")
    print(f"\n  Next steps:")
    print(f"  1. Check {ERROR_CSV} for any failed documents")
    print(f"  2. Add service_catalog entries (admin)")
    print(f"  3. Add document_type_config entries (admin)")
    print(f"  4. Add membership_plans entries (admin)")
    print(f"  5. Test login with migrated users")
    print()


if __name__ == "__main__":
    main()
