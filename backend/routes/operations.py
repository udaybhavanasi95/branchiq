from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from data_generator import seed_database
from database import db_session
from ml_engine import ml_engine
from models import (
    NewAppointmentRequest,
    NewFeedbackRequest,
    NewTicketRequest,
    RecommendationActionRequest,
    StaffAvailabilityUpdateRequest,
    UpdateAppointmentRequest,
    UpdateTicketRequest,
)
from services import (
    apply_staff_delta_to_availability,
    recompute_branch_status,
    sync_branch_queue_and_visits,
)

router = APIRouter(prefix="/api", tags=["Operations & Analytics"])


@router.get("/dashboard")
def get_dashboard():
    with db_session() as conn:
        branches = [dict(r) for r in conn.execute("SELECT * FROM branches ORDER BY id").fetchall()]
        pending_ai = [
            dict(r)
            for r in conn.execute(
                """
                SELECT ar.*, b.name AS branch_name, b.code AS branch_code
                FROM ai_recommendations ar
                JOIN branches b ON b.id = ar.branch_id
                ORDER BY
                    CASE ar.status WHEN 'Pending' THEN 0 ELSE 1 END,
                    CASE ar.urgency WHEN 'Critical' THEN 0 WHEN 'High' THEN 1 ELSE 2 END,
                    ar.id
                """
            ).fetchall()
        ]
        pending_staff = conn.execute(
            "SELECT COUNT(*) FROM staff_allocations WHERE status = 'Pending' AND delta > 0"
        ).fetchone()[0]
        feedback_stats = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN sentiment = 'Positive' THEN 1 ELSE 0 END) AS positive_count
            FROM customer_feedback
            """
        ).fetchone()
        service_rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT service_type AS name, COUNT(*) AS value
                FROM customer_visits
                GROUP BY service_type
                ORDER BY value DESC
                """
            ).fetchall()
        ]
        appt_count = conn.execute(
            "SELECT COUNT(*) FROM appointments WHERE status IN ('Scheduled', 'Checked-In')"
        ).fetchone()[0]

    hourly_series = ml_engine.predict_hourly_today()
    predicted_traffic_today = sum(p["predicted_traffic"] for p in hourly_series)

    total_branches = len(branches)
    total_customers = sum(b["today_customers"] for b in branches)
    total_queue = sum(b["current_queue"] for b in branches)
    avg_wait_time = round(sum(b["avg_wait_minutes"] for b in branches) / max(1, total_branches), 1)
    active_staff = sum(b["active_staff"] for b in branches)
    overloaded_branches = [b for b in branches if b["status"] == "Overloaded"]
    pending_ai_count = sum(1 for r in pending_ai if r["status"] == "Pending")

    positive_pct = round(
        (feedback_stats["positive_count"] or 0) / max(1, feedback_stats["total"]) * 100, 1
    )

    return {
        "simulated_data": True,
        "kpis": {
            "total_branches": total_branches,
            "total_customers": total_customers,
            "current_queue_total": total_queue,
            "avg_wait_minutes": avg_wait_time,
            "active_staff": active_staff,
            "predicted_customer_traffic": predicted_traffic_today,
            "overloaded_branches_count": len(overloaded_branches),
            "ai_recommendations_count": pending_ai_count,
            "pending_staff_actions": pending_staff,
            "positive_sentiment_pct": positive_pct,
            "active_appointments_count": appt_count,
        },
        "hourly_traffic": hourly_series,
        "service_categories": service_rows,
        "branches": branches,
        "overloaded_branches": overloaded_branches,
        "ai_recommendations": pending_ai,
        "ml_metrics": ml_engine.metrics,
    }


