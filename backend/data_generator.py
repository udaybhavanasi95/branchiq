from datetime import datetime, timedelta
import numpy as np
from database import db_session, init_db

BRANCH_CATALOG = [
    {
        "code": "CR-101",
        "name": "Midtown Flagship Center",
        "region": "Northeast",
        "city": "New York",
        "tier": "Flagship",
        "total_counters": 14,
        "active_counters": 8,
        "active_staff": 9,
        "recommended_staff": 13,
        "waiting_tokens": 12,
        "today_visits": 68,
        "avg_wait_minutes": 18.4,
        "avg_service_minutes": 9.2,
        "utilization_pct": 93.0,
        "status": "Overloaded",
        "base_traffic": 42,
    },
    {
        "code": "CR-102",
        "name": "Downtown Financial Hub",
        "region": "Northeast",
        "city": "Boston",
        "tier": "Flagship",
        "total_counters": 12,
        "active_counters": 7,
        "active_staff": 8,
        "recommended_staff": 12,
        "waiting_tokens": 10,
        "today_visits": 58,
        "avg_wait_minutes": 16.2,
        "avg_service_minutes": 8.9,
        "utilization_pct": 90.0,
        "status": "Overloaded",
        "base_traffic": 38,
    },
    {
        "code": "CR-103",
        "name": "Tech Corridor Counter",
        "region": "West",
        "city": "San Jose",
        "tier": "Urban",
        "total_counters": 10,
        "active_counters": 7,
        "active_staff": 8,
        "recommended_staff": 10,
        "waiting_tokens": 7,
        "today_visits": 46,
        "avg_wait_minutes": 10.6,
        "avg_service_minutes": 7.6,
        "utilization_pct": 80.0,
        "status": "Busy",
        "base_traffic": 28,
    },
    {
        "code": "CR-104",
        "name": "Harborview Wealth Center",
        "region": "West",
        "city": "Seattle",
        "tier": "Commercial",
        "total_counters": 8,
        "active_counters": 6,
        "active_staff": 8,
        "recommended_staff": 8,
        "waiting_tokens": 4,
        "today_visits": 32,
        "avg_wait_minutes": 5.4,
        "avg_service_minutes": 10.4,
        "utilization_pct": 63.0,
        "status": "Optimal",
        "base_traffic": 19,
    },
    {
        "code": "CR-105",
        "name": "Oakridge Suburban Counter",
        "region": "South",
        "city": "Austin",
        "tier": "Suburban",
        "total_counters": 8,
        "active_counters": 6,
        "active_staff": 7,
        "recommended_staff": 7,
        "waiting_tokens": 3,
        "today_visits": 28,
        "avg_wait_minutes": 5.9,
        "avg_service_minutes": 7.1,
        "utilization_pct": 61.0,
        "status": "Optimal",
        "base_traffic": 20,
    },
]

SERVICE_TYPES = [
    "Cash Deposit & Withdrawal",
    "Account & KYC Services",
    "Loan & Mortgage Advisory",
    "Wealth & Investment Desk",
    "Card & Digital Support",
]

VISIT_CHANNELS = ["Walk-in", "Walk-in", "Digital Kiosk", "Appointment"]

CUSTOMER_NAMES = [
    "Elena Vance", "Marcus Sterling", "Priya Nair", "David Chen",
    "Sophia Alvarez", "Liam O'Connor", "Amara Okafor", "Noah Takahashi",
    "Hannah Lindqvist", "Carlos Mendez", "Aisha Patel", "Ethan Brooks",
    "Chloe Laurent", "Omar Farooq", "Grace Kim", "Benjamin Ross",
    "Maya Lin", "Lucas Bernard", "Zara Hassan", "Daniel Foster",
]

STAFF_NAMES = [
    "Rachel Green", "Victor Reyes", "Nadia Kapoor", "Samuel Wright",
    "Claire Bennett", "Jason Park", "Monica Silva", "Arthur Pendelton",
    "Tiffany Cho", "Owen Mercer", "Brianna Scott", "Julian Cruz",
    "Stephanie Hayes", "Devon Brooks", "Lydia Vance", "Trevor Mills",
]

STAFF_ROLES = [
    "Senior Teller",
    "Teller",
    "Teller",
    "Loan & Account Specialist",
    "Relationship Manager",
    "Digital Kiosk Advisor",
]

