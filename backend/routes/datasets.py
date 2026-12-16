from fastapi import APIRouter

from database import db_session
from ml_engine import ml_engine
from model_evaluator import evaluate_all_models

router = APIRouter(prefix="/api", tags=["Imported Real Datasets & ML Evaluation"])


@router.get("/models/evaluation")
def get_model_evaluation():
    return evaluate_all_models(save_csv=True)


@router.get("/datasets/summary")
def get_datasets_summary():
    with db_session() as conn:
        registry = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM real_dataset_registry ORDER BY id"
            ).fetchall()
        ]

        # 1. Branch directory analytics (database.csv)
        br_totals = dict(
            conn.execute(
                """
                SELECT COUNT(*) AS total_branches,
                       COUNT(DISTINCT state) AS states_covered,
                       ROUND(AVG(yoy_growth_pct), 2) AS avg_yoy_growth_pct,
                       SUM(deposits_2016) AS total_deposits_2016
                FROM real_branches_directory
                """
            ).fetchone()
        )
        top_states = [
            dict(r)
            for r in conn.execute(
                """
                SELECT state, COUNT(*) AS branch_count,
                       SUM(deposits_2016) AS total_deposits_2016,
                       ROUND(AVG(yoy_growth_pct), 2) AS avg_growth_pct
                FROM real_branches_directory
                GROUP BY state
                ORDER BY branch_count DESC
                LIMIT 8
                """
            ).fetchall()
        ]
        top_branches = [
            dict(r)
            for r in conn.execute(
                """
                SELECT branch_name, branch_number, city, state, deposits_2016, yoy_growth_pct
                FROM real_branches_directory
                ORDER BY deposits_2016 DESC
                LIMIT 8
                """
            ).fetchall()
        ]

        # 2. Transaction analytics (bank_transactions.csv)
        tx_totals = dict(
            conn.execute(
                """
                SELECT COALESCE(SUM(tx_count), 0) AS total_transactions,
                       COUNT(*) AS hourly_buckets,
                       ROUND(COALESCE(SUM(total_amount_inr), 0), 2) AS total_volume_inr,
                       ROUND(COALESCE(AVG(avg_amount_inr), 0), 2) AS avg_ticket_inr
                FROM real_transaction_hourly
                """
            ).fetchone()
        )
        top_locations = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM real_transaction_locations ORDER BY tx_count DESC LIMIT 10"
            ).fetchall()
        ]

        # 3. Queue statistics (queue_data.csv)
        q_rows = conn.execute(
            "SELECT wait_time, queue_length, service_duration_min, sla_breached FROM real_queue_records ORDER BY wait_time"
        ).fetchall()
        if q_rows:
            waits = [float(r["wait_time"]) for r in q_rows]
            n_q = len(waits)
            median_wait = round(waits[n_q // 2], 2)
            p90_wait = round(waits[int(n_q * 0.9)], 2)
            queue_stats = {
                "total_records": n_q,
                "avg_wait_min": round(sum(waits) / n_q, 2),
                "median_wait_min": median_wait,
                "p90_wait_min": p90_wait,
                "avg_queue_length": round(sum(r["queue_length"] for r in q_rows) / n_q, 1),
                "avg_service_min": round(sum(r["service_duration_min"] for r in q_rows) / n_q, 2),
                "sla_breach_count": sum(r["sla_breached"] for r in q_rows),
                "sla_breach_pct": round(sum(r["sla_breached"] for r in q_rows) / n_q * 100.0, 1),
            }
        else:
            queue_stats = {"total_records": 0}

        queue_hourly = [
            dict(r)
            for r in conn.execute(
                """
                SELECT arrival_hour AS hour,
                       COUNT(*) AS arrivals,
                       ROUND(AVG(wait_time), 2) AS avg_wait_min,
                       ROUND(AVG(queue_length), 1) AS avg_queue_length
                FROM real_queue_records
                GROUP BY arrival_hour
                ORDER BY arrival_hour
                """
            ).fetchall()
        ]

        # 4. Employee & Attendance analytics (HR_Analytics.csv + Employee_Login_Logout_TimeSeries.csv)
        hr_totals = dict(
            conn.execute(
                """
                SELECT COUNT(*) AS total_employees,
                       SUM(CASE WHEN attrition = 'Yes' THEN 1 ELSE 0 END) AS attrition_count,
                       SUM(CASE WHEN overtime = 'Yes' THEN 1 ELSE 0 END) AS overtime_count,
                       ROUND(AVG(job_satisfaction), 2) AS avg_job_satisfaction,
                       ROUND(AVG(work_life_balance), 2) AS avg_work_life_balance,
                       ROUND(AVG(monthly_income), 0) AS avg_monthly_income
                FROM real_hr_workforce
                """
            ).fetchone()
        )
        total_emp = max(1, hr_totals["total_employees"] or 0)
        hr_totals["attrition_rate_pct"] = round((hr_totals["attrition_count"] or 0) / total_emp * 100.0, 1)
        hr_totals["overtime_rate_pct"] = round((hr_totals["overtime_count"] or 0) / total_emp * 100.0, 1)

        hr_departments = [
            dict(r)
            for r in conn.execute(
                """
                SELECT department,
                       COUNT(*) AS headcount,
                       ROUND(AVG(CASE WHEN attrition = 'Yes' THEN 100.0 ELSE 0.0 END), 1) AS attrition_pct,
                       ROUND(AVG(CASE WHEN overtime = 'Yes' THEN 100.0 ELSE 0.0 END), 1) AS overtime_pct,
                       ROUND(AVG(job_satisfaction), 2) AS avg_satisfaction
                FROM real_hr_workforce
                GROUP BY department
                ORDER BY headcount DESC
                """
            ).fetchall()
        ]

        att_totals = dict(
            conn.execute(
                """
                SELECT COUNT(*) AS total_days,
                       SUM(CASE WHEN is_holiday_weekend = 0 THEN 1 ELSE 0 END) AS working_days,
                       SUM(CASE WHEN is_holiday_weekend = 1 THEN 1 ELSE 0 END) AS holiday_weekend_days,
                       SUM(is_overtime) AS overtime_days,
                       ROUND(AVG(CASE WHEN is_holiday_weekend = 0 THEN worked_hours END), 2) AS avg_worked_hours
                FROM real_employee_attendance
                """
            ).fetchone()
        )

        # 5. Customer sentiment (bank_reviews3.csv)
        rev_totals = dict(
            conn.execute(
                """
                SELECT COUNT(*) AS total_reviews,
                       ROUND(AVG(rating), 2) AS avg_rating,
                       SUM(CASE WHEN sentiment = 'Positive' THEN 1 ELSE 0 END) AS positive_count,
                       SUM(CASE WHEN sentiment = 'Neutral' THEN 1 ELSE 0 END) AS neutral_count,
                       SUM(CASE WHEN sentiment = 'Negative' THEN 1 ELSE 0 END) AS negative_count
                FROM real_bank_reviews
                """
            ).fetchone()
        )
        top_banks_sentiment = [
            dict(r)
            for r in conn.execute(
                """
                SELECT bank_name,
                       COUNT(*) AS review_count,
                       ROUND(AVG(rating), 2) AS avg_rating,
                       SUM(CASE WHEN sentiment = 'Positive' THEN 1 ELSE 0 END) AS positive,
                       SUM(CASE WHEN sentiment = 'Neutral' THEN 1 ELSE 0 END) AS neutral,
                       SUM(CASE WHEN sentiment = 'Negative' THEN 1 ELSE 0 END) AS negative
                FROM real_bank_reviews
                GROUP BY bank_name
                ORDER BY review_count DESC
                LIMIT 7
                """
            ).fetchall()
        ]
        sample_reviews = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, reviewer_anon_id, review_date, city, bank_name, rating,
                       review_title, review_text, sentiment, sentiment_score, useful_count
                FROM real_bank_reviews
                ORDER BY useful_count DESC
                LIMIT 8
                """
            ).fetchall()
        ]

        # 6. Product / marketing profile (mydata.csv)
        mkt_row = conn.execute("SELECT * FROM real_marketing_summary LIMIT 1").fetchone()
        marketing_insights = dict(mkt_row) if mkt_row else {}

    hourly_tx_forecast = ml_engine.predict_real_hourly_demand()
    total_raw = sum(r["raw_records"] for r in registry)
    total_imported = sum(r["imported_records"] for r in registry)

    return {
        "datasets_count": len(registry),
        "total_raw_records": total_raw,
        "total_imported_records": total_imported,
        "datasets": registry,
        "branch_analytics": {
            "summary": br_totals,
            "top_states": top_states,
            "top_branches": top_branches,
        },
        "transaction_analytics": {
            "summary": tx_totals,
            "hourly_demand_forecast": hourly_tx_forecast,
            "top_locations": top_locations,
        },
        "queue_statistics": {
            "summary": queue_stats,
            "hourly": queue_hourly,
        },
        "employee_analytics": {
            "hr_summary": hr_totals,
            "departments": hr_departments,
            "attendance_summary": att_totals,
        },
        "customer_sentiment": {
            "summary": rev_totals,
            "distribution": [
                {"name": "Positive", "value": rev_totals["positive_count"] or 0},
                {"name": "Neutral", "value": rev_totals["neutral_count"] or 0},
                {"name": "Negative", "value": rev_totals["negative_count"] or 0},
            ],
            "by_bank": top_banks_sentiment,
            "sample_reviews": sample_reviews,
        },
        "marketing_insights": marketing_insights,
        "ml_models": ml_engine.metrics.get("real_models", {}),
    }
