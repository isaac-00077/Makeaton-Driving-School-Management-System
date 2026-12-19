"""FastAPI entry point for FirstGear (Module 2: Instructors & Vehicles)."""
from fastapi import FastAPI

from .config import API_PREFIX
from .modules.instructors.router import router as instructors_router
from .modules.vehicles.router import router as vehicles_router

app = FastAPI(
    title="FirstGear API",
    description="Driving School Management System — Module 2: Instructors & Vehicles",
    version="0.1.0",
)


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Simple check to verify the server is running."""
    return {"status": "ok"}


app.include_router(instructors_router, prefix=API_PREFIX)
app.include_router(vehicles_router, prefix=API_PREFIX)
