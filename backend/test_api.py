from fastapi.testclient import TestClient
from data_generator import seed_database
from main import app


def run_tests():
    # Ensure clean 5-branch seed before testing
    seed_database(force=True)

    with TestClient(app) as client:
        # 1. Health & ML status
        res = client.get("/api/health")
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["status"] == "ok"
        assert body["simulated_data"] is True
        assert body["ml_metrics"]["samples_trained"] == 1350  # 30 days * 9 hours * 5 branches

        # 2. Dashboard KPIs & cross-table consistency
        res = client.get("/api/dashboard")
        assert res.status_code == 200, res.text
        dash = res.json()
        kpis = dash["kpis"]
        assert kpis["total_branches"] == 5
        assert len(dash["branches"]) == 5
        assert len(dash["service_categories"]) > 0

        # Verify queue tokens, staff availability, visits match branch totals
        queues_res = client.get("/api/queues")
        assert queues_res.status_code == 200
        tokens = queues_res.json()["tokens"]

        staff_avail_res = client.get("/api/staffing/availability")
        assert staff_avail_res.status_code == 200
        staff_rows = staff_avail_res.json()["staff"]

        visits_res = client.get("/api/visits?limit=300")
        assert visits_res.status_code == 200
        visits_rows = visits_res.json()["visits"]

        for b in dash["branches"]:
            bid = b["id"]
            waiting_for_branch = sum(1 for t in tokens if t["branch_id"] == bid and t["status"] == "Waiting")
            active_staff_for_branch = sum(1 for s in staff_rows if s["branch_id"] == bid and s["is_active"] == 1)
            visits_for_branch = sum(1 for v in visits_rows if v["branch_id"] == bid)
            assert b["current_queue"] == waiting_for_branch, f"Branch {bid} queue mismatch"
            assert b["active_staff"] == active_staff_for_branch, f"Branch {bid} staff mismatch"
            assert b["today_customers"] == visits_for_branch, f"Branch {bid} visits mismatch"

        # 3. Branch routes: list, detail, recommendations, appointments, visits, create, patch, compare
        br_detail = client.get("/api/branches/1")
        assert br_detail.status_code == 200
        assert len(br_detail.json()["staff_availability"]) > 0
        assert len(br_detail.json()["appointments"]) == 4
        assert len(br_detail.json()["recent_visits"]) > 0

        br_recs = client.get("/api/branches/1/recommendations")
        assert br_recs.status_code == 200
        assert len(br_recs.json()["recommendations"]) >= 1

        all_br_recs = client.get("/api/branches/recommendations")
        assert all_br_recs.status_code == 200
        assert len(all_br_recs.json()["recommendations"]) >= 1

        br_create = client.post(
            "/api/branches",
            json={
                "code": "CR-999",
                "name": "Innovation Lab Counter",
                "region": "West",
                "city": "San Francisco",
                "tier": "Urban",
                "total_counters": 10,
                "active_staff": 7,
            },
        )
        assert br_create.status_code == 201, br_create.text
        new_branch_id = br_create.json()["branch"]["id"]

        br_patch = client.patch(
            f"/api/branches/{new_branch_id}",
            json={"active_staff": 9, "tier": "Flagship"},
        )
        assert br_patch.status_code == 200, br_patch.text
        assert br_patch.json()["branch"]["active_staff"] == 9
        assert br_patch.json()["branch"]["tier"] == "Flagship"

        comp_res = client.get("/api/branches/compare?ids=1,2,4")
        assert comp_res.status_code == 200
        assert len(comp_res.json()["branches"]) == 3

        # 4. Traffic prediction API + 404 handling
        pred_res = client.get("/api/traffic/predictions")
        assert pred_res.status_code == 200
        assert len(pred_res.json()["today_hourly"]) == 9
        assert len(pred_res.json()["next_7_days"]) == 7

        res_404 = client.get("/api/traffic/predictions?branch_id=9999")
        assert res_404.status_code == 404
        assert "error" in res_404.json()

        # 5. Queue status API, token creation & state transition consistency
        q_status = client.get("/api/queue/status")
        assert q_status.status_code == 200
        before_queue = client.get("/api/branches/1").json()["branch"]["current_queue"]

        create_res = client.post(
            "/api/queues",
            json={
                "branch_id": 1,
                "customer_name": "Test Customer",
                "service_type": "Cash Deposit & Withdrawal",
                "priority": "Priority",
            },
        )
        assert create_res.status_code == 201, create_res.text
        ticket_id = create_res.json()["ticket"]["id"]
        after_create_queue = client.get("/api/branches/1").json()["branch"]["current_queue"]
        assert after_create_queue == before_queue + 1

        patch_res = client.patch(f"/api/queues/{ticket_id}", json={"status": "Serving"})
        assert patch_res.status_code == 200
        assert patch_res.json()["ticket"]["status"] == "Serving"
        after_serve_queue = client.get("/api/branches/1").json()["branch"]["current_queue"]
        assert after_serve_queue == before_queue

        # 6. Staff recommendation & availability APIs
        staff_res = client.get("/api/staff/recommendations")
        assert staff_res.status_code == 200
        pending_rec = next(
            r for r in staff_res.json()["recommendations"] if r["status"] == "Pending" and r["delta"] > 0
        )
        apply_res = client.post(f"/api/staffing/recommendations/{pending_rec['id']}/apply")
        assert apply_res.status_code == 200, apply_res.text
        assert apply_res.json()["recommendation"]["status"] == "Applied"

        # 7. Appointments API
        appts_res = client.get("/api/appointments?branch_id=1")
        assert appts_res.status_code == 200
        assert len(appts_res.json()["appointments"]) == 4
        new_appt = client.post(
            "/api/appointments",
            json={
                "branch_id": 1,
                "customer_name": "Jordan Lee",
                "service_type": "Loan & Mortgage Advisory",
                "scheduled_time": "2026-12-15 15:30",
            },
        )
        assert new_appt.status_code == 201, new_appt.text

        # 8. Customer feedback API & validation
        fb_res = client.get("/api/feedback")
        assert fb_res.status_code == 200
        assert fb_res.json()["summary"]["total"] == 30  # 5 branches * 6 reviews

        new_fb = client.post(
            "/api/feedback",
            json={
                "branch_id": 1,
                "customer_name": "Alex Morgan",
                "service_type": "Account & KYC Services",
                "rating": 5,
                "topic": "Staff Courtesy",
                "comment": "Very fast and polite teller resolved my account request immediately.",
            },
        )
        assert new_fb.status_code == 201, new_fb.text
        assert new_fb.json()["feedback"]["sentiment"] == "Positive"

        bad_fb = client.post(
            "/api/feedback",
            json={
                "branch_id": 1,
                "customer_name": "A",
                "service_type": "Cash",
                "rating": 9,
                "topic": "Wait",
                "comment": "hi",
            },
        )
        assert bad_fb.status_code == 422
        assert "error" in bad_fb.json()

        # 9. Imported real CSV datasets & SQLite consistency check
        ds_res = client.get("/api/datasets/summary")
        assert ds_res.status_code == 200, ds_res.text
        ds_json = ds_res.json()
        assert ds_json["datasets_count"] == 7
        assert ds_json["total_imported_records"] > 1000000
        assert ds_json["branch_analytics"]["summary"]["total_branches"] == 5413
        assert ds_json["transaction_analytics"]["summary"]["total_transactions"] == 1047732
        assert ds_json["queue_statistics"]["summary"]["total_records"] == 546
        assert ds_json["customer_sentiment"]["summary"]["total_reviews"] == 1000
        assert ds_json["employee_analytics"]["hr_summary"]["total_employees"] == 1470
        assert ds_json["employee_analytics"]["attendance_summary"]["total_days"] == 543
        assert ds_json["marketing_insights"]["total_records"] == 11162
        assert ds_json["ml_models"]["traffic_demand"]["r2"] > 0.9
        assert ds_json["ml_models"]["customer_sentiment"]["accuracy"] > 0.75

        # 9b. Unseen-test Model Evaluation endpoint & CSV report
        eval_res = client.get("/api/models/evaluation")
        assert eval_res.status_code == 200, eval_res.text
        ev = eval_res.json()
        assert ev["report_csv_path"] == "reports/model_evaluation.csv"
        assert len(ev["comparison_table"]) == 7
        assert len(ev["regression_models"]) == 4
        assert len(ev["classification_models"]) == 2
        assert ev["clustering_model"]["silhouette_score"] > 0.4

        # 10. Reset simulation back to clean 5-branch baseline without losing real CSVs
        reset_res = client.post("/api/simulation/reset")
        assert reset_res.status_code == 200
        assert reset_res.json()["ml_metrics"]["samples_trained"] == 1350
        ds_after = client.get("/api/datasets/summary").json()
        assert ds_after["datasets_count"] == 7
        assert ds_after["total_imported_records"] == ds_json["total_imported_records"]

    print("ALL_BACKEND_TESTS_PASSED")


if __name__ == "__main__":
    run_tests()