@router.get("/traffic/predictions")
def get_traffic_predictions(branch_id: Optional[int] = Query(default=None)):
    if branch_id is not None:
        with db_session() as conn:
            exists = conn.execute("SELECT id FROM branches WHERE id = ?", (branch_id,)).fetchone()
            if not exists:
                raise HTTPException(status_code=404, detail=f"Branch {branch_id} not found")

    return {
        "simulated_data": True,
        "branch_id": branch_id,
        "today_hourly": ml_engine.predict_hourly_today(branch_id=branch_id),
        "next_7_days": ml_engine.predict_next_7_days(branch_id=branch_id),
        "ml_metrics": ml_engine.metrics,
    }


def _fetch_queue_data(
    branch_id: Optional[int] = None,
    status: Optional[str] = None,
    service_type: Optional[str] = None,
):
    query = """
        SELECT qt.*, qt.token_number AS ticket_number,
               b.name AS branch_name, b.code AS branch_code, b.status AS branch_status
        FROM queue_tokens qt
        JOIN branches b ON b.id = qt.branch_id
        WHERE 1=1
    """
    params: list = []
    if branch_id is not None:
        query += " AND qt.branch_id = ?"
        params.append(branch_id)
    if status and status != "All":
        query += " AND qt.status = ?"
        params.append(status)
    if service_type and service_type != "All":
        query += " AND qt.service_type = ?"
        params.append(service_type)

    query += """
        ORDER BY
            CASE qt.status WHEN 'Serving' THEN 0 WHEN 'Waiting' THEN 1 ELSE 2 END,
            CASE qt.priority WHEN 'Priority' THEN 0 WHEN 'Senior' THEN 1 ELSE 2 END,
            qt.wait_minutes DESC
    """
    with db_session() as conn:
        tickets = [dict(r) for r in conn.execute(query, params).fetchall()]
        branch_summary = [
            dict(r)
            for r in conn.execute(
                """
                SELECT b.id, b.code, b.name, b.active_counters, b.total_counters,
                       b.current_queue, b.avg_wait_minutes, b.status,
                       SUM(CASE WHEN qt.status = 'Waiting' THEN 1 ELSE 0 END) AS waiting_tickets,
                       SUM(CASE WHEN qt.status = 'Serving' THEN 1 ELSE 0 END) AS serving_tickets
                FROM branches b
                LEFT JOIN queue_tokens qt ON qt.branch_id = b.id
                GROUP BY b.id
                ORDER BY b.current_queue DESC
                """
            ).fetchall()
        ]
    return {"simulated_data": True, "tickets": tickets, "tokens": tickets, "branch_summary": branch_summary}


@router.get("/queues")
def get_queues(
    branch_id: Optional[int] = Query(default=None),
    status: Optional[str] = Query(default=None),
    service_type: Optional[str] = Query(default=None),
):
    return _fetch_queue_data(branch_id=branch_id, status=status, service_type=service_type)


@router.get("/queue/status")
def get_queue_status(
    branch_id: Optional[int] = Query(default=None),
    status: Optional[str] = Query(default=None),
    service_type: Optional[str] = Query(default=None),
):
    return _fetch_queue_data(branch_id=branch_id, status=status, service_type=service_type)


