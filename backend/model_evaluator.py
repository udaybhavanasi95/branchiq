from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
    root_mean_squared_error,
    silhouette_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from database import db_session

TIER_CODE = {"Suburban": 0, "Commercial": 1, "Urban": 2, "Flagship": 3}
REPORTS_DIR = Path(__file__).resolve().parent.parent / "reports"
EVAL_CSV_PATH = REPORTS_DIR / "model_evaluation.csv"


def _regression_samples(
    labels: list[str], actuals: np.ndarray, preds: np.ndarray, limit: int = 8
) -> list[dict[str, Any]]:
    rows = []
    # Pick evenly spaced samples across the unseen 20% test set
    n = len(actuals)
    indices = np.linspace(0, max(0, n - 1), num=min(limit, n), dtype=int)
    for idx in indices:
        act = round(float(actuals[idx]), 2)
        pred = round(float(preds[idx]), 2)
        err = round(act - pred, 2)
        rows.append(
            {
                "sample_id": labels[idx],
                "actual": act,
                "predicted": pred,
                "error": err,
                "abs_error": round(abs(err), 2),
            }
        )
    return rows


def evaluate_all_models(save_csv: bool = True) -> dict[str, Any]:
    with db_session() as conn:
        th = pd.read_sql_query(
            """
            SELECT h.branch_id, b.code AS branch_code, h.timestamp, h.hour, h.day_of_week,
                   h.is_weekend, h.is_payday, h.customer_arrivals, h.wait_minutes,
                   h.staff_on_duty, b.tier, b.total_counters
            FROM traffic_history h
            JOIN branches b ON b.id = h.branch_id
            ORDER BY h.timestamp ASC, h.branch_id ASC
            """,
            conn,
        )
        rtx = pd.read_sql_query(
            """
            SELECT tx_date, hour, day_of_week, is_weekend, day_of_month, month, tx_count
            FROM real_transaction_hourly
            ORDER BY tx_date ASC, hour ASC
            """,
            conn,
        )
        rq = pd.read_sql_query(
            """
            SELECT arrival_time, arrival_hour, arrival_minute, queue_length, wait_time
            FROM real_queue_records
            ORDER BY arrival_time ASC
            """,
            conn,
        )
        rev = pd.read_sql_query(
            "SELECT review_title, review_text, sentiment FROM real_bank_reviews",
            conn,
        )
        hr = pd.read_sql_query(
            """
            SELECT age, monthly_income, overtime, job_satisfaction, work_life_balance,
                   environment_satisfaction, years_at_company, distance_from_home, attrition
            FROM real_hr_workforce
            """,
            conn,
        )

    comparison_rows: list[dict[str, Any]] = []
    regression_details: list[dict[str, Any]] = []
    classification_details: list[dict[str, Any]] = []
    clustering_details: dict[str, Any] = {}

    # ------------------------------------------------------------------
    # 1. Regression Models (80% Train / 20% Test, Chronological for time-series)
    # ------------------------------------------------------------------
    if len(th) >= 20:
        th["tier_code"] = th["tier"].map(TIER_CODE).fillna(1)
        split_idx = int(len(th) * 0.8)
        tr_th, te_th = th.iloc[:split_idx], th.iloc[split_idx:]

        # 1a. Operational Counter Traffic Predictor
        feats_bt = [
            "branch_id",
            "hour",
            "day_of_week",
            "is_weekend",
            "is_payday",
            "tier_code",
            "total_counters",
        ]
        m_bt = RandomForestRegressor(n_estimators=120, max_depth=10, random_state=42, n_jobs=1)
        m_bt.fit(tr_th[feats_bt], tr_th["customer_arrivals"])
        p_bt = m_bt.predict(te_th[feats_bt])
        y_bt = te_th["customer_arrivals"].to_numpy()
        mae_bt = round(float(mean_absolute_error(y_bt, p_bt)), 3)
        rmse_bt = round(float(root_mean_squared_error(y_bt, p_bt)), 3)
        r2_bt = round(float(r2_score(y_bt, p_bt)), 3)

        comparison_rows.append(
            {
                "model_name": "Counter Traffic Predictor",
                "task_type": "Regression",
                "algorithm": "RandomForestRegressor",
                "dataset": "traffic_history (counter hourly)",
                "split_strategy": "Chronological 80/20",
                "train_samples": int(len(tr_th)),
                "test_samples": int(len(te_th)),
                "mae": mae_bt,
                "rmse": rmse_bt,
                "r2": r2_bt,
                "accuracy": None,
                "precision": None,
                "recall": None,
                "f1_score": None,
                "silhouette_score": None,
                "notes": "Evaluated on future unseen timestamps without leakage.",
            }
        )
        labels_bt = [f"{r['branch_code']} {r['timestamp'][:13]}h" for _, r in te_th.iterrows()]
        regression_details.append(
            {
                "model_name": "Counter Traffic Predictor",
                "unit": "customers/hr",
                "mae": mae_bt,
                "rmse": rmse_bt,
                "r2": r2_bt,
                "mean_error": round(float(np.mean(y_bt - p_bt)), 3),
                "max_abs_error": round(float(np.max(np.abs(y_bt - p_bt))), 3),
                "samples": _regression_samples(labels_bt, y_bt, p_bt),
            }
        )

        # 1b. Operational Counter Wait-Time Predictor
        feats_bw = ["customer_arrivals", "staff_on_duty", "total_counters", "hour", "tier_code"]
        m_bw = RandomForestRegressor(n_estimators=100, max_depth=8, random_state=42, n_jobs=1)
        m_bw.fit(tr_th[feats_bw], tr_th["wait_minutes"])
        p_bw = m_bw.predict(te_th[feats_bw])
        y_bw = te_th["wait_minutes"].to_numpy()
        mae_bw = round(float(mean_absolute_error(y_bw, p_bw)), 3)
        rmse_bw = round(float(root_mean_squared_error(y_bw, p_bw)), 3)
        r2_bw = round(float(r2_score(y_bw, p_bw)), 3)

        comparison_rows.append(
            {
                "model_name": "Counter Wait-Time Predictor",
                "task_type": "Regression",
                "algorithm": "RandomForestRegressor",
                "dataset": "traffic_history (counter hourly)",
                "split_strategy": "Chronological 80/20",
                "train_samples": int(len(tr_th)),
                "test_samples": int(len(te_th)),
                "mae": mae_bw,
                "rmse": rmse_bw,
                "r2": r2_bw,
                "accuracy": None,
                "precision": None,
                "recall": None,
                "f1_score": None,
                "silhouette_score": None,
                "notes": "Evaluated on future unseen timestamps.",
            }
        )
        regression_details.append(
            {
                "model_name": "Counter Wait-Time Predictor",
                "unit": "minutes",
                "mae": mae_bw,
                "rmse": rmse_bw,
                "r2": r2_bw,
                "mean_error": round(float(np.mean(y_bw - p_bw)), 3),
                "max_abs_error": round(float(np.max(np.abs(y_bw - p_bw))), 3),
                "samples": _regression_samples(labels_bt, y_bw, p_bw),
            }
        )

    # 1c. Real Transaction Hourly Demand Forecaster (Causal past lags, Chronological 80/20)
    if len(rtx) >= 50:
        rtx_lag = rtx.copy()
        rtx_lag["lag_1h"] = rtx_lag["tx_count"].shift(1)
        rtx_lag["lag_2h"] = rtx_lag["tx_count"].shift(2)
        rtx_lag["lag_24h"] = rtx_lag["tx_count"].shift(24)
        rtx_lag = rtx_lag.dropna().reset_index(drop=True)

        split_rtx = int(len(rtx_lag) * 0.8)
        tr_rtx, te_rtx = rtx_lag.iloc[:split_rtx], rtx_lag.iloc[split_rtx:]
        feats_rtx = ["hour", "day_of_week", "is_weekend", "lag_1h", "lag_2h", "lag_24h"]
        m_rtx = RandomForestRegressor(n_estimators=120, max_depth=10, random_state=42, n_jobs=1)
        m_rtx.fit(tr_rtx[feats_rtx], tr_rtx["tx_count"])
        p_rtx = m_rtx.predict(te_rtx[feats_rtx])
        y_rtx = te_rtx["tx_count"].to_numpy()
        mae_rtx = round(float(mean_absolute_error(y_rtx, p_rtx)), 2)
        rmse_rtx = round(float(root_mean_squared_error(y_rtx, p_rtx)), 2)
        r2_rtx = round(float(r2_score(y_rtx, p_rtx)), 3)

        comparison_rows.append(
            {
                "model_name": "Real Transaction Demand Forecaster",
                "task_type": "Regression",
                "algorithm": "RandomForestRegressor",
                "dataset": "bank_transactions.csv (hourly)",
                "split_strategy": "Chronological 80/20",
                "train_samples": int(len(tr_rtx)),
                "test_samples": int(len(te_rtx)),
                "mae": mae_rtx,
                "rmse": rmse_rtx,
                "r2": r2_rtx,
                "accuracy": None,
                "precision": None,
                "recall": None,
                "f1_score": None,
                "silhouette_score": None,
                "notes": "Uses strictly causal past lags (t-1h, t-2h, t-24h) on unseen Sept-Oct 2016 test window.",
            }
        )
        labels_rtx = [f"{r['tx_date']} {int(r['hour']):02d}:00" for _, r in te_rtx.iterrows()]
        regression_details.append(
            {
                "model_name": "Real Transaction Demand Forecaster",
                "unit": "transactions/hr",
                "mae": mae_rtx,
                "rmse": rmse_rtx,
                "r2": r2_rtx,
                "mean_error": round(float(np.mean(y_rtx - p_rtx)), 2),
                "max_abs_error": round(float(np.max(np.abs(y_rtx - p_rtx))), 2),
                "samples": _regression_samples(labels_rtx, y_rtx, p_rtx),
            }
        )

    # 1d. Queue Wait-Time Estimator (queue_data.csv, Chronological 80/20, NO finish_time leakage)
    if len(rq) >= 50:
        split_rq = int(len(rq) * 0.8)
        tr_rq, te_rq = rq.iloc[:split_rq], rq.iloc[split_rq:]
        feats_rq = ["arrival_hour", "arrival_minute", "queue_length"]
        m_rq = RandomForestRegressor(n_estimators=100, max_depth=6, random_state=42, n_jobs=1)
        m_rq.fit(tr_rq[feats_rq], tr_rq["wait_time"])
        p_rq = m_rq.predict(te_rq[feats_rq])
        y_rq = te_rq["wait_time"].to_numpy()
        mae_rq = round(float(mean_absolute_error(y_rq, p_rq)), 3)
        rmse_rq = round(float(root_mean_squared_error(y_rq, p_rq)), 3)
        r2_rq = round(float(r2_score(y_rq, p_rq)), 3)

        comparison_rows.append(
            {
                "model_name": "Queue Wait-Time Estimator (No Leakage)",
                "task_type": "Regression",
                "algorithm": "RandomForestRegressor",
                "dataset": "queue_data.csv",
                "split_strategy": "Chronological 80/20",
                "train_samples": int(len(tr_rq)),
                "test_samples": int(len(te_rq)),
                "mae": mae_rq,
                "rmse": rmse_rq,
                "r2": r2_rq,
                "accuracy": None,
                "precision": None,
                "recall": None,
                "f1_score": None,
                "silhouette_score": None,
                "notes": "Excluded post-service finish_time to prevent leakage; negative R² shows pre-arrival queue_length alone cannot predict turnaround.",
            }
        )
        labels_rq = [f"{r['arrival_time'][11:16]} (len {int(r['queue_length'])})" for _, r in te_rq.iterrows()]
        regression_details.append(
            {
                "model_name": "Queue Wait-Time Estimator (No Leakage)",
                "unit": "minutes",
                "mae": mae_rq,
                "rmse": rmse_rq,
                "r2": r2_rq,
                "mean_error": round(float(np.mean(y_rq - p_rq)), 3),
                "max_abs_error": round(float(np.max(np.abs(y_rq - p_rq))), 3),
                "samples": _regression_samples(labels_rq, y_rq, p_rq),
            }
        )

    # ------------------------------------------------------------------
    # 2. Classification Models (Stratified 80% Train / 20% Test)
    # ------------------------------------------------------------------
    if len(rev) >= 50:
        rev_texts = (rev["review_title"].fillna("") + " " + rev["review_text"].fillna("")).tolist()
        rev_labels = rev["sentiment"].tolist()
        X_rv_tr, X_rv_te, y_rv_tr, y_rv_te = train_test_split(
            rev_texts, rev_labels, test_size=0.2, random_state=42, stratify=rev_labels
        )
        m_rv = Pipeline(
            [
                ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=3000, stop_words="english")),
                ("clf", LogisticRegression(max_iter=500, class_weight="balanced", random_state=42)),
            ]
        )
        m_rv.fit(X_rv_tr, y_rv_tr)
        p_rv = m_rv.predict(X_rv_te)
        cls_labels = ["Positive", "Neutral", "Negative"]
        acc_rv = round(float(accuracy_score(y_rv_te, p_rv)), 4)
        prec_rv = round(float(precision_score(y_rv_te, p_rv, average="weighted", zero_division=0)), 4)
        rec_rv = round(float(recall_score(y_rv_te, p_rv, average="weighted", zero_division=0)), 4)
        f1_rv = round(float(f1_score(y_rv_te, p_rv, average="weighted", zero_division=0)), 4)
        cm_rv = confusion_matrix(y_rv_te, p_rv, labels=cls_labels).tolist()

        comparison_rows.append(
            {
                "model_name": "Customer Sentiment Classifier",
                "task_type": "Classification",
                "algorithm": "TF-IDF + LogisticRegression",
                "dataset": "bank_reviews3.csv",
                "split_strategy": "Stratified 80/20",
                "train_samples": int(len(X_rv_tr)),
                "test_samples": int(len(X_rv_te)),
                "mae": None,
                "rmse": None,
                "r2": None,
                "accuracy": acc_rv,
                "precision": prec_rv,
                "recall": rec_rv,
                "f1_score": f1_rv,
                "silhouette_score": None,
                "notes": "Weighted multi-class Precision/Recall/F1 across Positive, Neutral, Negative.",
            }
        )
        classification_details.append(
            {
                "model_name": "Customer Sentiment Classifier",
                "dataset": "bank_reviews3.csv",
                "labels": cls_labels,
                "accuracy": acc_rv,
                "precision": prec_rv,
                "recall": rec_rv,
                "f1_score": f1_rv,
                "confusion_matrix": cm_rv,
            }
        )

    if len(hr) >= 50:
        hr_df = hr.copy()
        hr_df["overtime_num"] = (hr_df["overtime"] == "Yes").astype(int)
        feats_hr = [
            "age",
            "monthly_income",
            "overtime_num",
            "job_satisfaction",
            "work_life_balance",
            "environment_satisfaction",
            "years_at_company",
            "distance_from_home",
        ]
        X_hr_tr, X_hr_te, y_hr_tr, y_hr_te = train_test_split(
            hr_df[feats_hr], hr_df["attrition"], test_size=0.2, random_state=42, stratify=hr_df["attrition"]
        )
        m_hr = RandomForestClassifier(
            n_estimators=100, class_weight="balanced", random_state=42, n_jobs=1
        )
        m_hr.fit(X_hr_tr, y_hr_tr)
        p_hr = m_hr.predict(X_hr_te)
        hr_labels = ["No", "Yes"]
        acc_hr = round(float(accuracy_score(y_hr_te, p_hr)), 4)
        prec_hr = round(float(precision_score(y_hr_te, p_hr, average="weighted", zero_division=0)), 4)
        rec_hr = round(float(recall_score(y_hr_te, p_hr, average="weighted", zero_division=0)), 4)
        f1_hr = round(float(f1_score(y_hr_te, p_hr, average="weighted", zero_division=0)), 4)
        cm_hr = confusion_matrix(y_hr_te, p_hr, labels=hr_labels).tolist()

        comparison_rows.append(
            {
                "model_name": "Workforce Attrition Classifier",
                "task_type": "Classification",
                "algorithm": "RandomForestClassifier",
                "dataset": "HR_Analytics.csv",
                "split_strategy": "Stratified 80/20",
                "train_samples": int(len(X_hr_tr)),
                "test_samples": int(len(X_hr_te)),
                "mae": None,
                "rmse": None,
                "r2": None,
                "accuracy": acc_hr,
                "precision": prec_hr,
                "recall": rec_hr,
                "f1_score": f1_hr,
                "silhouette_score": None,
                "notes": "Binary attrition risk (No vs Yes) evaluated on unseen 20% employee records.",
            }
        )
        classification_details.append(
            {
                "model_name": "Workforce Attrition Classifier",
                "dataset": "HR_Analytics.csv",
                "labels": hr_labels,
                "accuracy": acc_hr,
                "precision": prec_hr,
                "recall": rec_hr,
                "f1_score": f1_hr,
                "confusion_matrix": cm_hr,
            }
        )

    # ------------------------------------------------------------------
    # 3. K-Means Workload Clustering (Chronological 80/20 unseen test evaluation)
    # ------------------------------------------------------------------
    if len(rtx) >= 50:
        split_km = int(len(rtx) * 0.8)
        tr_km, te_km = rtx.iloc[:split_km].copy(), rtx.iloc[split_km:].copy()
        feats_km = ["hour", "tx_count", "is_weekend"]
        scaler = StandardScaler()
        X_km_tr = scaler.fit_transform(tr_km[feats_km])
        X_km_te = scaler.transform(te_km[feats_km])

        km = KMeans(n_clusters=4, n_init=20, random_state=42)
        km.fit(X_km_tr)
        te_labels = km.predict(X_km_te)
        sil = round(float(silhouette_score(X_km_te, te_labels)), 4)

        te_km["cluster_id"] = te_labels
        cluster_rows = []
        for cid, grp in te_km.groupby("cluster_id"):
            avg_tx = round(float(grp["tx_count"].mean()), 1)
            avg_hr = round(float(grp["hour"].mean()), 1)
            wknd_pct = round(float(grp["is_weekend"].mean() * 100.0), 1)
            if wknd_pct >= 50.0 and avg_tx >= 500:
                name = "Peak Weekend Surge"
            elif wknd_pct >= 50.0:
                name = "Off-Peak Weekend"
            elif avg_tx >= 500:
                name = "Peak Weekday Hours"
            else:
                name = "Off-Peak Weekday"
            cluster_rows.append(
                {
                    "cluster_id": int(cid),
                    "cluster_name": name,
                    "test_buckets": int(len(grp)),
                    "avg_hour": avg_hr,
                    "avg_tx_count": avg_tx,
                    "weekend_pct": wknd_pct,
                }
            )
        cluster_rows.sort(key=lambda x: x["avg_tx_count"], reverse=True)

        comparison_rows.append(
            {
                "model_name": "Hourly Workload Clustering",
                "task_type": "Clustering",
                "algorithm": "KMeans (k=4, StandardScaler)",
                "dataset": "bank_transactions.csv (hourly)",
                "split_strategy": "Chronological 80/20",
                "train_samples": int(len(tr_km)),
                "test_samples": int(len(te_km)),
                "mae": None,
                "rmse": None,
                "r2": None,
                "accuracy": None,
                "precision": None,
                "recall": None,
                "f1_score": None,
                "silhouette_score": sil,
                "notes": "Scaler and centroids fit on 80% train; Silhouette computed on unseen 20% test buckets.",
            }
        )
        clustering_details = {
            "model_name": "Hourly Workload Clustering (K-Means, k=4)",
            "dataset": "bank_transactions.csv (hourly)",
            "silhouette_score": sil,
            "train_samples": int(len(tr_km)),
            "test_samples": int(len(te_km)),
            "clusters": cluster_rows,
        }

    if save_csv:
        REPORTS_DIR.mkdir(parents=True, exist_ok=True)
        pd.DataFrame(comparison_rows).to_csv(EVAL_CSV_PATH, index=False)

    return {
        "report_csv_path": "reports/model_evaluation.csv",
        "comparison_table": comparison_rows,
        "regression_models": regression_details,
        "classification_models": classification_details,
        "clustering_model": clustering_details,
    }