FEEDBACK_TEMPLATES = [
    (5, "Positive", 0.92, "Staff Courtesy", "The relationship manager resolved my wire transfer quickly and explained every fee clearly."),
    (5, "Positive", 0.88, "Counter Speed", "Checked in via the digital kiosk and was called to Counter 3 within four minutes."),
    (4, "Positive", 0.71, "Digital Kiosk", "Self-service check-in worked smoothly, though peak lunch hours felt slightly busy."),
    (4, "Positive", 0.65, "Loan Processing", "Mortgage pre-approval advisor was very knowledgeable and thorough."),
    (3, "Neutral", 0.05, "Wait Time", "Service quality was polite, but waiting 12 minutes during midday slowed my errand."),
    (3, "Neutral", -0.08, "Counter Speed", "Only half the teller windows were open at 11:30 AM despite a steady line."),
    (2, "Negative", -0.62, "Wait Time", "Waited over 20 minutes for a routine cashier's check while three counters sat empty."),
    (1, "Negative", -0.89, "Wait Time", "Severe queue bottleneck at lunchtime. Needs more active tellers during peak hours."),
    (2, "Negative", -0.55, "Loan Processing", "Had to wait too long for a loan officer because only one specialist was scheduled."),
    (5, "Positive", 0.90, "Staff Courtesy", "Outstanding attention from the senior teller; helped set up my business deposit fast."),
]