@router.post("/queues", status_code=201)
def create_queue_ticket(payload: NewTicketRequest):
    with db_session() as conn:
        branch = conn.execute("SELECT * FROM branches WHERE id = ?", (payload.branch_id,)).fetchone()
        if not branch:
            raise HTTPException(status_code=404, detail=f"Branch {payload.branch_id} not found")
        b = dict(branch)

        count = conn.execute("SELECT COUNT(*) FROM queue_tokens").fetchone()[0] + 101
        token_num = f"{b['code'].split('-')[1]}-{count}"
        est_wait = max(
            2, int(round(b["avg_wait_minutes"] * (0.6 if payload.priority != "Standard" else 1.0)))
        )
        est_service = max(4, int(round(b["avg_service_minutes"])))
        now_iso = datetime.now().isoformat()

        cur = conn.execute(
            """
            INSERT INTO queue_tokens (
                token_number, branch_id, customer_name, service_type, priority,
                wait_minutes, estimated_service_minutes, counter_assigned, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'Waiting', ?)
            """,
            (
                token_num,
                payload.branch_id,
                payload.customer_name.strip(),
                payload.service_type,
                payload.priority,
                est_wait,
                est_service,
                now_iso,
            ),
        )
        conn.execute(
            """
            INSERT INTO customer_visits (
                branch_id, customer_name, service_type, visit_channel,
                wait_minutes, service_duration_minutes, visited_at
            ) VALUES (?, ?, ?, 'Walk-in', ?, ?, ?)
            """,
            (payload.branch_id, payload.customer_name.strip(), payload.service_type, est_wait, est_service, now_iso),
        )
        new_wait = round(b["avg_wait_minutes"] + 0.3, 1)
        new_status = recompute_branch_status(new_wait, b["utilization_pct"])
        conn.execute(
            "UPDATE branches SET avg_wait_minutes = ?, status = ? WHERE id = ?",
            (new_wait, new_status, payload.branch_id),
        )
        sync_branch_queue_and_visits(conn, payload.branch_id)
        ticket = dict(
            conn.execute(
                """
                SELECT qt.*, qt.token_number AS ticket_number,
                       b.name AS branch_name, b.code AS branch_code, b.status AS branch_status
                FROM queue_tokens qt JOIN branches b ON b.id = qt.branch_id
                WHERE qt.id = ?
                """,
                (cur.lastrowid,),
            ).fetchone()
        )
    return {"simulated_data": True, "ticket": ticket}


@router.patch("/queues/{ticket_id}")
def update_queue_ticket(ticket_id: int, payload: UpdateTicketRequest):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM queue_tokens WHERE id = ?", (ticket_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Token {ticket_id} not found")
        ticket = dict(row)
        branch = dict(conn.execute("SELECT * FROM branches WHERE id = ?", (ticket["branch_id"],)).fetchone())

        counter = payload.counter_assigned
        if payload.status == "Serving" and not counter:
            counter = f"Counter {(ticket_id % max(1, branch['active_counters'])) + 1}"
        elif payload.status == "Completed":
            counter = ticket["counter_assigned"] or "Counter 1"

        conn.execute(
            "UPDATE queue_tokens SET status = ?, counter_assigned = ? WHERE id = ?",
            (payload.status, counter, ticket_id),
        )

        if ticket["status"] == "Waiting" and payload.status in ("Serving", "Completed"):
            new_wait = round(max(2.5, branch["avg_wait_minutes"] - 0.4), 1)
            new_util = round(max(35.0, branch["utilization_pct"] - 1.2), 1)
            new_status = recompute_branch_status(new_wait, new_util)
            conn.execute(
                "UPDATE branches SET avg_wait_minutes = ?, utilization_pct = ?, status = ? WHERE id = ?",
                (new_wait, new_util, new_status, branch["id"]),
            )
        elif ticket["status"] == "Serving" and payload.status == "Completed":
            new_wait = round(max(2.5, branch["avg_wait_minutes"] - 0.3), 1)
            new_util = round(max(35.0, branch["utilization_pct"] - 0.8), 1)
            new_status = recompute_branch_status(new_wait, new_util)
            conn.execute(
                "UPDATE branches SET avg_wait_minutes = ?, utilization_pct = ?, status = ? WHERE id = ?",
                (new_wait, new_util, new_status, branch["id"]),
            )

        sync_branch_queue_and_visits(conn, branch["id"])
        updated = dict(
            conn.execute(
                """
                SELECT qt.*, qt.token_number AS ticket_number,
                       b.name AS branch_name, b.code AS branch_code, b.status AS branch_status
                FROM queue_tokens qt JOIN branches b ON b.id = qt.branch_id
                WHERE qt.id = ?
                """,
                (ticket_id,),
            ).fetchone()
        )
    return {"simulated_data": True, "ticket": updated}


