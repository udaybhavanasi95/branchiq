import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from csv_integrator import import_all_csv_datasets
from data_generator import seed_database
from ml_engine import ml_engine
from routes.branches import router as branches_router
from routes.datasets import router as datasets_router
from routes.operations import router as operations_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed_database(force=False)
    import_all_csv_datasets(force=False)
    ml_engine.train()
    yield


app = FastAPI(
    title="BranchIQ API",
    description="Intelligent Branch Service Load and Customer Experience Optimizer (Integrated Real CSV Datasets + Operational Simulation)",
    version="1.2.0",
    lifespan=lifespan,
)

allowed_origins_env = os.getenv("ALLOWED_ORIGINS")
allowed_origins = (
    [o.strip() for o in allowed_origins_env.split(",") if o.strip()]
    if allowed_origins_env
    else [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"https://.*\.(vercel\.app|netlify\.app|onrender\.com)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.detail, "status_code": exc.status_code},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "error": "Validation error in request payload",
            "details": exc.errors(),
            "status_code": 422,
        },
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"error": "Internal server error", "details": str(exc), "status_code": 500},
    )


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "BranchIQ Backend",
        "simulated_data": True,
        "ml_metrics": ml_engine.metrics,
    }


app.include_router(branches_router)
app.include_router(datasets_router)
app.include_router(operations_router)