def seed_database(force: bool = False) -> None:
    init_db()
    rng = np.random.default_rng(42)

    with db_session() as conn:
        existing = conn.execute("SELECT COUNT(*) FROM branches").fetchone()[0]
        if existing > 0 and not force:
            return

        if force:
            conn.executescript(
                """
                DELETE FROM ai_recommendations;
                DELETE FROM appointments;
                DELETE FROM customer_feedback;
                DELETE FROM staff_allocations;
                DELETE FROM staff_availability;
                DELETE FROM queue_tokens;
                DELETE FROM customer_visits;
                DELETE FROM traffic_history;
                DELETE FROM branches;
                DELETE FROM sqlite_sequence;
                """
            )

        branch_ids = []
        for b in BRANCH_CATALOG:
            cur = conn.execute(
                """
                INSERT INTO branches (
                    code, name, region, city, tier, total_counters, active_counters,
                    active_staff, recommended_staff, current_queue, today_customers,
                    avg_wait_minutes, avg_service_minutes, utilization_pct,
                    satisfaction_score, status, is_simulated
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
                """,
                (
                    b["code"], b["name"], b["region"], b["city"], b["tier"],
                    b["total_counters"], b["active_counters"], b["active_staff"],
                    b["recommended_staff"], b["waiting_tokens"], b["today_visits"],
                    b["avg_wait_minutes"], b["avg_service_minutes"], b["utilization_pct"],
                    4.0, b["status"],
                ),
            )
            branch_ids.append((cur.lastrowid, b))

        # 1. Generate 30 days of hourly traffic history (9 AM - 5 PM)
        now = datetime.now().replace(minute=0, second=0, microsecond=0)
        start_day = (now - timedelta(days=29)).replace(hour=9)
        hour_curve = {9: 0.72, 10: 1.05, 11: 1.18, 12: 1.32, 13: 1.28, 14: 1.02, 15: 1.14, 16: 0.96, 17: 0.70}
        dow_curve = {0: 1.14, 1: 0.96, 2: 0.98, 3: 1.02, 4: 1.22, 5: 0.68, 6: 0.35}

        history_rows = []
        for day_offset in range(30):
            current_date = start_day + timedelta(days=day_offset)
            dow = current_date.weekday()
            is_weekend = 1 if dow >= 5 else 0
            is_payday = 1 if current_date.day in (1, 15, 30) else 0
            date_str = current_date.strftime("%Y-%m-%d")

            for branch_id, b in branch_ids:
                base = b["base_traffic"]
                for hour in range(9, 18):
                    ts = current_date.replace(hour=hour).isoformat()
                    mult = hour_curve[hour] * dow_curve[dow] * (1.18 if is_payday else 1.0)
                    arrivals = max(3, int(round(base * mult + rng.normal(0, 3.0))))
                    staff_on_duty = max(3, b["active_staff"] + (1 if hour in (11, 12, 13) else 0) - (2 if is_weekend else 0))
                    load_ratio = arrivals / max(1, staff_on_duty * 3.1)
                    wait_mins = round(max(2.0, 4.2 * (load_ratio ** 1.65) + rng.normal(0, 0.85)), 1)
                    history_rows.append(
                        (branch_id, ts, date_str, hour, dow, is_weekend, is_payday, arrivals, wait_mins, staff_on_duty)
                    )

        conn.executemany(
            """
            INSERT INTO traffic_history (
                branch_id, timestamp, date_str, hour, day_of_week, is_weekend,
                is_payday, customer_arrivals, wait_minutes, staff_on_duty
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            history_rows,
        )

        # 2. Generate customer_visits for today matching exact branches.today_customers
        visit_rows = []
        base_visit_time = datetime.now().replace(hour=9, minute=10, second=0, microsecond=0)
        for branch_id, b in branch_ids:
            for idx in range(b["today_visits"]):
                visit_dt = base_visit_time + timedelta(minutes=int((idx / max(1, b["today_visits"])) * 320))
                wait_m = round(max(1.5, float(b["avg_wait_minutes"] + rng.normal(0, 2.2))), 1)
                srv_m = round(max(3.0, float(b["avg_service_minutes"] + rng.normal(0, 1.8))), 1)
                visit_rows.append(
                    (
                        branch_id,
                        CUSTOMER_NAMES[(branch_id * 5 + idx) % len(CUSTOMER_NAMES)],
                        SERVICE_TYPES[(branch_id + idx) % len(SERVICE_TYPES)],
                        VISIT_CHANNELS[idx % len(VISIT_CHANNELS)],
                        wait_m,
                        srv_m,
                        visit_dt.isoformat(),
                    )
                )

        conn.executemany(
            """
            INSERT INTO customer_visits (
                branch_id, customer_name, service_type, visit_channel,
                wait_minutes, service_duration_minutes, visited_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            visit_rows,
        )

        # 3. Generate queue_tokens matching exact branches.current_queue (Waiting count)
        token_rows = []
        token_seq = 100
        for branch_id, b in branch_ids:
            # Waiting tokens (exact match to b["waiting_tokens"])
            for idx in range(b["waiting_tokens"]):
                token_seq += 1
                priority = "Priority" if idx % 4 == 0 else ("Senior" if idx % 6 == 0 else "Standard")
                wait_mins = max(2, int(round(b["avg_wait_minutes"] + rng.integers(-3, 6))))
                est_service = int(max(4, round(b["avg_service_minutes"] + rng.integers(-2, 3))))
                token_rows.append(
                    (
                        f"{b['code'].split('-')[1]}-{token_seq}",
                        branch_id,
                        CUSTOMER_NAMES[(branch_id * 3 + idx) % len(CUSTOMER_NAMES)],
                        SERVICE_TYPES[(branch_id + idx) % len(SERVICE_TYPES)],
                        priority,
                        wait_mins,
                        est_service,
                        None,
                        "Waiting",
                        (datetime.now() - timedelta(minutes=wait_mins)).isoformat(),
                    )
                )
            # Serving tokens (1 per active counter up to 4)
            serving_count = min(4, b["active_counters"])
            for idx in range(serving_count):
                token_seq += 1
                token_rows.append(
                    (
                        f"{b['code'].split('-')[1]}-{token_seq}",
                        branch_id,
                        CUSTOMER_NAMES[(branch_id * 7 + idx) % len(CUSTOMER_NAMES)],
                        SERVICE_TYPES[(branch_id + idx + 1) % len(SERVICE_TYPES)],
                        "Priority" if idx == 0 else "Standard",
                        max(1, int(round(b["avg_wait_minutes"] * 0.4))),
                        int(round(b["avg_service_minutes"])),
                        f"Counter {idx + 1}",
                        "Serving",
                        (datetime.now() - timedelta(minutes=6 + idx)).isoformat(),
                    )
                )
            # Completed tokens (recent sample)
            for idx in range(3):
                token_seq += 1
                token_rows.append(
                    (
                        f"{b['code'].split('-')[1]}-{token_seq}",
                        branch_id,
                        CUSTOMER_NAMES[(branch_id * 11 + idx) % len(CUSTOMER_NAMES)],
                        SERVICE_TYPES[(branch_id + idx + 2) % len(SERVICE_TYPES)],
                        "Standard",
                        max(2, int(round(b["avg_wait_minutes"] * 0.7))),
                        int(round(b["avg_service_minutes"])),
                        f"Counter {(idx % b['active_counters']) + 1}",
                        "Completed",
                        (datetime.now() - timedelta(minutes=30 + idx * 12)).isoformat(),
                    )
                )

        conn.executemany(
            """
            INSERT INTO queue_tokens (
                token_number, branch_id, customer_name, service_type, priority,
                wait_minutes, estimated_service_minutes, counter_assigned, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            token_rows,
        )

        # 4. Generate staff_availability matching exact branches.active_staff
        staff_avail_rows = []
        branch_advisors: dict[int, list[str]] = {}
        for branch_id, b in branch_ids:
            branch_advisors[branch_id] = []
            # Active staff rows (exact count == b["active_staff"])
            for idx in range(b["active_staff"]):
                name = STAFF_NAMES[(branch_id * 3 + idx) % len(STAFF_NAMES)]
                role = STAFF_ROLES[idx % len(STAFF_ROLES)]
                counter = f"Counter {(idx % b['active_counters']) + 1}" if idx < b["active_counters"] else "Floor Support"
                branch_advisors[branch_id].append(name)
                staff_avail_rows.append(
                    (
                        branch_id,
                        name,
                        role,
                        "09:00-17:30" if idx % 2 == 0 else "08:30-17:00",
                        counter,
                        "Available",
                        1,
                    )
                )
            # Add 2 standby / on-break staff per branch (is_active = 0)
            for idx in range(2):
                name = STAFF_NAMES[(branch_id * 5 + idx + 9) % len(STAFF_NAMES)]
                staff_avail_rows.append(
                    (
                        branch_id,
                        name,
                        "Senior Teller" if idx == 0 else "Loan & Account Specialist",
                        "11:00-19:00",
                        None,
                        "Float Standby" if idx == 0 else "On Break",
                        0,
                    )
                )

        conn.executemany(
            """
            INSERT INTO staff_availability (
                branch_id, staff_name, role, shift_window, counter_number, availability_status, is_active
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            staff_avail_rows,
        )

        # 5. Seed staff_allocations consistent with staff_availability counts
        alloc_rows = []
        for branch_id, b in branch_ids:
            delta = b["recommended_staff"] - b["active_staff"]
            teller_count = conn.execute(
                """
                SELECT COUNT(*) FROM staff_availability
                WHERE branch_id = ? AND is_active = 1 AND role IN ('Senior Teller', 'Teller')
                """,
                (branch_id,),
            ).fetchone()[0]
            spec_count = conn.execute(
                """
                SELECT COUNT(*) FROM staff_availability
                WHERE branch_id = ? AND is_active = 1 AND role IN ('Loan & Account Specialist', 'Relationship Manager')
                """,
                (branch_id,),
            ).fetchone()[0]

            if delta > 0:
                teller_delta = max(1, (delta + 1) // 2)
                alloc_rows.append(
                    (
                        branch_id,
                        "Senior Teller",
                        teller_count,
                        teller_count + teller_delta,
                        teller_delta,
                        round(min(44.0, teller_delta * 11.5), 1),
                        f"Predicted midday surge exceeds {b['active_counters']} open counters; opening {teller_delta} teller station(s) cuts queue backlog.",
                        "High" if b["status"] == "Overloaded" else "Medium",
                        "Pending",
                    )
                )
                if delta > 1:
                    advisor_delta = delta - teller_delta
                    alloc_rows.append(
                        (
                            branch_id,
                            "Loan & Account Specialist",
                            spec_count,
                            spec_count + advisor_delta,
                            advisor_delta,
                            round(min(28.0, advisor_delta * 9.8), 1),
                            "High volume of KYC and loan inquiries inflating average service duration.",
                            "High" if b["status"] == "Overloaded" else "Medium",
                            "Pending",
                        )
                    )
            else:
                alloc_rows.append(
                    (
                        branch_id,
                        "Float Teller Pool",
                        b["active_staff"],
                        b["active_staff"],
                        0,
                        0.0,
                        "Staffing matches forecasted load; maintain current roster or cross-train for digital kiosk support.",
                        "Low",
                        "Pending",
                    )
                )

        conn.executemany(
            """
            INSERT INTO staff_allocations (
                branch_id, role, current_count, recommended_count, delta,
                projected_wait_reduction_pct, reason, priority, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            alloc_rows,
        )

        # 6. Seed customer_feedback and sync branches.satisfaction_score to exact AVG(rating)
        feedback_rows = []
        for branch_id, b in branch_ids:
            for i in range(6):
                if b["status"] == "Overloaded":
                    tpl_idx = [6, 7, 4, 8, 2, 0][(branch_id + i) % 6]
                elif b["status"] == "Busy":
                    tpl_idx = [2, 4, 5, 3, 0, 6][(branch_id + i) % 6]
                else:
                    tpl_idx = [0, 1, 2, 3, 9, 0][(branch_id + i) % 6]
                rating, sentiment, score, topic, comment = FEEDBACK_TEMPLATES[tpl_idx]
                submitted_at = (datetime.now() - timedelta(hours=(i * 4 + branch_id))).isoformat()
                feedback_rows.append(
                    (
                        branch_id,
                        CUSTOMER_NAMES[(branch_id + i * 2) % len(CUSTOMER_NAMES)],
                        SERVICE_TYPES[(branch_id + i) % len(SERVICE_TYPES)],
                        rating,
                        sentiment,
                        score,
                        topic,
                        comment,
                        submitted_at,
                    )
                )

        conn.executemany(
            """
            INSERT INTO customer_feedback (
                branch_id, customer_name, service_type, rating, sentiment,
                sentiment_score, topic, comment, submitted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            feedback_rows,
        )

        for branch_id, _ in branch_ids:
            avg_r = conn.execute(
                "SELECT AVG(rating) FROM customer_feedback WHERE branch_id = ?", (branch_id,)
            ).fetchone()[0]
            conn.execute(
                "UPDATE branches SET satisfaction_score = ? WHERE id = ?",
                (round(float(avg_r), 2), branch_id),
            )

        # 7. Seed appointments per branch
        appt_rows = []
        appt_seq = 500
        appt_statuses = ["Checked-In", "Scheduled", "Scheduled", "Completed"]
        for branch_id, b in branch_ids:
            advisors = branch_advisors[branch_id]
            for i in range(4):
                appt_seq += 1
                sched = (datetime.now().replace(minute=0, second=0, microsecond=0) + timedelta(hours=i - 1)).strftime("%Y-%m-%d %H:%M")
                appt_rows.append(
                    (
                        f"APT-{b['code'].split('-')[1]}-{appt_seq}",
                        branch_id,
                        CUSTOMER_NAMES[(branch_id * 4 + i) % len(CUSTOMER_NAMES)],
                        SERVICE_TYPES[(i + 2) % len(SERVICE_TYPES)],
                        sched,
                        advisors[i % len(advisors)],
                        appt_statuses[i % len(appt_statuses)],
                    )
                )

        conn.executemany(
            """
            INSERT INTO appointments (
                appointment_code, branch_id, customer_name, service_type,
                scheduled_time, advisor_name, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            appt_rows,
        )

        # 8. Seed ai_recommendations (branch recommendations)
        rec_rows = []
        for branch_id, b in branch_ids:
            delta = max(0, b["recommended_staff"] - b["active_staff"])
            if b["status"] == "Overloaded":
                rec_rows.append(
                    (
                        branch_id,
                        f"Deploy +{delta} Float Staff to {b['name']}",
                        "Staffing",
                        f"Reduces wait time by ~{round(delta * 1.9, 1)} min and relieves 90%+ counter utilization.",
                        94,
                        "Critical",
                        delta,
                        round(delta * 1.9, 1),
                        "Pending",
                        datetime.now().isoformat(),
                    )
                )
                rec_rows.append(
                    (
                        branch_id,
                        f"Enable Express Cash Routing at {b['code']}",
                        "Queue Routing",
                        "Separates quick deposits (<4 min) from advisory queues to lift CSAT by +0.4 pts.",
                        89,
                        "High",
                        1,
                        2.6,
                        "Pending",
                        datetime.now().isoformat(),
                    )
                )
            elif b["status"] == "Busy":
                rec_rows.append(
                    (
                        branch_id,
                        f"Open 1 Standby Counter before Lunch Peak ({b['code']})",
                        "Counter Rebalancing",
                        "Prevents queue spillover between 11:30 AM and 2:00 PM.",
                        86,
                        "Medium",
                        max(1, delta),
                        2.1,
                        "Pending",
                        datetime.now().isoformat(),
                    )
                )

        conn.executemany(
            """
            INSERT INTO ai_recommendations (
                branch_id, title, category, impact_summary, confidence,
                urgency, staff_delta, wait_reduction_minutes, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            rec_rows,
        )