def _fetch_staff_recommendations():
    with db_session() as conn:
        recs = [
            dict(r)
            for r in conn.execute(
                """
                SELECT sa.*, b.name AS branch_name, b.code AS branch_code,
                       b.active_staff AS branch_active_staff, b.recommended_staff AS branch_recommended_staff,
                       b.avg_wait_minutes, b.utilization_pct, b.status AS branch_status
                FROM staff_allocations sa
                JOIN branches b ON b.id = sa.branch_id
                ORDER BY
                    CASE sa.status WHEN 'Pending' THEN 0 WHEN 'Applied' THEN 1 ELSE 2 END,
                    sa.delta DESC,
                    sa.id
                """
            ).fetchall()
        ]
        branches = [dict(r) for r in conn.execute("SELECT * FROM branches ORDER BY id").fetchall()]
    return {"simulated_data": True, "recommendations": recs, "branches": branches}


@router.get("/staffing/recommendations")
def get_staffing_recommendations():
    return _fetch_staff_recommendations()


@router.get("/staff/recommendations")
def get_staff_recommendations_alias():
    return _fetch_staff_recommendations()


@router.get("/staffing/availability")
def get_staff_availability(branch_id: Optional[int] = Query(default=None)):
    query = """
        SELECT sa.*, b.code AS branch_code, b.name AS branch_name
        FROM staff_availability sa
        JOIN branches b ON b.id = sa.branch_id
        WHERE 1=1
    """
    params: list = []
    if branch_id is not None:
        query += " AND sa.branch_id = ?"
        params.append(branch_id)
    query += " ORDER BY sa.branch_id, sa.is_active DESC, sa.id"
    with db_session() as conn:
        rows = [dict(r) for r in conn.execute(query, params).fetchall()]
    return {"simulated_data": True, "staff": rows}


@router.patch("/staffing/availability/{staff_id}")
def update_staff_availability(staff_id: int, payload: StaffAvailabilityUpdateRequest):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM staff_availability WHERE id = ?", (staff_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Staff member {staff_id} not found")
        s = dict(row)
        is_active = 1 if payload.availability_status == "Available" else 0
        conn.execute(
            "UPDATE staff_availability SET availability_status = ?, is_active = ? WHERE id = ?",
            (payload.availability_status, is_active, staff_id),
        )
        sync_branch_queue_and_visits(conn, s["branch_id"])
        updated = dict(conn.execute("SELECT * FROM staff_availability WHERE id = ?", (staff_id,)).fetchone())
    return {"simulated_data": True, "staff": updated}


@router.post("/staffing/recommendations/{rec_id}/apply")
def apply_staffing_recommendation(rec_id: int):
    with db_session() as conn:
        rec_row = conn.execute("SELECT * FROM staff_allocations WHERE id = ?", (rec_id,)).fetchone()
        if not rec_row:
            raise HTTPException(status_code=404, detail=f"Staff recommendation {rec_id} not found")
        rec = dict(rec_row)
        if rec["status"] == "Applied":
            raise HTTPException(status_code=400, detail="Recommendation has already been applied")

        branch = dict(conn.execute("SELECT * FROM branches WHERE id = ?", (rec["branch_id"],)).fetchone())
        delta = max(0, rec["delta"])
        if delta > 0:
            apply_staff_delta_to_availability(conn, branch["id"], delta, role_hint=rec["role"])

        new_staff = branch["active_staff"] + delta
        new_counters = min(branch["total_counters"], branch["active_counters"] + delta)
        reduction_factor = 1.0 - min(0.45, rec["projected_wait_reduction_pct"] / 100.0)
        new_wait = round(max(3.0, branch["avg_wait_minutes"] * reduction_factor), 1)
        new_util = round(max(42.0, branch["utilization_pct"] - delta * 6.5), 1)
        new_status = recompute_branch_status(new_wait, new_util)

        conn.execute(
            """
            UPDATE branches
            SET active_staff = ?, active_counters = ?, avg_wait_minutes = ?,
                utilization_pct = ?, status = ?
            WHERE id = ?
            """,
            (new_staff, new_counters, new_wait, new_util, new_status, branch["id"]),
        )
        sync_branch_queue_and_visits(conn, branch["id"])
        conn.execute("UPDATE staff_allocations SET status = 'Applied' WHERE id = ?", (rec_id,))
        updated_rec = dict(conn.execute("SELECT * FROM staff_allocations WHERE id = ?", (rec_id,)).fetchone())
        updated_branch = dict(conn.execute("SELECT * FROM branches WHERE id = ?", (branch["id"],)).fetchone())

    return {
        "simulated_data": True,
        "message": f"Applied staffing allocation (+{delta} {rec['role']}) at {updated_branch['name']}",
        "recommendation": updated_rec,
        "branch": updated_branch,
    }


@router.post("/staffing/recommendations/{rec_id}/dismiss")
def dismiss_staffing_recommendation(rec_id: int):
    with db_session() as conn:
        rec_row = conn.execute("SELECT * FROM staff_allocations WHERE id = ?", (rec_id,)).fetchone()
        if not rec_row:
            raise HTTPException(status_code=404, detail=f"Staff recommendation {rec_id} not found")
        conn.execute("UPDATE staff_allocations SET status = 'Dismissed' WHERE id = ?", (rec_id,))
        updated = dict(conn.execute("SELECT * FROM staff_allocations WHERE id = ?", (rec_id,)).fetchone())
    return {"simulated_data": True, "recommendation": updated}


@router.get("/recommendations")
def get_ai_recommendations():
    with db_session() as conn:
        rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT ar.*, b.name AS branch_name, b.code AS branch_code
                FROM ai_recommendations ar
                JOIN branches b ON b.id = ar.branch_id
                ORDER BY CASE ar.status WHEN 'Pending' THEN 0 ELSE 1 END, ar.confidence DESC
                """
            ).fetchall()
        ]
    return {"simulated_data": True, "recommendations": rows}


@router.post("/recommendations/{rec_id}/action")
def act_on_ai_recommendation(rec_id: int, payload: RecommendationActionRequest):
    with db_session() as conn:
        rec_row = conn.execute("SELECT * FROM ai_recommendations WHERE id = ?", (rec_id,)).fetchone()
        if not rec_row:
            raise HTTPException(status_code=404, detail=f"AI recommendation {rec_id} not found")
        rec = dict(rec_row)

        if payload.action == "dismiss":
            conn.execute("UPDATE ai_recommendations SET status = 'Dismissed' WHERE id = ?", (rec_id,))
            return {"simulated_data": True, "status": "Dismissed", "id": rec_id}

        if rec["status"] == "Applied":
            raise HTTPException(status_code=400, detail="AI recommendation already applied")

        branch = dict(conn.execute("SELECT * FROM branches WHERE id = ?", (rec["branch_id"],)).fetchone())
        delta = max(0, rec["staff_delta"])
        if delta > 0:
            apply_staff_delta_to_availability(conn, branch["id"], delta)

        new_staff = branch["active_staff"] + delta
        new_counters = min(branch["total_counters"], branch["active_counters"] + delta)
        new_wait = round(max(3.2, branch["avg_wait_minutes"] - rec["wait_reduction_minutes"]), 1)
        new_util = round(max(45.0, branch["utilization_pct"] - max(1, delta) * 5.0), 1)
        new_status = recompute_branch_status(new_wait, new_util)

        conn.execute(
            """
            UPDATE branches
            SET active_staff = ?, active_counters = ?, avg_wait_minutes = ?,
                utilization_pct = ?, status = ?
            WHERE id = ?
            """,
            (new_staff, new_counters, new_wait, new_util, new_status, branch["id"]),
        )
        sync_branch_queue_and_visits(conn, branch["id"])
        conn.execute("UPDATE ai_recommendations SET status = 'Applied' WHERE id = ?", (rec_id,))
        updated_branch = dict(conn.execute("SELECT * FROM branches WHERE id = ?", (branch["id"],)).fetchone())

    return {
        "simulated_data": True,
        "status": "Applied",
        "id": rec_id,
        "branch": updated_branch,
    }


@router.get("/feedback")
def get_feedback(
    branch_id: Optional[int] = Query(default=None),
    sentiment: Optional[str] = Query(default=None),
):
    query = """
        SELECT cf.*, b.name AS branch_name, b.code AS branch_code
        FROM customer_feedback cf
        JOIN branches b ON b.id = cf.branch_id
        WHERE 1=1
    """
    params: list = []
    if branch_id is not None:
        query += " AND cf.branch_id = ?"
        params.append(branch_id)
    if sentiment and sentiment != "All":
        query += " AND cf.sentiment = ?"
        params.append(sentiment)
    query += " ORDER BY cf.submitted_at DESC, cf.id DESC"

    with db_session() as conn:
        items = [dict(r) for r in conn.execute(query, params).fetchall()]
        all_rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT cf.sentiment, cf.topic, cf.rating, cf.sentiment_score, b.name AS branch_name
                FROM customer_feedback cf
                JOIN branches b ON b.id = cf.branch_id
                """
            ).fetchall()
        ]

    total = len(all_rows)
    sentiment_counts = {"Positive": 0, "Neutral": 0, "Negative": 0}
    topic_map: dict[str, dict] = {}
    for row in all_rows:
        s = row["sentiment"]
        sentiment_counts[s] = sentiment_counts.get(s, 0) + 1
        t = row["topic"]
        if t not in topic_map:
            topic_map[t] = {"topic": t, "count": 0, "positive": 0, "negative": 0, "neutral": 0, "rating_sum": 0}
        topic_map[t]["count"] += 1
        topic_map[t][s.lower()] += 1
        topic_map[t]["rating_sum"] += row["rating"]

    topics = [
        {
            "topic": k,
            "count": v["count"],
            "positive": v["positive"],
            "neutral": v["neutral"],
            "negative": v["negative"],
            "avg_rating": round(v["rating_sum"] / max(1, v["count"]), 2),
        }
        for k, v in topic_map.items()
    ]
    avg_rating = round(sum(r["rating"] for r in all_rows) / max(1, total), 2)

    return {
        "simulated_data": True,
        "items": items,
        "summary": {
            "total": total,
            "avg_rating": avg_rating,
            "sentiment_distribution": [
                {"name": "Positive", "value": sentiment_counts["Positive"]},
                {"name": "Neutral", "value": sentiment_counts["Neutral"]},
                {"name": "Negative", "value": sentiment_counts["Negative"]},
            ],
            "topics": sorted(topics, key=lambda x: x["count"], reverse=True),
        },
    }


@router.post("/feedback", status_code=201)
def submit_feedback(payload: NewFeedbackRequest):
    with db_session() as conn:
        branch = conn.execute("SELECT * FROM branches WHERE id = ?", (payload.branch_id,)).fetchone()
        if not branch:
            raise HTTPException(status_code=404, detail=f"Branch {payload.branch_id} not found")

        sentiment, score = ml_engine.analyze_sentiment(payload.comment, payload.rating)
        now_iso = datetime.now().isoformat()
        cur = conn.execute(
            """
            INSERT INTO customer_feedback (
                branch_id, customer_name, service_type, rating, sentiment,
                sentiment_score, topic, comment, submitted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.branch_id,
                payload.customer_name.strip(),
                payload.service_type,
                payload.rating,
                sentiment,
                score,
                payload.topic,
                payload.comment.strip(),
                now_iso,
            ),
        )
        avg_r = conn.execute(
            "SELECT AVG(rating) FROM customer_feedback WHERE branch_id = ?", (payload.branch_id,)
        ).fetchone()[0]
        if avg_r is not None:
            conn.execute(
                "UPDATE branches SET satisfaction_score = ? WHERE id = ?",
                (round(float(avg_r), 2), payload.branch_id),
            )
        inserted = dict(
            conn.execute(
                """
                SELECT cf.*, b.name AS branch_name, b.code AS branch_code
                FROM customer_feedback cf JOIN branches b ON b.id = cf.branch_id
                WHERE cf.id = ?
                """,
                (cur.lastrowid,),
            ).fetchone()
        )
    return {"simulated_data": True, "feedback": inserted}


@router.get("/visits")
def list_visits(
    branch_id: Optional[int] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=300),
):
    query = """
        SELECT cv.*, b.code AS branch_code, b.name AS branch_name
        FROM customer_visits cv
        JOIN branches b ON b.id = cv.branch_id
        WHERE 1=1
    """
    params: list = []
    if branch_id is not None:
        query += " AND cv.branch_id = ?"
        params.append(branch_id)
    query += " ORDER BY cv.visited_at DESC LIMIT ?"
    params.append(limit)
    with db_session() as conn:
        rows = [dict(r) for r in conn.execute(query, params).fetchall()]
    return {"simulated_data": True, "visits": rows}


@router.get("/appointments")
def list_appointments(
    branch_id: Optional[int] = Query(default=None),
    status: Optional[str] = Query(default=None),
):
    query = """
        SELECT a.*, b.code AS branch_code, b.name AS branch_name
        FROM appointments a
        JOIN branches b ON b.id = a.branch_id
        WHERE 1=1
    """
    params: list = []
    if branch_id is not None:
        query += " AND a.branch_id = ?"
        params.append(branch_id)
    if status and status != "All":
        query += " AND a.status = ?"
        params.append(status)
    query += " ORDER BY a.scheduled_time, a.id"
    with db_session() as conn:
        rows = [dict(r) for r in conn.execute(query, params).fetchall()]
    return {"simulated_data": True, "appointments": rows}


@router.post("/appointments", status_code=201)
def create_appointment(payload: NewAppointmentRequest):
    with db_session() as conn:
        branch = conn.execute("SELECT * FROM branches WHERE id = ?", (payload.branch_id,)).fetchone()
        if not branch:
            raise HTTPException(status_code=404, detail=f"Branch {payload.branch_id} not found")
        b = dict(branch)
        seq = conn.execute("SELECT COUNT(*) FROM appointments").fetchone()[0] + 501
        code = f"APT-{b['code'].split('-')[1]}-{seq}"
        cur = conn.execute(
            """
            INSERT INTO appointments (
                appointment_code, branch_id, customer_name, service_type,
                scheduled_time, advisor_name, status
            ) VALUES (?, ?, ?, ?, ?, ?, 'Scheduled')
            """,
            (
                code,
                payload.branch_id,
                payload.customer_name.strip(),
                payload.service_type,
                payload.scheduled_time,
                payload.advisor_name.strip(),
            ),
        )
        appt = dict(
            conn.execute(
                """
                SELECT a.*, b.code AS branch_code, b.name AS branch_name
                FROM appointments a JOIN branches b ON b.id = a.branch_id
                WHERE a.id = ?
                """,
                (cur.lastrowid,),
            ).fetchone()
        )
    return {"simulated_data": True, "appointment": appt}


@router.patch("/appointments/{appt_id}")
def update_appointment(appt_id: int, payload: UpdateAppointmentRequest):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM appointments WHERE id = ?", (appt_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Appointment {appt_id} not found")
        conn.execute("UPDATE appointments SET status = ? WHERE id = ?", (payload.status, appt_id))
        updated = dict(
            conn.execute(
                """
                SELECT a.*, b.code AS branch_code, b.name AS branch_name
                FROM appointments a JOIN branches b ON b.id = a.branch_id
                WHERE a.id = ?
                """,
                (appt_id,),
            ).fetchone()
        )
    return {"simulated_data": True, "appointment": updated}


@router.post("/simulation/reset")
def reset_simulation():
    seed_database(force=True)
    metrics = ml_engine.train()
    return {
        "simulated_data": True,
        "message": "Simulated banking dataset reset (5 branches) and ML models retrained.",
        "ml_metrics": metrics,
    }
